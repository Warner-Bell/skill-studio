import type { Schema } from '../../data/resource';
import { generateClient } from 'aws-amplify/data';
import { Amplify } from 'aws-amplify';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { env } from '$amplify/env/process-skill';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import JSZip from 'jszip';
import { runPipeline } from './lib/pipeline';
import type { CanonicalSkill, TargetPlatform, FileMeta } from './lib/types';

/**
 * Process Lambda handler (R4, R5, R9, R11, R13). I/O shell over the pure `runPipeline`:
 * fetch record -> run deterministic pipeline -> (if valid) zip + upload to S3 -> persist
 * status/issues/s3Key. The deterministic core is unit-tested in lib/__tests__/pipeline;
 * this shell is validated at deploy (`ampx sandbox`).
 *
 * The storage bucket env var follows Amplify's `<storage-name>_BUCKET_NAME` pattern,
 * UPPER_SNAKE-sanitized: storage `skill-bundles` -> `env.SKILL_BUNDLES_BUCKET_NAME`
 * (verified against the generated $amplify/env typedef; injected because the function is
 * granted storage access).
 */
const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const client = generateClient<Schema>();

const toFileMeta = (
  arr: ({ path?: string | null; description?: string | null } | null)[] | null | undefined,
): FileMeta[] =>
  (arr ?? [])
    .filter((f): f is { path?: string | null; description?: string | null } => !!f && !!f.path)
    .map((f) => ({ path: f.path as string, description: f.description ?? '' }));

export const handler: Schema['validateAndPackage']['functionHandler'] = async (event) => {
  const { skillId } = event.arguments;

  const { data: skill } = await client.models.Skill.get({ id: skillId });
  if (!skill) throw new Error(`Skill ${skillId} not found`);

  const canonical: CanonicalSkill = {
    name: skill.name,
    description: skill.description,
    body: skill.body ?? '',
    references: toFileMeta(skill.referencesMeta),
    scripts: toFileMeta(skill.scriptsMeta),
  };
  const platforms = (skill.targetPlatforms ?? []).filter(Boolean) as TargetPlatform[];

  const result = runPipeline(canonical, platforms);

  let s3Key: string | undefined;
  if (result.status === 'valid' && result.package) {
    try {
      const zip = new JSZip();
      zip.file('SKILL.md', result.package.canonicalMd); // R13.1
      for (const bundle of result.package.bundles) {
        for (const f of bundle.files) zip.file(f.path, f.content); // R13.2 per-platform bundles
      }
      const bytes = await zip.generateAsync({ type: 'nodebuffer' });
      s3Key = `skills/${skill.owner ?? 'unknown'}/${skill.id}.zip`; // per-user prefix (R13.3)
      await new S3Client().send(
        new PutObjectCommand({
          Bucket: env.SKILL_BUNDLES_BUCKET_NAME,
          Key: s3Key,
          Body: bytes,
          ContentType: 'application/zip',
        }),
      );
    } catch (e) {
      // R13.3: S3 failure is a process error, not a validation outcome.
      await client.models.Skill.update({ id: skill.id, validationStatus: 'error' });
      throw e;
    }
  }

  const { data: updated } = await client.models.Skill.update({
    id: skill.id,
    canonicalMd: result.canonicalMd,
    validationStatus: result.status,
    validationIssues: result.issues,
    adapterIssues: result.adapterIssues,
    ...(s3Key ? { s3Key } : {}),
  });

  return updated;
};
