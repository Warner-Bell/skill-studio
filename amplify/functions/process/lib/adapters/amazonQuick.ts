import type { PlatformAdapter } from '../types';

/**
 * Amazon Quick adapter (R11.5). Canonical passthrough with no platform-specific
 * frontmatter changes: emits the canonical SKILL.md (frontmatter byte-identical) plus
 * the optional `references/` directory. The user imports it via the Skills tab.
 */
export const amazonQuickAdapter: PlatformAdapter = {
  platform: 'amazon-quick',
  transform(skill, canonicalMd) {
    const files = [{ path: `${skill.name}/SKILL.md`, content: canonicalMd }];
    for (const ref of skill.references ?? []) {
      files.push({
        path: `${skill.name}/references/${ref.path}`,
        content: '', // reference file bodies are supplied at author time; metadata only here
      });
    }
    return { files };
  },
};
