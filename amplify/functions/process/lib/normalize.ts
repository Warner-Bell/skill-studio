import type { GeneratedFields } from './generation';

/**
 * Pure normalization + spec-repair layer (R6, R7) for model-generated fields.
 *
 * The model supplies only name/description/body. Before those fields land in the first
 * draft, they must be coerced into spec shape so the FIRST draft is spec-valid far more
 * often ("so good it works the first time"). This module is PURE (no aws-sdk/amplify
 * imports) so it is unit-testable and browser-importable.
 *
 * normalizeName mirrors the EXACT R6 rules encoded in specValidator.ts so a normalized
 * name always passes specValidate's name checks:
 *   - R6.3 charset: lowercase letters, digits, hyphens only (`/^[a-z0-9-]+$/`)
 *   - R6.2 length: 1-64 characters
 *   - R6.4 no leading/trailing hyphen
 *   - R6.5 no consecutive hyphens
 */

const MAX_NAME_LENGTH = 64; // R6.2
const MAX_DESCRIPTION_LENGTH = 1024; // R7.2
const FALLBACK_NAME = 'unnamed-skill';

/**
 * Build a safe, non-empty fallback description from an already-normalized name so an empty
 * model description still yields a spec-valid first draft (R7.1/R7.2). The name is already
 * within the R6 charset and <=64 chars, so this result is always 1..1024 chars.
 */
function fallbackDescription(normalizedName: string): string {
  return `Skill: ${normalizedName}.`;
}

/**
 * Deterministically coerce an arbitrary model-produced name into the R6 charset.
 * Always returns a string that satisfies specValidate's name rules.
 */
export function normalizeName(raw: string): string {
  let name = (raw ?? '')
    .toLowerCase()
    // R6.3: replace any run of non [a-z0-9-] chars with a single hyphen.
    .replace(/[^a-z0-9-]+/g, '-')
    // R6.5: collapse consecutive hyphens into one.
    .replace(/-{2,}/g, '-')
    // R6.4: strip leading/trailing hyphens.
    .replace(/^-+/, '')
    .replace(/-+$/, '');

  // R6.2: truncate to 64 chars, then re-strip any trailing hyphen exposed by truncation.
  if (name.length > MAX_NAME_LENGTH) {
    name = name.slice(0, MAX_NAME_LENGTH).replace(/-+$/, '');
  }

  // R6.1/R6.2: never return empty; fall back to a stable default.
  return name.length === 0 ? FALLBACK_NAME : name;
}

/**
 * Pure transform of the three generated fields into spec-shaped fields. Returns a NEW
 * object; never mutates its input.
 *   - name: normalizeName (R6)
 *   - description: trimmed, truncated to 1024 chars (R7.2); if empty after trimming, a safe
 *     name-derived fallback is substituted so the first draft passes R7.1 (description is
 *     required) as well as R7.2.
 *   - body: trimmed
 */
export function normalizeGeneratedFields(fields: GeneratedFields): GeneratedFields {
  const name = normalizeName(fields.name);
  const trimmedDescription = fields.description.trim().slice(0, MAX_DESCRIPTION_LENGTH);
  return {
    name,
    description: trimmedDescription.length === 0 ? fallbackDescription(name) : trimmedDescription,
    body: fields.body.trim(),
  };
}
