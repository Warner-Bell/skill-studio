import type { ValidationIssue } from './validate';

/**
 * Packaging gate (R9). Packaging proceeds if and only if there is zero error-severity
 * validation issue. Any number of warnings does not block (R9.1, R9.2). Adapter_Issues
 * never reach this gate (R9.4).
 */
export function canPackage(issues: ValidationIssue[]): boolean {
  return !issues.some((i) => i.severity === 'error');
}
