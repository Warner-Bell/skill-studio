import { describe, it, expect } from 'vitest';
import { previewValidate } from './preview';
import { assemble, parse } from '../../amplify/functions/process/lib/assembler';
import { specValidate } from '../../amplify/functions/process/lib/specValidator';
import { qualityChecks } from '../../amplify/functions/process/lib/quality';
import { mapDiagnostics } from '../../amplify/functions/process/lib/validate';

/**
 * Client/server parity tests (FEAT-004). previewValidate is the browser-side pre-check.
 * It MUST agree with the backend's validation semantics (the same pure modules the
 * process Lambda runs), so the live feedback never lies to an author. These tests lock
 * that parity on valid / invalid / weak-but-valid cases.
 */

// Extract relative markdown-link targets from a body, mirroring specValidator's own
// extraction. The real process Lambda (pipeline.ts) passes the actual packaged reference
// / script files as presentFiles, so author-written links to files they ship resolve and
// R8.6 does NOT fire. This harness reproduces that authoritative behaviour by treating
// each relative body link as a present file, so it mirrors runPipeline rather than
// preview's earlier omission of presentFiles.
function bodyReferenceTargets(body: string): string[] {
  const refs: string[] = [];
  const linkRe = /\]\(([^)\s]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(body)) !== null) {
    const target = m[1];
    if (/^(https?:|mailto:|#|\/)/.test(target)) continue;
    refs.push(target.replace(/^\.\//, ''));
  }
  return refs;
}

// Reconstruct what the backend validation portion would produce for the same fields,
// independently of previewValidate, and assert the two match exactly.
function backendEquivalent(fields: { name: string; description: string; body: string }) {
  const { canonicalMd, dirName } = assemble(fields);
  const parsed = parse(canonicalMd);
  const specDiagnostics = specValidate({
    frontmatter: parsed.frontmatter,
    body: parsed.body,
    dirName,
    presentFiles: bodyReferenceTargets(parsed.body),
    skillMdPresent: true,
  });
  const qualityDiagnostics = qualityChecks(fields);
  return { canonicalMd, ...mapDiagnostics([...specDiagnostics, ...qualityDiagnostics]) };
}

describe('previewValidate (client/server parity — FEAT-004)', () => {
  it('a valid skill returns status valid with a canonical SKILL.md', () => {
    const fields = {
      name: 'ticket-summarizer',
      description: 'Use this when the user asks to summarize a support ticket into key points.',
      body: '# Ticket Summarizer\n\nSummarize the ticket into a short bulleted list.',
    };
    const result = previewValidate(fields);

    expect(result.status).toBe('valid');
    expect(result.issues.some((i) => i.severity === 'error')).toBe(false);
    // Canonical shape: frontmatter block then body.
    expect(result.canonicalMd).toMatch(/^---\nname: ticket-summarizer\n/);
    expect(result.canonicalMd).toContain('# Ticket Summarizer');

    // Agrees with the independently-computed backend equivalent.
    expect(result).toEqual(backendEquivalent(fields));
  });

  it('an invalid name returns status invalid with a name error', () => {
    const fields = {
      name: 'Bad Name',
      description: 'Use this when the user asks to summarize a support ticket into key points.',
      body: '# Heading\n\nSome real content here.',
    };
    const result = previewValidate(fields);

    expect(result.status).toBe('invalid');
    const nameError = result.issues.find(
      (i) => i.severity === 'error' && i.message.includes('lowercase letters'),
    );
    expect(nameError).toBeDefined();

    expect(result).toEqual(backendEquivalent(fields));
  });

  it('a weak-but-spec-valid skill returns status valid with warnings only', () => {
    const fields = {
      name: 'terse-skill',
      description: 'summarize', // terse, no trigger phrasing
      body: '', // empty body
    };
    const result = previewValidate(fields);

    // Spec-legal (name/description present and well-formed) so status stays valid.
    expect(result.status).toBe('valid');
    expect(result.issues.some((i) => i.severity === 'error')).toBe(false);
    // But the quality heuristics flag it with warnings.
    expect(result.issues.some((i) => i.severity === 'warning')).toBe(true);

    expect(result).toEqual(backendEquivalent(fields));
  });

  it('does NOT report an R8.6 reference error for an author-written relative body link', () => {
    // The generation system prompt encourages `## References` links. Such a link points
    // to a file the author ships alongside SKILL.md — the real server pipeline passes the
    // packaged files and stays clean, so the live pre-check must not surface a false
    // "Referenced file does not exist" error it cannot verify client-side.
    const fields = {
      name: 'doc-helper',
      description: 'Use this when the user asks how to author skill documentation and references.',
      body: '# Doc Helper\n\nSee the [authoring guide](guide.md) for details.\n\n## References\n\n- [reference notes](references/notes.md)',
    };
    const result = previewValidate(fields);

    const r86 = result.issues.find(
      (i) => i.severity === 'error' && i.message.includes('does not exist'),
    );
    expect(r86).toBeUndefined();
    expect(result.status).toBe('valid');
    expect(result.issues.some((i) => i.severity === 'error')).toBe(false);

    // Parity: mirrors the authoritative server (which passes the packaged files).
    expect(result).toEqual(backendEquivalent(fields));
  });

  it('still reports an R8.5 depth error for a too-deep relative body link', () => {
    // Presence is satisfied (the link resolves to itself), but R8.5 depth is checked
    // independently of presence, so a too-deep link must still surface in the pre-check.
    const fields = {
      name: 'deep-linker',
      description: 'Use this when the user asks about linking to deeply nested reference files.',
      body: '# Deep Linker\n\nSee [deep](a/b/c.md) for details.',
    };
    const result = previewValidate(fields);

    const depthError = result.issues.find(
      (i) => i.severity === 'error' && i.message.includes('more than one directory level deep'),
    );
    expect(depthError).toBeDefined();
    // But NOT a reference-existence error for the same link.
    expect(
      result.issues.some((i) => i.severity === 'error' && i.message.includes('does not exist')),
    ).toBe(false);

    expect(result).toEqual(backendEquivalent(fields));
  });
});
