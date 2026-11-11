import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { processSkill } from '../functions/process/resource';
import { generateSkillFn } from '../functions/generate/resource';
import { bundleUrlFn } from '../functions/bundleUrl/resource';

/**
 * Code-first schema (R15.1). No schema.graphql exists; Amplify Gen 2 derives the
 * AppSync API from this TypeScript definition.
 */
const schema = a.schema({
  ValidationIssue: a.customType({
    severity: a.enum(['error', 'warning']),
    message: a.string(),
    // Optional actionable remediation guidance (FEAT-003). Additive: persisted issues
    // without a hint remain valid.
    hint: a.string(),
  }),

  AdapterIssue: a.customType({
    // Platform is a plain string, not an enum: GraphQL enum values cannot contain hyphens,
    // and the platform ids are 'amazon-quick' / 'openai-codex'. Type safety for the four
    // platforms is enforced in TS via the TargetPlatform union (lib/types.ts).
    platform: a.string(),
    severity: a.enum(['error', 'warning']),
    message: a.string(),
  }),

  FileMeta: a.customType({
    path: a.string(),
    description: a.string(),
  }),

  // Skill_Record (R1, R12). Owner authorization is the sole access control.
  Skill: a
    .model({
      name: a.string().required(),
      description: a.string().required(),
      canonicalMd: a.string(),
      body: a.string(),
      scriptsMeta: a.ref('FileMeta').array(),
      referencesMeta: a.ref('FileMeta').array(),
      targetPlatforms: a.string().array(),
      validationStatus: a.enum(['generating', 'valid', 'invalid', 'error']),
      validationIssues: a.ref('ValidationIssue').array(),
      adapterIssues: a.ref('AdapterIssue').array(),
      s3Key: a.string(),
      // createdAt / updatedAt provided by Amplify; owner set by owner auth (R1.5)
    })
    // Owner auth is the sole per-record access control (R1). The process function's
    // access is granted at the SCHEMA level below (allow.resource), not here.
    .authorization((allow) => [allow.owner()]),

  // Structured generation (R3, R16) via a custom mutation backed by a Converse Lambda:
  // Amazon Nova Pro primary (R16.1) + Claude Sonnet 4.6 fallback (R16.2). Model config, system
  // prompt, and fence-strip live in the generate function (a.generation has no native
  // fallback). Code still owns SKILL.md format; the model returns only the three fields.
  generateSkill: a
    .mutation()
    .arguments({ description: a.string().required() })
    .returns(
      a.customType({
        name: a.string(),
        description: a.string(),
        body: a.string(),
      }),
    )
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(generateSkillFn)),

  // Custom mutation invoking the process Lambda: assemble -> validate -> adapt -> package.
  validateAndPackage: a
    .mutation()
    .arguments({ skillId: a.string().required() })
    .returns(a.ref('Skill'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(processSkill)),

  // Server-side presigned download URL (R13.4). The Lambda owner-checks the skill and
  // presigns the bundle with its own S3 read access, avoiding the identity-id vs owner-sub
  // storage-prefix mismatch that blocks client-side getUrl.
  getBundleUrl: a
    .query()
    .arguments({ skillId: a.string().required() })
    .returns(a.string())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(bundleUrlFn)),
  })
  // Schema-level authorization: grant the process and bundle-url functions access to the data
  // API so they can read/update Skill records. This injects AMPLIFY_DATA_DEFAULT_NAME into
  // each function env, which getAmplifyDataClientConfig requires (handler.ts).
  .authorization((allow) => [allow.resource(processSkill), allow.resource(bundleUrlFn)]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({ schema });
