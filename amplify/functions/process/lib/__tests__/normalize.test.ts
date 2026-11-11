import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { normalizeName, normalizeGeneratedFields } from '../normalize';
import { specValidate } from '../specValidator';
import { parseGenerationResponse } from '../generation';

const RUNS = 500;

/** True when specValidate reports any error-severity diagnostic that references `name`. */
function hasNameError(name: string): boolean {
  const issues = specValidate({
    frontmatter: { name, description: 'A valid description.' },
    body: '',
    dirName: name,
    skillMdPresent: true,
  });
  return issues.some((d) => d.severity === 'error' && d.message.includes('name'));
}

describe('normalizeName', () => {
  it('converts spaces to hyphens', () => {
    expect(normalizeName('my skill')).toBe('my-skill');
  });

  it("coerces 'My Skill!!' -> 'my-skill'", () => {
    expect(normalizeName('My Skill!!')).toBe('my-skill');
  });

  it('strips leading/trailing junk', () => {
    expect(normalizeName('  --My Skill--  ')).toBe('my-skill');
    expect(normalizeName('***hello***')).toBe('hello');
  });

  it('collapses consecutive hyphens', () => {
    expect(normalizeName('a---b__c')).toBe('a-b-c');
  });

  it('truncates to 64 chars and re-strips trailing hyphen', () => {
    const long = 'a'.repeat(70);
    expect(normalizeName(long)).toBe('a'.repeat(64));
    // A hyphen exposed at position 64 by truncation must be stripped.
    const boundary = 'a'.repeat(63) + '-bbbbb';
    const out = normalizeName(boundary);
    expect(out.length).toBeLessThanOrEqual(64);
    expect(out.endsWith('-')).toBe(false);
    expect(out).toBe('a'.repeat(63));
  });

  it('falls back for empty / all-symbol input', () => {
    expect(normalizeName('')).toBe('unnamed-skill');
    expect(normalizeName('!!!')).toBe('unnamed-skill');
    expect(normalizeName('   ')).toBe('unnamed-skill');
    expect(normalizeName('日本語')).toBe('unnamed-skill');
  });

  it('leaves an already-valid name unchanged', () => {
    expect(normalizeName('pdf-summarizer')).toBe('pdf-summarizer');
    expect(normalizeName('skill-123')).toBe('skill-123');
  });

  // KEY RELIABILITY GUARANTEE: for ANY unicode string, the normalized name always passes
  // specValidate's name rules (matching dirName). Generated names can never fail name
  // validation after normalization.
  it('Property: normalizeName output always satisfies specValidate name rules', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (raw) => {
        const name = normalizeName(raw);
        expect(hasNameError(name)).toBe(false);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('normalizeGeneratedFields', () => {
  it('trims description and body and normalizes name', () => {
    const out = normalizeGeneratedFields({
      name: 'My Skill',
      description: '  a useful description  ',
      body: '  # Body\n',
    });
    expect(out.name).toBe('my-skill');
    expect(out.description).toBe('a useful description');
    expect(out.body).toBe('# Body');
  });

  it('truncates description to <=1024 chars (R7.2)', () => {
    const out = normalizeGeneratedFields({
      name: 'x',
      description: 'd'.repeat(2000),
      body: '',
    });
    expect(out.description.length).toBe(1024);
  });

  it('never mutates its input', () => {
    const input = { name: 'My Skill', description: '  desc  ', body: '  body  ' };
    const snapshot = { ...input };
    normalizeGeneratedFields(input);
    expect(input).toEqual(snapshot);
  });

  it('substitutes a name-derived fallback when the description is empty (R7.1)', () => {
    const out = normalizeGeneratedFields({ name: 'My Skill', description: '', body: '' });
    expect(out.description).toBe('Skill: my-skill.');
  });

  it('substitutes the fallback when the description is only whitespace (R7.1)', () => {
    const out = normalizeGeneratedFields({ name: 'My Skill', description: '   \n\t ', body: '' });
    expect(out.description).toBe('Skill: my-skill.');
  });

  it('the empty-description fallback itself passes specValidate with zero errors', () => {
    const out = normalizeGeneratedFields({ name: 'My Skill', description: '', body: '' });
    const issues = specValidate({
      frontmatter: { name: out.name, description: out.description },
      body: out.body,
      dirName: out.name,
      skillMdPresent: true,
    });
    expect(issues.some((d) => d.severity === 'error')).toBe(false);
  });
});

describe('normalize integration', () => {
  it('parseGenerationResponse -> normalizeGeneratedFields yields spec-valid fields end to end', () => {
    const raw = JSON.stringify({
      name: 'My Awesome Skill!! ',
      description: '  Does a thing. Use when the user asks for a thing.  ',
      body: '  # Awesome\n\nContent.  ',
    });
    const fields = normalizeGeneratedFields(parseGenerationResponse(raw));

    expect(fields.name).toBe('my-awesome-skill');
    expect(fields.description).toBe('Does a thing. Use when the user asks for a thing.');
    expect(fields.body).toBe('# Awesome\n\nContent.');

    // Full spec check on the normalized name: zero name errors.
    expect(hasNameError(fields.name)).toBe(false);
    // And the description passes its length rule.
    const issues = specValidate({
      frontmatter: { name: fields.name, description: fields.description },
      body: fields.body,
      dirName: fields.name,
      skillMdPresent: true,
    });
    expect(issues.some((d) => d.severity === 'error')).toBe(false);
  });
});
