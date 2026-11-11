import { defineFunction } from '@aws-amplify/backend';

/**
 * Generation function (R3, R16). Calls Bedrock Converse: Nova Pro primary (R16.1) with a
 * Claude Sonnet 4.6 fallback on any failure (R16.2). Backs the generateSkill custom mutation.
 * Uses a custom function rather than a.generation because the AI kit has no native fallback.
 */
export const generateSkillFn = defineFunction({
  name: 'generate-skill',
  entry: './handler.ts',
  timeoutSeconds: 60,
  runtime: 22,
});
