/**
 * Validation diagnostic mapping (R5). Pure logic: maps a set of validator diagnostics
 * to a validation status and an issue list. This is the "immune system" mapping shared
 * by every platform; the field rules themselves live in specValidator.ts.
 */

export type Severity = 'error' | 'warning';

export interface Diagnostic {
  severity: Severity;
  message: string;
  /**
   * Optional, actionable remediation guidance (FEAT-003). Purely additive: diagnostics
   * without a hint keep working unchanged and status derivation is unaffected.
   */
  hint?: string;
}

export interface ValidationIssue {
  severity: Severity;
  message: string;
  /** Optional actionable remediation guidance, carried through from the diagnostic. */
  hint?: string;
}

export interface MappedValidation {
  status: 'valid' | 'invalid';
  issues: ValidationIssue[];
}

/**
 * Map validator diagnostics to status + issues (R5.2, R5.3, R5.4).
 * Status is `valid` iff there is no error-severity issue, `invalid` iff there is at
 * least one. Each diagnostic maps to exactly one issue, preserving severity, message,
 * and any optional hint (FEAT-003). The presence of a hint never affects status.
 */
export function mapDiagnostics(diagnostics: Diagnostic[]): MappedValidation {
  const issues: ValidationIssue[] = diagnostics.map((d) => ({
    severity: d.severity,
    message: d.message,
    ...(d.hint !== undefined ? { hint: d.hint } : {}),
  }));
  const hasError = issues.some((i) => i.severity === 'error');
  return { status: hasError ? 'invalid' : 'valid', issues };
}
