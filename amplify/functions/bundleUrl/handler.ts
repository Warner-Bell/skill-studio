import type { Schema } from '../../data/resource';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { env } from '$amplify/env/bundle-url';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/**
 * getBundleUrl handler (R13.4). Fetches the skill, verifies the caller owns it (owner field
 * starts with the caller's Cognito sub), then returns a 15-minute presigned GET URL for the
 * bundle. The function reads the bucket with its own IAM grant, so the owner-sub vs
 * identity-id storage-prefix mismatch never reaches the client.
 */

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const client = generateClient<Schema>();
const s3 = new S3Client();

export const handler: Schema['getBundleUrl']['functionHandler'] = async (event) => {
  const { skillId } = event.arguments;
  const identity = event.identity as { sub?: string } | null;
  const sub = identity?.sub;
  if (!sub) throw new Error('Unauthenticated');

  const { data: skill, errors } = await client.models.Skill.get({ id: skillId });
  if (errors?.length || !skill) throw new Error('Skill not found');
  if (!skill.owner || !String(skill.owner).startsWith(sub)) throw new Error('Forbidden');
  if (!skill.s3Key) throw new Error('Skill has no packaged bundle');

  const cmd = new GetObjectCommand({
    Bucket: env.SKILL_BUNDLES_BUCKET_NAME,
    Key: skill.s3Key,
  });
  return getSignedUrl(s3, cmd, { expiresIn: 900 });
};
