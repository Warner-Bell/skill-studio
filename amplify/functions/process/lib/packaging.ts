import type { CanonicalSkill, TargetPlatform, AdapterIssue } from './types';
import { getAdapter } from './adapters/registry';

/**
 * Pure package assembly (R9.3, R13.1, R13.2). Produces the canonical SKILL.md plus
 * exactly one bundle per selected platform (deduped), and no bundle for an unselected
 * platform. The zip + S3 upload is performed by the Lambda handler over this structure;
 * this function stays pure so Property 7 can validate it without infrastructure.
 */

export interface PackageBundle {
  platform: TargetPlatform;
  files: { path: string; content: string }[];
}

export interface SkillPackage {
  canonicalMd: string;
  bundles: PackageBundle[];
  issues: AdapterIssue[];
}

export function assemblePackage(
  skill: CanonicalSkill,
  canonicalMd: string,
  platforms: TargetPlatform[],
): SkillPackage {
  const seen = new Set<TargetPlatform>();
  const bundles: PackageBundle[] = [];
  const issues: AdapterIssue[] = [];

  for (const platform of platforms) {
    if (seen.has(platform)) continue; // exactly one bundle per selected platform
    seen.add(platform);
    const out = getAdapter(platform).transform(skill, canonicalMd);
    bundles.push({ platform, files: out.files });
    if (out.issues) issues.push(...out.issues);
  }

  return { canonicalMd, bundles, issues };
}
