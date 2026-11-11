import { describe, it, expect } from 'vitest';
import { specValidate } from '../specValidator';

const base = {
  frontmatter: { name: 'ticket-summarizer', description: 'summarize tickets' } as Record<
    string,
    unknown
  >,
  body: '# Ticket Summarizer\n\nDoes a thing.',
  dirName: 'ticket-summarizer',
  presentFiles: [] as string[],
};

const errors = (r: { severity: string }[]) => r.filter((i) => i.severity === 'error');
const hasError = (r: { severity: string; message: string }[], substr: string) =>
  r.some((i) => i.severity === 'error' && i.message.includes(substr));

describe('specValidate (representative spec rules — R6/R7/R8)', () => {
  it('a well-formed skill has no error-severity issues', () => {
    expect(errors(specValidate(base))).toHaveLength(0);
  });

  // R6 name rules
  it('R6.3: name with disallowed characters errors', () => {
    const r = specValidate({ ...base, frontmatter: { ...base.frontmatter, name: 'Ticket_Sum' }, dirName: 'Ticket_Sum' });
    expect(hasError(r, 'lowercase letters')).toBe(true);
  });
  it('R6.2: name longer than 64 chars errors', () => {
    const long = 'a'.repeat(65);
    const r = specValidate({ ...base, frontmatter: { ...base.frontmatter, name: long }, dirName: long });
    expect(hasError(r, '1 and 64')).toBe(true);
  });
  it('R6.4: leading hyphen errors', () => {
    const r = specValidate({ ...base, frontmatter: { ...base.frontmatter, name: '-tool' }, dirName: '-tool' });
    expect(hasError(r, 'begin or end with a hyphen')).toBe(true);
  });
  it('R6.5: consecutive hyphens error', () => {
    const r = specValidate({ ...base, frontmatter: { ...base.frontmatter, name: 'my--tool' }, dirName: 'my--tool' });
    expect(hasError(r, 'consecutive hyphens')).toBe(true);
  });
  it('R6.6: name mismatching directory name errors', () => {
    const r = specValidate({ ...base, dirName: 'different-dir' });
    expect(hasError(r, 'match the skill directory name')).toBe(true);
  });
  it('R6.1: missing name errors', () => {
    const r = specValidate({ ...base, frontmatter: { description: 'd' }, dirName: '' });
    expect(hasError(r, '`name` is required')).toBe(true);
  });

  // R7 description rules
  it('R7.1: missing description errors', () => {
    const r = specValidate({ ...base, frontmatter: { name: 'ticket-summarizer' } });
    expect(hasError(r, '`description` is required')).toBe(true);
  });
  it('R7.2: description longer than 1024 chars errors', () => {
    const r = specValidate({
      ...base,
      frontmatter: { ...base.frontmatter, description: 'x'.repeat(1025) },
    });
    expect(hasError(r, '1 and 1024')).toBe(true);
  });

  // R8 frontmatter/structure rules
  it('R8.1: unknown frontmatter field errors', () => {
    const r = specValidate({ ...base, frontmatter: { ...base.frontmatter, version: '1.0' } });
    expect(hasError(r, 'Unknown frontmatter field `version`')).toBe(true);
  });
  it('R8.2: over-length compatibility errors', () => {
    const r = specValidate({
      ...base,
      frontmatter: { ...base.frontmatter, compatibility: 'c'.repeat(501) },
    });
    expect(hasError(r, '`compatibility`')).toBe(true);
  });
  it('R8.3: non-string metadata value errors', () => {
    const r = specValidate({
      ...base,
      frontmatter: { ...base.frontmatter, metadata: { a: 1 as unknown as string } },
    });
    expect(hasError(r, '`metadata` values')).toBe(true);
  });
  it('R8.5: reference more than one directory level deep errors', () => {
    const r = specValidate({ ...base, body: 'see [x](a/b/c.md)', presentFiles: ['a/b/c.md'] });
    expect(hasError(r, 'more than one directory level deep')).toBe(true);
  });
  it('R8.6: missing referenced file errors', () => {
    const r = specValidate({ ...base, body: 'see [x](refs/missing.md)', presentFiles: [] });
    expect(hasError(r, 'does not exist')).toBe(true);
  });
  it('R8.7: oversized body warns (not errors)', () => {
    const bigBody = Array.from({ length: 501 }, (_, i) => `line ${i}`).join('\n');
    const r = specValidate({ ...base, body: bigBody });
    expect(errors(r)).toHaveLength(0);
    expect(r.some((i) => i.severity === 'warning' && i.message.includes('500 lines'))).toBe(true);
  });
});
