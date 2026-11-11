import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { mapDiagnostics } from '../validate';
import { canPackage } from '../gate';
import { diagnosticsArb } from './generators';

const RUNS = 100;

describe('validation mapping and packaging gate', () => {
  // Feature: skill-studio, Property 4: Validation status derives from error-severity issues
  it('Property 4: status is valid iff no error, invalid iff >=1 error', () => {
    fc.assert(
      fc.property(diagnosticsArb, (diags) => {
        const { status } = mapDiagnostics(diags);
        const hasError = diags.some((d) => d.severity === 'error');
        expect(status).toBe(hasError ? 'invalid' : 'valid');
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: skill-studio, Property 5: Issue mapping preserves severity and message
  it('Property 5: one issue per diagnostic, preserving severity and message', () => {
    fc.assert(
      fc.property(diagnosticsArb, (diags) => {
        const { issues } = mapDiagnostics(diags);
        expect(issues).toHaveLength(diags.length);
        diags.forEach((d, i) => {
          expect(issues[i].severity).toBe(d.severity);
          expect(issues[i].message).toBe(d.message);
        });
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: skill-studio, Property 6: Packaging is gated on error severity only
  it('Property 6: packaging proceeds iff zero error-severity issues; warnings never block', () => {
    fc.assert(
      fc.property(diagnosticsArb, (diags) => {
        const { issues } = mapDiagnostics(diags);
        const hasError = issues.some((i) => i.severity === 'error');
        expect(canPackage(issues)).toBe(!hasError);
        // Warnings alone must not block.
        const warningsOnly = issues.filter((i) => i.severity === 'warning');
        expect(canPackage(warningsOnly)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });
});
