import type { PlatformAdapter, AdapterIssue } from '../types';
import { assemble } from '../assembler';

const RESERVED = /anthropic|claude/i;

/**
 * Claude adapter (R11.3, R11.4). Two distinct behaviors:
 *  - description: non-destructive transform removing angle-bracket characters (`<`,`>`)
 *    to satisfy the Claude no-angle-bracket rule. The rest of the content is intact.
 *  - name: never renamed. If it contains the reserved word `anthropic` or `claude`,
 *    record an error-severity Adapter_Issue (distinct from a validation issue, so it does
 *    NOT change validationStatus) and preserve `name` unchanged so it still equals the
 *    directory name (R4.2). The 1024-char description limit is the spec's, not a stale cap.
 */
export const claudeAdapter: PlatformAdapter = {
  platform: 'claude',
  transform(skill) {
    const sanitizedDescription = skill.description.replace(/[<>]/g, '');
    // Re-assemble with the sanitized description; name (and thus dir name) preserved.
    const { canonicalMd } = assemble({ ...skill, description: sanitizedDescription });

    const issues: AdapterIssue[] = [];
    if (RESERVED.test(skill.name)) {
      issues.push({
        platform: 'claude',
        severity: 'error',
        message:
          `The name "${skill.name}" contains a Claude reserved word (anthropic/claude). ` +
          `The name is preserved unchanged (it must equal the directory name); rename it ` +
          `before publishing to Claude.`,
      });
    }

    return {
      files: [{ path: `.claude/skills/${skill.name}/SKILL.md`, content: canonicalMd }],
      issues: issues.length ? issues : undefined,
    };
  },
};
