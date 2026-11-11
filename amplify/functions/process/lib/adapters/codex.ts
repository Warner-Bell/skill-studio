import type { PlatformAdapter } from '../types';

/**
 * OpenAI Codex adapter (R11.6). Canonical passthrough: emits the canonical SKILL.md
 * unchanged at `.codex/skills/<name>/SKILL.md`. A distributable plugin wrapper is a
 * future extension, out of scope for v1.
 */
export const codexAdapter: PlatformAdapter = {
  platform: 'openai-codex',
  transform(skill, canonicalMd) {
    return {
      files: [{ path: `.codex/skills/${skill.name}/SKILL.md`, content: canonicalMd }],
    };
  },
};
