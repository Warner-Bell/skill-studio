import type { Diagnostic } from './validate';

/**
 * Quality heuristics (FEAT-003). Pure, deterministic checks that catch the things that
 * make an otherwise spec-legal skill weak in practice. These are QUALITY HEURISTICS, not
 * spec rules: they are DISTINCT from the R6/R7/R8 field rules in specValidator.ts and
 * they NEVER emit an error-severity diagnostic. Because they are warnings only, they do
 * not change validationStatus for a spec-legal skill and they never gate packaging
 * (R9.2, enforced by gate.ts which blocks on error severity alone).
 *
 * Each heuristic below is intentionally simple and deterministic so its behaviour is
 * fully example- and property-testable, and every diagnostic carries an actionable hint.
 */

export interface QualityInput {
  name: string;
  description: string;
  body: string;
}

/** Minimum description length (chars) below which a description is likely too terse. */
const MIN_DESCRIPTION_LENGTH = 40;

/**
 * Trigger phrasing signals: a good description states WHEN to use the skill. We look for
 * common trigger cues rather than parsing natural language. Matched case-insensitively.
 */
const TRIGGER_PATTERNS: RegExp[] = [
  /\bwhen\b/i,
  /\buse this\b/i,
  /\bif you\b/i,
  /\bfor \w/i, // "for <task>" — 'for' followed by a word
];

/** Placeholder markers that indicate unfinished authoring. Matched case-insensitively. */
const PLACEHOLDER_PATTERNS: RegExp[] = [
  /\bTODO\b/i,
  /\bTBD\b/i,
  /\bFIXME\b/i,
  /lorem ipsum/i,
  /<placeholder>/i,
];

const warn = (message: string, hint: string): Diagnostic => ({
  severity: 'warning',
  message,
  hint,
});

/**
 * Run the quality heuristics over the skill's authored fields. Returns ONLY
 * warning-severity diagnostics (possibly none). Never returns an error.
 */
export function qualityChecks(input: QualityInput): Diagnostic[] {
  const { description, body } = input;
  const issues: Diagnostic[] = [];

  const trimmedDescription = description.trim();
  const trimmedBody = body.trim();

  // Heuristic Q1: description does not state WHEN to use the skill (no trigger phrasing).
  // A description that only says what the skill does, without trigger cues, makes it hard
  // for a model to decide whether to invoke it.
  if (!TRIGGER_PATTERNS.some((p) => p.test(description))) {
    issues.push(
      warn(
        'Description does not state when to use the skill.',
        "State the trigger conditions, e.g. 'Use this when the user asks to summarize a ticket.'",
      ),
    );
  }

  // Heuristic Q2: description is very short and likely too terse to guide model selection.
  if (trimmedDescription.length < MIN_DESCRIPTION_LENGTH) {
    issues.push(
      warn(
        'Description is very short and may be too terse to guide model selection.',
        `Expand the description to at least ${MIN_DESCRIPTION_LENGTH} characters describing intent, behaviour, and trigger conditions.`,
      ),
    );
  }

  // Heuristic Q3: body is empty or whitespace only.
  if (trimmedBody.length === 0) {
    issues.push(
      warn(
        'Body is empty.',
        'Add instructions to the body so the skill has actionable content.',
      ),
    );
  } else if (!body.split('\n').some((line) => line.trimStart().startsWith('#'))) {
    // Heuristic Q4: body has no markdown heading (no line starting with '#'). Only checked
    // when there is body content, since an empty body is already flagged by Q3.
    issues.push(
      warn(
        'Body has no markdown headings.',
        'Add headings (e.g. `## Steps`) to structure the skill and enable progressive disclosure.',
      ),
    );
  }

  // Heuristic Q5: body contains placeholder markers left over from drafting.
  if (PLACEHOLDER_PATTERNS.some((p) => p.test(body))) {
    issues.push(
      warn(
        'Body contains placeholder text.',
        'Replace placeholder markers (TODO, TBD, FIXME, lorem ipsum, <placeholder>) with real content.',
      ),
    );
  }

  return issues;
}
