import fc from 'fast-check';

/**
 * Shared fast-check generators for the property tests.
 * Deliberately include edge cases per the design (unicode, empty optionals, extra keys).
 */

const ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('');

/**
 * Valid `name`: lowercase [a-z0-9-], 1-64 chars, no leading/trailing or consecutive
 * hyphens. Built from alnum tokens joined by single hyphens, then length-guarded.
 */
export const nameArb: fc.Arbitrary<string> = fc
  .array(fc.array(fc.constantFrom(...ALNUM), { minLength: 1, maxLength: 8 }), {
    minLength: 1,
    maxLength: 6,
  })
  .map((tokens) => tokens.map((t) => t.join('')).join('-').slice(0, 64))
  .filter(
    (s) => s.length >= 1 && !s.startsWith('-') && !s.endsWith('-') && !s.includes('--'),
  );

/** Valid `description`: 1-1024 chars, unicode allowed, edge whitespace trimmed. */
export const descriptionArb: fc.Arbitrary<string> = fc
  .string({ minLength: 1, maxLength: 1024 })
  .map((s) => s.trim())
  .filter((s) => s.length >= 1 && s.length <= 1024);

/** Arbitrary markdown body. */
export const bodyArb: fc.Arbitrary<string> = fc.string({ maxLength: 2000 });

/** string-to-string metadata map. */
export const metadataArb: fc.Arbitrary<Record<string, string>> = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 20 }).filter((k) => !k.includes('\n')),
  fc.string({ maxLength: 100 }),
  { maxKeys: 5 },
);

export interface StructuredFields {
  name: string;
  description: string;
  body: string;
  license?: string;
  compatibility?: string;
  metadata?: Record<string, string>;
  allowedTools?: string;
  [key: string]: unknown;
}

/**
 * Structured fields with an arbitrary subset of the optional frontmatter fields, plus
 * (optionally) an arbitrary extra key such as `version` to prove exclusion (Property 3).
 */
export const structuredFieldsArb: fc.Arbitrary<StructuredFields> = fc.record(
  {
    name: nameArb,
    description: descriptionArb,
    body: bodyArb,
    license: fc.option(fc.string({ minLength: 1, maxLength: 40 }), { nil: undefined }),
    compatibility: fc.option(fc.string({ minLength: 1, maxLength: 500 }), {
      nil: undefined,
    }),
    metadata: fc.option(metadataArb, { nil: undefined }),
    allowedTools: fc.option(fc.string({ minLength: 1, maxLength: 60 }), {
      nil: undefined,
    }),
    version: fc.option(fc.string({ minLength: 1, maxLength: 10 }), { nil: undefined }),
  },
  { requiredKeys: ['name', 'description', 'body'] },
);

/** A single validator diagnostic (error or warning) with a message. */
export const diagnosticArb = fc.record({
  severity: fc.constantFrom('error' as const, 'warning' as const),
  message: fc.string({ maxLength: 120 }),
});

/** A mixed set of diagnostics (Properties 4, 5, 6). */
export const diagnosticsArb = fc.array(diagnosticArb, { maxLength: 12 });

export const VALIDATION_STATUSES = ['generating', 'valid', 'invalid', 'error'] as const;

/** Skill records for the library filters (Properties 11, 12). */
export const skillRecordArb = fc.record({
  id: fc.uuid(),
  name: fc.string({ maxLength: 40 }),
  description: fc.string({ maxLength: 120 }),
  validationStatus: fc.constantFrom(...VALIDATION_STATUSES),
});

export const skillRecordsArb = fc.array(skillRecordArb, { maxLength: 20 });

export const PLATFORMS = ['kiro', 'claude', 'amazon-quick', 'openai-codex'] as const;

/** An arbitrary subset of the four target platforms (Property 7). */
export const platformSelectionArb: fc.Arbitrary<(typeof PLATFORMS)[number][]> = fc
  .subarray([...PLATFORMS])
  .map((a) => a);

/** Optional reference file metadata (one directory level deep). */
export const fileMetaArb = fc.record({
  path: fc
    .array(fc.constantFrom(...ALNUM), { minLength: 1, maxLength: 10 })
    .map((a) => `${a.join('')}.md`),
  description: fc.string({ maxLength: 60 }),
});

/** A canonical skill (adapters/packaging input). */
export const canonicalSkillArb = fc.record(
  {
    name: nameArb,
    description: descriptionArb,
    body: bodyArb,
    license: fc.option(fc.string({ minLength: 1, maxLength: 40 }), { nil: undefined }),
    compatibility: fc.option(fc.string({ minLength: 1, maxLength: 500 }), {
      nil: undefined,
    }),
    metadata: fc.option(metadataArb, { nil: undefined }),
    allowedTools: fc.option(fc.string({ minLength: 1, maxLength: 60 }), {
      nil: undefined,
    }),
    references: fc.option(fc.array(fileMetaArb, { maxLength: 3 }), { nil: undefined }),
  },
  { requiredKeys: ['name', 'description', 'body'] },
);

/** Name that sometimes carries a Claude reserved word (Property 9 reserved-word branch). */
export const reservedOrPlainNameArb = fc.oneof(
  nameArb,
  fc.constantFrom(
    'anthropic',
    'claude',
    'claude-helper',
    'my-anthropic-tool',
    'build-claude-skill',
  ),
);

/** Description that sometimes carries angle brackets (Property 9 transform branch). */
export const angleBracketDescriptionArb = fc.oneof(
  descriptionArb,
  descriptionArb.map((d) => `<${d.slice(0, 1000)}>`),
  fc.constant('use <this> when handling > or < inputs'),
);

/** A canonical skill biased toward the Claude edge cases. */
export const claudeSkillArb = fc.record(
  {
    name: reservedOrPlainNameArb,
    description: angleBracketDescriptionArb,
    body: bodyArb,
  },
  { requiredKeys: ['name', 'description', 'body'] },
);
