import yaml from 'js-yaml';

/**
 * Deterministic assembler (R4). The single component that composes the canonical
 * SKILL.md (R4.3). The model supplies content; this code owns format, so generation
 * quality never dictates spec correctness.
 *
 * Only the six spec-permitted frontmatter fields may appear (R4.5, R4.6):
 *   name, description, license, compatibility, metadata, allowed-tools
 * Any other key on the input (e.g. `version`) is excluded. There is deliberately no
 * `version` field and no cross-file version sync.
 */

export const PERMITTED_FRONTMATTER = [
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
] as const;

export interface AssembleInput {
  name: string;
  description: string;
  body: string;
  license?: string;
  compatibility?: string;
  metadata?: Record<string, string>;
  allowedTools?: string; // serialized as the frontmatter key `allowed-tools`
  // Note: assemble() reads only the six known fields, so any extra keys on the input
  // object (e.g. `version`, or CanonicalSkill's scripts/references) are ignored at
  // runtime and excluded from the output (R4.6). No index signature is declared, so
  // concrete types like CanonicalSkill assign cleanly.
}

export interface AssembledSkill {
  canonicalMd: string; // the SKILL.md string, single source of truth
  dirName: string; // always identical to `name` (R4.2)
}

export interface ParsedSkill {
  name?: string;
  description?: string;
  body: string;
  frontmatter: Record<string, unknown>;
}

/**
 * Compose the canonical SKILL.md from structured fields (R4.1). Frontmatter carries
 * only the provided spec-permitted fields; the directory name equals `name` (R4.2).
 */
export function assemble(fields: AssembleInput): AssembledSkill {
  const fm: Record<string, unknown> = {};
  if (fields.name !== undefined) fm.name = fields.name;
  if (fields.description !== undefined) fm.description = fields.description;
  if (fields.license !== undefined) fm.license = fields.license;
  if (fields.compatibility !== undefined) fm.compatibility = fields.compatibility;
  if (fields.metadata !== undefined) fm.metadata = fields.metadata;
  if (fields.allowedTools !== undefined) fm['allowed-tools'] = fields.allowedTools;

  const yamlStr = yaml.dump(fm, { lineWidth: -1, sortKeys: false, noRefs: true }).trimEnd();
  const body = fields.body ?? '';
  const canonicalMd = `---\n${yamlStr}\n---\n\n${body}\n`;

  return { canonicalMd, dirName: fields.name };
}

/**
 * Parse a canonical SKILL.md back into frontmatter and body. Companion to `assemble`
 * used for round-trip verification (R4.7).
 */
export function parse(canonicalMd: string): ParsedSkill {
  const match = /^---\n([\s\S]*?)\n---\n\n([\s\S]*)\n$/.exec(canonicalMd);
  if (!match) {
    throw new Error('Malformed SKILL.md: could not separate frontmatter from body');
  }
  const frontmatter = (yaml.load(match[1]) as Record<string, unknown>) ?? {};
  const body = match[2];
  return {
    name: frontmatter.name as string | undefined,
    description: frontmatter.description as string | undefined,
    body,
    frontmatter,
  };
}
