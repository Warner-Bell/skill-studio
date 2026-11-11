import { assemble, parse } from './assembler';
import { specValidate } from './specValidator';
import { qualityChecks } from './quality';
import { mapDiagnostics, type ValidationIssue } from './validate';
import { canPackage } from './gate';
import { assemblePackage, type SkillPackage } from './packaging';
import type { CanonicalSkill, TargetPlatform, AdapterIssue } from './types';

/**
 * Pure pipeline orchestration (R4, R5, R9, R11, R13). The Lambda handler supplies I/O
 * (fetch record, zip, S3 upload, persist); this function owns the deterministic core so
 * it is unit-testable without infrastructure. Each stage is guarded: any thrown error
 * yields status `error` rather than an unhandled exception.
 *
 * Adapter_Issues never change status and never gate packaging (R5.6, R9.4, R11.8): a
 * Claude reserved-word Adapter_Issue leaves an otherwise-valid skill `valid`.
 */

export type PipelineStatus = 'valid' | 'invalid' | 'error';

export interface PipelineResult {
  canonicalMd: string;
  status: PipelineStatus;
  issues: ValidationIssue[];
  adapterIssues: AdapterIssue[];
  package?: SkillPackage;
  errorMessage?: string;
}

export function runPipeline(
  skill: CanonicalSkill,
  platforms: TargetPlatform[],
): PipelineResult {
  try {
    // 1. Assemble (R4).
    const { canonicalMd, dirName } = assemble(skill);
    const parsed = parse(canonicalMd);

    // 2. Validate against the spec (R5).
    const presentFiles = [
      ...(skill.references ?? []),
      ...(skill.scripts ?? []),
    ].map((f) => f.path);
    const specDiagnostics = specValidate({
      frontmatter: parsed.frontmatter,
      body: parsed.body,
      dirName,
      presentFiles,
    });
    // Non-gating quality heuristics (FEAT-003): warning-severity only, so canPackage()
    // still allows packaging (R9.2) and a spec-legal skill stays 'valid'. Order matters:
    // spec diagnostics FIRST, then quality warnings.
    const qualityDiagnostics = qualityChecks({
      name: skill.name,
      description: skill.description,
      body: skill.body,
    });
    // Gate uses issue severity; the pipeline sets its own status below (R9.1, R9.2).
    const { issues } = mapDiagnostics([...specDiagnostics, ...qualityDiagnostics]);

    // 3. Gate on error severity only (R9.1, R9.2).
    if (!canPackage(issues)) {
      return { canonicalMd, status: 'invalid', issues, adapterIssues: [] };
    }

    // 4. Adapt + package (R9.3, R11, R13). Adapter issues are collected, not gating.
    const pkg = assemblePackage(skill, canonicalMd, platforms);
    return {
      canonicalMd,
      status: 'valid',
      issues,
      adapterIssues: pkg.issues,
      package: pkg,
    };
  } catch (e) {
    return {
      canonicalMd: '',
      status: 'error',
      issues: [],
      adapterIssues: [],
      errorMessage: e instanceof Error ? e.message : 'process failure',
    };
  }
}
