import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { qualityChecks } from '../quality';

const RUNS = 200;

const messages = (input: { name: string; description: string; body: string }) =>
  qualityChecks(input).map((d) => d.message);

// A skill that passes every quality heuristic: descriptive, trigger-phrased description
// and a structured, placeholder-free body with a heading.
const goodInput = {
  name: 'ticket-summarizer',
  description: 'Summarize support tickets into three concise bullets. Use this when the user asks to summarize a ticket.',
  body: '# Ticket Summarizer\n\n## Steps\n\nCondense the ticket into three bullets.',
};

describe('qualityChecks (FEAT-003 quality heuristics)', () => {
  it('a high-quality skill yields no quality warnings', () => {
    expect(qualityChecks(goodInput)).toHaveLength(0);
  });

  // Q1: trigger phrasing.
  it('Q1 negative: description with no trigger phrasing is flagged', () => {
    const r = messages({
      ...goodInput,
      description: 'Summarizes support tickets into three concise bullets across the whole team.',
    });
    expect(r).toContain('Description does not state when to use the skill.');
  });
  it('Q1 positive: trigger phrasing (when / use this / if you / for X) is accepted', () => {
    for (const description of [
      'Condense tickets into bullets when the user asks to summarize a ticket.',
      'Use this to condense tickets into three concise readable bullets.',
      'Condense tickets into three bullets if you need a quick ticket summary.',
      'Condense support tickets into three bullets for quick review by the team.',
    ]) {
      expect(messages({ ...goodInput, description })).not.toContain(
        'Description does not state when to use the skill.',
      );
    }
  });

  // Q2: terse description.
  it('Q2 negative: a very short description is flagged as terse', () => {
    const r = messages({ ...goodInput, description: 'Use this for tickets.' });
    expect(r).toContain('Description is very short and may be too terse to guide model selection.');
  });
  it('Q2 positive: a sufficiently long description is not flagged as terse', () => {
    expect(messages(goodInput)).not.toContain(
      'Description is very short and may be too terse to guide model selection.',
    );
  });

  // Q3: empty body.
  it('Q3 negative: an empty/whitespace body is flagged', () => {
    expect(messages({ ...goodInput, body: '   \n\t  ' })).toContain('Body is empty.');
  });
  it('Q3 positive: a non-empty body is not flagged as empty', () => {
    expect(messages(goodInput)).not.toContain('Body is empty.');
  });

  // Q4: missing heading.
  it('Q4 negative: a body with no markdown heading is flagged', () => {
    const r = messages({ ...goodInput, body: 'Condense the ticket into three bullets.' });
    expect(r).toContain('Body has no markdown headings.');
  });
  it('Q4 positive: a body with a markdown heading is not flagged', () => {
    expect(messages(goodInput)).not.toContain('Body has no markdown headings.');
  });

  // Q5: placeholder markers.
  it('Q5 negative: placeholder markers in the body are flagged', () => {
    for (const marker of ['TODO', 'TBD', 'FIXME', 'lorem ipsum dolor', '<placeholder>']) {
      const r = messages({ ...goodInput, body: `# Heading\n\n${marker} finish this.` });
      expect(r).toContain('Body contains placeholder text.');
    }
  });
  it('Q5 positive: a placeholder-free body is not flagged', () => {
    expect(messages(goodInput)).not.toContain('Body contains placeholder text.');
  });

  // Property: quality heuristics NEVER emit an error-severity diagnostic, over arbitrary
  // strings (full-unicode). fast-check v4 removed fullUnicodeString(); use unit 'binary'.
  it('never emits an error-severity diagnostic over arbitrary strings', () => {
    const anyStr = fc.string({ unit: 'binary' });
    fc.assert(
      fc.property(anyStr, anyStr, anyStr, (name, description, body) => {
        const diags = qualityChecks({ name, description, body });
        expect(diags.every((d) => d.severity === 'warning')).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it('every returned diagnostic carries an actionable hint', () => {
    const anyStr = fc.string({ unit: 'binary' });
    fc.assert(
      fc.property(anyStr, anyStr, anyStr, (name, description, body) => {
        const diags = qualityChecks({ name, description, body });
        expect(diags.every((d) => typeof d.hint === 'string' && d.hint.length > 0)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });
});
