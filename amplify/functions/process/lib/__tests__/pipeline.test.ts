import { describe, it, expect } from 'vitest';
import { runPipeline } from '../pipeline';
import type { CanonicalSkill } from '../types';

const validSkill: CanonicalSkill = {
  name: 'ticket-summarizer',
  description: 'Summarize support tickets into three bullets. Use when the user asks to summarize.',
  body: '# Ticket Summarizer\n\nCondense tickets.',
};

describe('runPipeline (5.7 + gating integration)', () => {
  it('valid skill -> status valid, package with exactly the selected bundles', () => {
    const r = runPipeline(validSkill, ['kiro', 'claude']);
    expect(r.status).toBe('valid');
    expect(r.package).toBeDefined();
    expect(r.package!.bundles.map((b) => b.platform).sort()).toEqual(['claude', 'kiro']);
  });

  it('invalid skill (bad name) -> status invalid, issues present, no package (R9.1)', () => {
    const r = runPipeline({ ...validSkill, name: 'Bad_Name' }, ['kiro']);
    expect(r.status).toBe('invalid');
    expect(r.issues.some((i) => i.severity === 'error')).toBe(true);
    expect(r.package).toBeUndefined();
  });

  it('R10.4: re-validation after an edit recomputes status', () => {
    const bad = runPipeline({ ...validSkill, name: 'Bad_Name' }, ['kiro']);
    expect(bad.status).toBe('invalid');
    const fixed = runPipeline({ ...validSkill, name: 'good-name' }, ['kiro']);
    expect(fixed.status).toBe('valid');
  });

  it('warnings do not block packaging (R9.2)', () => {
    const bigBody = Array.from({ length: 501 }, (_, i) => `line ${i}`).join('\n');
    const r = runPipeline({ ...validSkill, body: bigBody }, ['kiro']);
    expect(r.status).toBe('valid');
    expect(r.issues.some((i) => i.severity === 'warning')).toBe(true);
    expect(r.package).toBeDefined();
  });

  it('Claude reserved-word Adapter_Issue does not change validationStatus (R5.6, R11.4)', () => {
    const r = runPipeline({ ...validSkill, name: 'claude-helper' }, ['claude']);
    expect(r.status).toBe('valid'); // spec-valid name; adapter issue is separate
    expect(r.adapterIssues.some((i) => i.platform === 'claude' && i.severity === 'error')).toBe(true);
  });

  it('FEAT-003: spec-valid but low-quality skill -> valid, warnings present, still packages (R9.2)', () => {
    // Spec-legal name/description but an empty body and a terse description: these are
    // quality warnings only, so status stays valid and a package is still produced.
    const lowQuality = {
      name: 'ticket-summarizer',
      description: 'Use this for tickets.',
      body: '',
    };
    const r = runPipeline(lowQuality, ['kiro']);
    expect(r.status).toBe('valid');
    expect(r.issues.some((i) => i.severity === 'warning')).toBe(true);
    expect(r.issues.every((i) => i.severity !== 'error')).toBe(true);
    expect(r.package).toBeDefined();
  });

  it('FEAT-003: spec-valid high-quality skill -> valid with no quality warnings', () => {
    const r = runPipeline(validSkill, ['kiro']);
    expect(r.status).toBe('valid');
    expect(r.issues).toHaveLength(0);
    expect(r.package).toBeDefined();
  });

  it('R5.5: a process failure yields status error (guarded)', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular; // yaml.dump with noRefs cannot serialize -> throws -> caught
    const r = runPipeline(
      { ...validSkill, metadata: circular as unknown as Record<string, string> },
      [],
    );
    expect(r.status).toBe('error');
    expect(r.errorMessage).toBeTruthy();
  });
});
