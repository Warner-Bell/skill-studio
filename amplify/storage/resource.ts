import { defineStorage } from '@aws-amplify/backend';
import { processSkill } from '../functions/process/resource';
import { bundleUrlFn } from '../functions/bundleUrl/resource';

/**
 * S3 with per-user path prefixes (R1.3, R13.3, R13.4). A user reads/writes/deletes only
 * objects under their own Cognito identity prefix. The process function is granted access
 * so it can upload assembled packages; this injects the bucket name into the function env.
 */
export const storage = defineStorage({
  // Amplify exposes the bucket to granted functions as an UPPER_SNAKE env var derived
  // from this name: 'skill-bundles' -> env.SKILL_BUNDLES_BUCKET_NAME (verified against the
  // generated $amplify/env typedef; the docs' `<name>_BUCKET_NAME` is simplified).
  name: 'skill-bundles',
  access: (allow) => ({
    'skills/{entity_id}/*': [
      allow.entity('identity').to(['read', 'write', 'delete']),
      allow.resource(processSkill).to(['read', 'write', 'delete']),
      allow.resource(bundleUrlFn).to(['read']),
    ],
  }),
});
