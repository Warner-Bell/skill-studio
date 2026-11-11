import type { PlatformAdapter } from '../types';

/**
 * Kiro adapter (R11.2). Canonical passthrough: emits the canonical SKILL.md unchanged
 * at `.kiro/skills/<name>/SKILL.md`.
 */
export const kiroAdapter: PlatformAdapter = {
  platform: 'kiro',
  transform(skill, canonicalMd) {
    return {
      files: [{ path: `.kiro/skills/${skill.name}/SKILL.md`, content: canonicalMd }],
    };
  },
};
