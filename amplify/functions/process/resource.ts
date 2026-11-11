import { defineFunction } from '@aws-amplify/backend';

/**
 * Process Lambda (R4, R5, R9, R11, R13). Runs the four-step pipeline:
 * assemble -> validate -> adapt -> package. Node runtime, us-east-1, least-privilege IAM.
 */
export const processSkill = defineFunction({
  name: 'process-skill',
  entry: './handler.ts',
  timeoutSeconds: 60,
  runtime: 22,
});
