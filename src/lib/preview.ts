import { assemble, parse } from '../../amplify/functions/process/lib/assembler';
import { specValidate } from '../../amplify/functions/process/lib/specValidator';
import { qualityChecks } from '../../amplify/functions/process/lib/quality';
import { mapDiagnostics, type ValidationIssue } from '../../amplify/functions/process/lib/validate';

/**
 * Client-side spec + quality pre-check (FEAT-004). This composes the SAME pure backend
 * modules the process Lambda uses (assembler, specValidator, quality, validate) so the
 * live feedback shown to an author AS THEY TYPE agrees with what the server will decide
 * on Validate & package. Single source of truth: this file adds NO validation logic of
 * its own, it only wires the existing pure modules together minus packaging/S3.
 *
 * These four lib modules are infra-free (no aws-sdk / aws-amplify imports), so importing
 * them into the browser bundle keeps it clean. If that ever changes, this file would pull
 * infra and the build would grow — the parity tests in preview.test.ts guard behaviour.
 *
 * Mirrors the validation portion of runPipeline() (pipeline.ts): assemble -> parse ->
 * specValidate (dirName === name, skillMdPresent true, no packaged files) THEN the
 * non-gating quality warnings, mapped to status + issues. Packaging is intentionally
 * omitted so this stays instant and infra-free.
 */

export interface PreviewFields {
  name: string;
  description: string;
  body: string;
}

export interface PreviewResult {
  canonicalMd: string;
  issues: ValidationIssue[];
  status: 'valid' | 'invalid';
}

/**
 * Extract the relative markdown-link targets from a body, matching specValidator's own
 * `relativeReferences` extraction (targets only; absolute / anchor / external skipped).
 *
 * The live editor has no packaged reference/script files, so it cannot know which links
 * the author will ship alongside SKILL.md. Rather than lie — the browser has no way to
 * verify reference existence, yet the real pipeline (pipeline.ts) DOES pass the actual
 * packaged files and stays clean for author-written links — we feed these body targets as
 * `presentFiles`. Every author link then resolves to itself, so the reference-existence
 * rule (R8.6) does not fire client-side for links we cannot verify. All other spec rules
 * (R6/R7/R8.1-3/R8.5/R8.7) are unaffected: R8.5 depth is checked independently of presence,
 * so a too-deep link still surfaces here exactly as it would on the server.
 */
function bodyReferenceTargets(body: string): string[] {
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

export function previewValidate(fields: PreviewFields): PreviewResult {
  const { name, description, body } = fields;

  // Assemble the canonical SKILL.md exactly as the backend does (client never invents a
  // second format). dirName is always identical to name here (R4.2).
  const { canonicalMd, dirName } = assemble({ name, description, body });
  const parsed = parse(canonicalMd);

  // Spec field rules (R6/R7/R8). No packaged reference/script files exist in the live
  // editor, so we treat each relative body link as present-by-itself: this keeps the
  // pre-check from emitting R8.6 "referenced file does not exist" errors it cannot verify
  // client-side, matching the authoritative server pipeline which passes the real packaged
  // files. skillMdPresent is true because we just assembled it.
  const specDiagnostics = specValidate({
    frontmatter: parsed.frontmatter,
    body: parsed.body,
    dirName,
    presentFiles: bodyReferenceTargets(parsed.body),
    skillMdPresent: true,
  });

  // Non-gating quality heuristics (FEAT-003): warnings only, never change status.
  const qualityDiagnostics = qualityChecks({ name, description, body });

  const { status, issues } = mapDiagnostics([...specDiagnostics, ...qualityDiagnostics]);
  return { canonicalMd, issues, status };
}
