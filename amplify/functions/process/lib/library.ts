/**
 * Library predicates (R12). Pure logic for search over name/description and
 * validation-status filtering, kept independent of AppSync so they are property-tested.
 */

export type ValidationStatus = 'generating' | 'valid' | 'invalid' | 'error';

export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  validationStatus: ValidationStatus;
}

/**
 * Return records whose `name` or `description` contains the term, and no others (R12.3).
 * Matching is case-insensitive substring; an empty term matches all records.
 */
export function searchSkills<T extends SkillSummary>(records: T[], term: string): T[] {
  const needle = term.toLowerCase();
  return records.filter(
    (r) =>
      r.name.toLowerCase().includes(needle) ||
      r.description.toLowerCase().includes(needle),
  );
}

/**
 * Return records whose `validationStatus` equals the selected value, and no others (R12.4).
 */
export function filterByStatus<T extends SkillSummary>(
  records: T[],
  status: ValidationStatus,
): T[] {
  return records.filter((r) => r.validationStatus === status);
}
