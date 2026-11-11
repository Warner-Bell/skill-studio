import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { searchSkills, filterByStatus, type SkillSummary } from '../library';
import { skillRecordsArb, VALIDATION_STATUSES } from './generators';

const RUNS = 100;

const matches = (r: SkillSummary, term: string) => {
  const n = term.toLowerCase();
  return r.name.toLowerCase().includes(n) || r.description.toLowerCase().includes(n);
};

describe('library predicates', () => {
  // Feature: skill-studio, Property 11: Library search returns exactly the matching records
  it('Property 11: search returns every record containing the term and no other', () => {
    fc.assert(
      fc.property(skillRecordsArb, fc.string({ maxLength: 10 }), (records, term) => {
        const result = searchSkills(records, term);
        const expected = records.filter((r) => matches(r, term));
        expect(result).toEqual(expected);
        // No extras, no omissions.
        for (const r of records) {
          expect(result.includes(r)).toBe(matches(r, term));
        }
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: skill-studio, Property 12: Library status filter returns exactly the matching records
  it('Property 12: status filter returns every record with the status and no other', () => {
    fc.assert(
      fc.property(
        skillRecordsArb,
        fc.constantFrom(...VALIDATION_STATUSES),
        (records, status) => {
          const result = filterByStatus(records, status);
          for (const r of records) {
            expect(result.includes(r)).toBe(r.validationStatus === status);
          }
          expect(result.every((r) => r.validationStatus === status)).toBe(true);
        },
      ),
      { numRuns: RUNS },
    );
  });
});
