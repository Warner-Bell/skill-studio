import type { Diagnostic } from './validate';
import { PERMITTED_FRONTMATTER } from './assembler';

/**
 * Agent Skills spec field validator (R6, R7, R8). This is the Skill_Validator.
 *
 * DESIGN DEVIATION: the original design named `skill-lint` as the spec validator, but
 * `skill-lint@0.2.0` is a SECURITY scanner (prompt-injection / exfil / shell rules with
 * CRITICAL/HIGH/MEDIUM/LOW severities), not a spec field validator. The requirement
 * (R5: "validate against the Agent Skills spec") is satisfied by this pure module; the
 * named library mechanism was wrong. `skill-lint` remains available as an optional
 * security layer. Rules R6/R7/R8 are precisely specified, so this reimplementation is
 * exact and property/example-testable.
 */

const NAME_CHARSET = /^[a-z0-9-]+$/;
// FEAT-003: helpers accept an optional actionable `hint`. Severity and message strings
// are unchanged (tests assert exact messages); the hint is purely additive.
const err = (message: string, hint?: string): Diagnostic =>
  hint !== undefined ? { severity: 'error', message, hint } : { severity: 'error', message };
const warn = (message: string, hint?: string): Diagnostic =>
  hint !== undefined ? { severity: 'warning', message, hint } : { severity: 'warning', message };

export interface SpecValidatorInput {
  frontmatter: Record<string, unknown>;
  body: string;
  dirName: string;
  /** Reference/script paths present in the package (for R8.6). */
  presentFiles?: string[];
  /** Whether a SKILL.md exists in the skill (R8.4). Defaults true in the assembled flow. */
  skillMdPresent?: boolean;
}

/** Extract relative file references from markdown links in the body (targets only). */
function relativeReferences(body: string): string[] {
  const refs: string[] = [];
  const linkRe = /\]\(([^)\s]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(body)) !== null) {
    const target = m[1];
    if (/^(https?:|mailto:|#|\/)/.test(target)) continue; // absolute / anchor / external
    refs.push(target.replace(/^\.\//, ''));
  }
  return refs;
}

export function specValidate(input: SpecValidatorInput): Diagnostic[] {
  const { frontmatter: fm, body, dirName, presentFiles = [], skillMdPresent = true } = input;
  const issues: Diagnostic[] = [];

  // R8.4: SKILL.md must exist.
  if (!skillMdPresent)
    issues.push(err('SKILL.md is missing from the skill.', 'Add a SKILL.md file at the skill root.'));

  // ---- name (R6) ----
  const name = fm.name;
  if (name === undefined || name === null || name === '') {
    issues.push(err('`name` is required.', 'Add a `name`, e.g. ticket-summarizer.')); // R6.1
  } else if (typeof name !== 'string') {
    issues.push(err('`name` must be a string.', 'Set `name` to a quoted string value.'));
  } else {
    if (name.length < 1 || name.length > 64) {
      issues.push(
        err('`name` must be between 1 and 64 characters.', 'Shorten the name to 64 characters or fewer.'),
      ); // R6.2
    }
    if (!NAME_CHARSET.test(name)) {
      issues.push(
        err(
          '`name` may contain only lowercase letters, digits, and hyphens.',
          'Use only lowercase letters, digits, and hyphens, e.g. ticket-summarizer.',
        ),
      ); // R6.3
    }
    if (name.startsWith('-') || name.endsWith('-')) {
      issues.push(
        err('`name` must not begin or end with a hyphen.', 'Remove the leading or trailing hyphen.'),
      ); // R6.4
    }
    if (name.includes('--')) {
      issues.push(
        err('`name` must not contain consecutive hyphens.', 'Replace `--` with a single hyphen.'),
      ); // R6.5
    }
    if (name !== dirName) {
      issues.push(
        err('`name` must match the skill directory name.', 'Rename the skill directory or the `name` field so they match.'),
      ); // R6.6
    }
  }

  // ---- description (R7) ----
  const description = fm.description;
  if (description === undefined || description === null || description === '') {
    issues.push(
      err('`description` is required.', 'Add a description stating what the skill does and when to use it.'),
    ); // R7.1
  } else if (typeof description !== 'string') {
    issues.push(err('`description` must be a string.', 'Set `description` to a quoted string value.'));
  } else if (description.length < 1 || description.length > 1024) {
    issues.push(
      err('`description` must be between 1 and 1024 characters.', 'Trim the description to 1024 characters or fewer.'),
    ); // R7.2
  }

  // ---- frontmatter field set (R8.1) ----
  for (const key of Object.keys(fm)) {
    if (!(PERMITTED_FRONTMATTER as readonly string[]).includes(key)) {
      issues.push(
        err(`Unknown frontmatter field \`${key}\`.`, 'Remove this field; only the permitted frontmatter fields are allowed.'),
      ); // R8.1
    }
  }

  // ---- compatibility (R8.2) ----
  if (fm.compatibility !== undefined) {
    const c = fm.compatibility;
    if (typeof c !== 'string' || c.length < 1 || c.length > 500) {
      issues.push(
        err(
          '`compatibility` must be a string between 1 and 500 characters.',
          'Provide a compatibility string of 1 to 500 characters.',
        ),
      ); // R8.2
    }
  }

  // ---- metadata (R8.3) ----
  if (fm.metadata !== undefined) {
    const md = fm.metadata;
    if (typeof md !== 'object' || md === null || Array.isArray(md)) {
      issues.push(
        err('`metadata` must be a string-to-string map.', 'Provide `metadata` as a map of string keys to string values.'),
      );
    } else {
      for (const v of Object.values(md as Record<string, unknown>)) {
        if (typeof v !== 'string') {
          issues.push(
            err('`metadata` values must all be strings.', 'Quote every metadata value so it is a string.'),
          ); // R8.3
          break;
        }
      }
    }
  }

  // ---- references (R8.5, R8.6) ----
  const present = new Set(presentFiles.map((p) => p.replace(/^\.\//, '')));
  for (const ref of relativeReferences(body)) {
    const segments = ref.split('/');
    const dirDepth = segments.length - 1;
    if (ref.includes('..') || dirDepth > 1) {
      issues.push(
        err(
          `Reference \`${ref}\` points more than one directory level deep.`,
          'Move the file so it is at most one directory below the skill root.',
        ),
      ); // R8.5
    }
    if (!present.has(ref)) {
      issues.push(
        err(
          `Referenced file \`${ref}\` does not exist in the skill.`,
          'Add the file to the skill or remove the link.',
        ),
      ); // R8.6
    }
  }

  // ---- body size (R8.7) ----
  const lineCount = body.split('\n').length;
  const approxTokens = Math.ceil(body.length / 4);
  if (lineCount > 500 || approxTokens > 5000) {
    issues.push(
      warn(
        'Body exceeds 500 lines or ~5000 tokens; consider trimming.',
        'Split detail into referenced files and keep SKILL.md focused (progressive disclosure).',
      ),
    ); // R8.7
  }

  return issues;
}
