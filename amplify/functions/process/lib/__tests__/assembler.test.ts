import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { assemble, parse, PERMITTED_FRONTMATTER } from '../assembler';
import { structuredFieldsArb } from './generators';

const RUNS = 100;

describe('assembler', () => {
  // Feature: skill-studio, Property 1: Assembler round-trip preserves fields
  it('Property 1: round-trip preserves name, description, and body', () => {
    fc.assert(
      fc.property(structuredFieldsArb, (fields) => {
        const { canonicalMd } = assemble(fields);
        const parsed = parse(canonicalMd); // well-formed: parse throws otherwise
        expect(parsed.name).toBe(fields.name);
        expect(parsed.description).toBe(fields.description);
        expect(parsed.body).toBe(fields.body);
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: skill-studio, Property 2: Directory name equals the name field
  it('Property 2: directory name equals the name field', () => {
    fc.assert(
      fc.property(structuredFieldsArb, (fields) => {
        expect(assemble(fields).dirName).toBe(fields.name);
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: skill-studio, Property 3: Frontmatter contains exactly the permitted provided fields
  it('Property 3: frontmatter holds exactly the provided permitted fields, no others', () => {
    fc.assert(
      fc.property(structuredFieldsArb, (fields) => {
        const { canonicalMd } = assemble(fields);
        const keys = Object.keys(parse(canonicalMd).frontmatter);

        // No key outside the six spec-permitted fields (excludes `version` et al.).
        for (const k of keys) {
          expect(PERMITTED_FRONTMATTER).toContain(k);
        }
        // Every provided permitted field is present.
        const expected: string[] = ['name', 'description'];
        if (fields.license !== undefined) expected.push('license');
        if (fields.compatibility !== undefined) expected.push('compatibility');
        if (fields.metadata !== undefined) expected.push('metadata');
        if (fields.allowedTools !== undefined) expected.push('allowed-tools');
        for (const k of expected) {
          expect(keys).toContain(k);
        }
        // And nothing else.
        expect(keys.sort()).toEqual(expected.sort());
      }),
      { numRuns: RUNS },
    );
  });
});
