/**
 * Client-side description validation (R2). Pure logic so Property 10 can validate it
 * without React. The description form composes intent + behavior + trigger conditions;
 * all three are required and must not be empty or whitespace-only (R2.4).
 */

export interface DescriptionInput {
  intent: string;
  behavior: string;
  triggerConditions: string;
  scriptNotes?: string;
  referenceNotes?: string;
}

export interface DescriptionValidation {
  ok: boolean;
  message?: string;
}

export const REQUEST_MESSAGE =
  'Please provide skill intent, behavior, and trigger conditions.';

const REQUIRED: (keyof DescriptionInput)[] = ['intent', 'behavior', 'triggerConditions'];

/**
 * Reject an empty, whitespace-only, or incomplete description (R2.4). Returns ok:true
 * only when intent, behavior, and trigger conditions all carry non-whitespace content.
 */
export function validateDescription(input: DescriptionInput): DescriptionValidation {
  const missing = REQUIRED.filter((k) => !(input[k] ?? '').trim());
  if (missing.length > 0) {
    return { ok: false, message: REQUEST_MESSAGE };
  }
  return { ok: true };
}

/** Compose the natural-language description passed to the generator once validation passes. */
export function composeDescription(input: DescriptionInput): string {
  const parts = [
    `Intent: ${input.intent.trim()}`,
    `Behavior: ${input.behavior.trim()}`,
    `Trigger conditions: ${input.triggerConditions.trim()}`,
  ];
  if (input.scriptNotes?.trim()) parts.push(`Script notes: ${input.scriptNotes.trim()}`);
  if (input.referenceNotes?.trim()) {
    parts.push(`Reference notes: ${input.referenceNotes.trim()}`);
  }
  return parts.join('\n');
}
