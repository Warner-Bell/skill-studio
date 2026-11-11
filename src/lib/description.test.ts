import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { validateDescription, REQUEST_MESSAGE } from './description';

const RUNS = 100;

// Whitespace-only string generator (spaces, tabs, newlines, and unicode whitespace).
const whitespaceArb = fc
  .array(fc.constantFrom(' ', '\t', '\n', '\r', '\f', '\v', '\u00a0'), {
    minLength: 1,
    maxLength: 20,
  })
  .map((a) => a.join(''));

describe('description validation', () => {
  // Feature: skill-studio, Property 10: Whitespace-only descriptions are rejected
  it('Property 10: whitespace-only required fields are rejected with the request message', () => {
    fc.assert(
      fc.property(
        whitespaceArb,
        whitespaceArb,
        whitespaceArb,
        (intent, behavior, triggerConditions) => {
          const result = validateDescription({ intent, behavior, triggerConditions });
          expect(result.ok).toBe(false);
          expect(result.message).toBe(REQUEST_MESSAGE);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('rejects when any single required field is whitespace-only', () => {
    fc.assert(
      fc.property(whitespaceArb, (blank) => {
        expect(validateDescription({ intent: blank, behavior: 'x', triggerConditions: 'y' }).ok).toBe(false);
        expect(validateDescription({ intent: 'x', behavior: blank, triggerConditions: 'y' }).ok).toBe(false);
        expect(validateDescription({ intent: 'x', behavior: 'y', triggerConditions: blank }).ok).toBe(false);
      }),
      { numRuns: RUNS },
    );
  });

  it('accepts a complete description', () => {
    expect(
      validateDescription({
        intent: 'summarize tickets',
        behavior: 'condense to 3 bullets',
        triggerConditions: 'when the user says summarize',
      }).ok,
    ).toBe(true);
  });
});
