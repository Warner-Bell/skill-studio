import { defineFunction } from '@aws-amplify/backend';

/**
 * Bundle-URL function (R13.4). Returns a short-lived presigned GET URL for a skill's packaged
 * bundle. Presigning happens server-side with the function's own S3 read access after an
 * ownership check — this avoids the client-side failure where the bundle is stored under the
 * owner's user-pool sub but storage entity access is keyed by the Cognito Identity-Pool ID.
 */
export const bundleUrlFn = defineFunction({
  name: 'bundle-url',
  entry: './handler.ts',
  timeoutSeconds: 30,
  runtime: 22,
});
