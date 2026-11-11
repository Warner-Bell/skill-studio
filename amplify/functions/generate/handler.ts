import type { Schema } from '../../data/resource';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { parseGenerationResponse } from '../process/lib/generation';
import { normalizeGeneratedFields } from '../process/lib/normalize';

/**
 * generateSkill handler (R3, R16). Invokes Bedrock Converse with the Nova Pro primary model
 * (R16.1); on ANY failure — unavailability, throttling, network — falls back to the
 * us.anthropic.claude-sonnet-4-6 inference profile (R16.2). The system prompt requests
 * content only (no frontmatter); code owns format. parseGenerationResponse strips the
 * ```json fences the Sonnet fallback emits and returns the three structured fields (R3.2).
 */

const REGION = 'us-east-1';
const PRIMARY_MODEL = 'amazon.nova-pro-v1:0';
const FALLBACK_MODEL = 'us.anthropic.claude-sonnet-4-6';

const SYSTEM_PROMPT =
  'You author Agent Skills. Given a natural-language description, return ONLY a JSON object ' +
  'with exactly three string fields: "name", "description", and "body". ' +
  'The "name" MUST use only lowercase letters (a-z), digits (0-9), and hyphens; it MUST be ' +
  '1 to 64 characters long, MUST NOT begin or end with a hyphen, and MUST NOT contain two ' +
  'or more consecutive hyphens. Use single hyphens to separate words. ' +
  'The "description" MUST state BOTH what the skill does AND when to use it, including ' +
  'trigger keywords a user might say, and MUST be 1 to 1024 characters long. ' +
  'For example, a good "name" is "pdf-summarizer" and a good "description" is ' +
  '"Summarizes long PDF documents into concise bullet points. Use when the user uploads a ' +
  'PDF or asks to summarize, condense, or extract key points from a document." ' +
  'The "body" is a progressive-disclosure markdown body. ' +
  'When the input contains lines starting with "Script notes:", include a "## Scripts" ' +
  'section in the body that describes the helper script(s) and explains how the skill uses them. ' +
  'When the input contains lines starting with "Reference notes:", include a "## References" ' +
  'section in the body that cites the provided references. ' +
  'Do not emit YAML frontmatter, code fences, or any ' +
  'text outside the JSON object.';

const client = new BedrockRuntimeClient({ region: REGION });

async function converse(modelId: string, description: string): Promise<string> {
  const res = await client.send(
    new ConverseCommand({
      modelId,
      system: [{ text: SYSTEM_PROMPT }],
      messages: [{ role: 'user', content: [{ text: description }] }],
      inferenceConfig: { temperature: 0.7, maxTokens: 2048 },
    }),
  );
  const text = res.output?.message?.content?.[0]?.text;
  if (!text) throw new Error('Empty model response');
  return text;
}

export const handler: Schema['generateSkill']['functionHandler'] = async (event) => {
  const { description } = event.arguments;

  let raw: string;
  try {
    raw = await converse(PRIMARY_MODEL, description); // R16.1 primary
  } catch {
    raw = await converse(FALLBACK_MODEL, description); // R16.2 fallback on any failure
  }

  const parsed = parseGenerationResponse(raw); // R3.2: fence-strip + structured fields
  return normalizeGeneratedFields(parsed); // R6/R7: spec-shape name/description/body
};
