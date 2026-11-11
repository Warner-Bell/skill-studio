import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { assemble, parse } from '../assembler';
import { kiroAdapter } from '../adapters/kiro';
import { codexAdapter } from '../adapters/codex';
import { amazonQuickAdapter } from '../adapters/amazonQuick';
import { claudeAdapter } from '../adapters/claude';
import { ADAPTERS, getAdapter, ALL_PLATFORMS } from '../adapters/registry';
import { assemblePackage } from '../packaging';
import type { PlatformAdapter, TargetPlatform } from '../types';
import { canonicalSkillArb, claudeSkillArb, platformSelectionArb } from './generators';

const RUNS = 100;
const RESERVED = /anthropic|claude/i;

describe('adapters and packaging', () => {
  // Feature: skill-studio, Property 8: Placement adapters derive path from name and pass canonical through
  it('Property 8: Kiro and Codex emit canonical unchanged at name-derived paths', () => {
    fc.assert(
      fc.property(canonicalSkillArb, (skill) => {
        const { canonicalMd } = assemble(skill);

        const kiro = kiroAdapter.transform(skill, canonicalMd);
        expect(kiro.files).toHaveLength(1);
        expect(kiro.files[0].path).toBe(`.kiro/skills/${skill.name}/SKILL.md`);
        expect(kiro.files[0].content).toBe(canonicalMd);

        const codex = codexAdapter.transform(skill, canonicalMd);
        expect(codex.files).toHaveLength(1);
        expect(codex.files[0].path).toBe(`.codex/skills/${skill.name}/SKILL.md`);
        expect(codex.files[0].content).toBe(canonicalMd);
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: skill-studio, Property 9: Passthrough adapters preserve canonical content and enforce platform field rules
  it('Property 9: Amazon Quick frontmatter byte-identical; Claude sanitizes description and flags reserved names without renaming', () => {
    fc.assert(
      fc.property(claudeSkillArb, (skill) => {
        const { canonicalMd } = assemble(skill);

        // Amazon Quick: canonical SKILL.md with byte-identical frontmatter.
        const quick = amazonQuickAdapter.transform(skill, canonicalMd);
        const quickSkillMd = quick.files.find((f) => f.path.endsWith('SKILL.md'));
        expect(quickSkillMd?.content).toBe(canonicalMd);

        // Claude: description has no angle brackets; name preserved; reserved -> Adapter_Issue.
        const claude = claudeAdapter.transform(skill, canonicalMd);
        const emitted = parse(claude.files[0].content);
        expect(emitted.description).toBe(skill.description.replace(/[<>]/g, ''));
        expect(emitted.description).not.toMatch(/[<>]/);
        // Name unchanged -> path still derives from the original name (R4.2 preserved).
        expect(claude.files[0].path).toBe(`.claude/skills/${skill.name}/SKILL.md`);
        expect(emitted.name).toBe(skill.name);

        const hasReservedIssue = (claude.issues ?? []).some(
          (i) => i.platform === 'claude' && i.severity === 'error',
        );
        expect(hasReservedIssue).toBe(RESERVED.test(skill.name));
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: skill-studio, Property 7: Package contents match the platform selection
  it('Property 7: package holds the canonical SKILL.md and exactly one bundle per selected platform', () => {
    fc.assert(
      fc.property(canonicalSkillArb, platformSelectionArb, (skill, platforms) => {
        const { canonicalMd } = assemble(skill);
        const pkg = assemblePackage(skill, canonicalMd, platforms);

        expect(pkg.canonicalMd).toBe(canonicalMd);

        const selected = new Set(platforms);
        const bundled = pkg.bundles.map((b) => b.platform);
        // No duplicate bundles.
        expect(new Set(bundled).size).toBe(bundled.length);
        // A bundle exists iff the platform was selected.
        for (const p of ALL_PLATFORMS) {
          expect(bundled.includes(p)).toBe(selected.has(p));
        }
      }),
      { numRuns: RUNS },
    );
  });

  // Unit test (7.12): registry contains all four platforms; stub adapter is additive.
  it('registry contains all four platforms and accepts an additive stub adapter', () => {
    expect(Object.keys(ADAPTERS).sort()).toEqual(
      ['amazon-quick', 'claude', 'kiro', 'openai-codex'].sort(),
    );
    for (const p of ALL_PLATFORMS) {
      expect(getAdapter(p).platform).toBe(p);
    }
    // Adding a stub adapter requires no change to existing adapters.
    const stub: PlatformAdapter = {
      platform: 'stub' as unknown as TargetPlatform,
      transform: (_s, md) => ({ files: [{ path: 'stub/SKILL.md', content: md }] }),
    };
    const extended = { ...ADAPTERS, stub };
    expect(extended.stub.transform).toBeTypeOf('function');
    expect(extended.kiro).toBe(ADAPTERS.kiro); // existing adapter untouched
  });
});
