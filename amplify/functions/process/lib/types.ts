/** Shared types for the pure-logic core (adapters, packaging). */

export interface FileMeta {
  path: string;
  description: string;
}

export type TargetPlatform = 'kiro' | 'claude' | 'amazon-quick' | 'openai-codex';

/** The canonical skill fed to adapters and packaging. `name` is also the directory name. */
export interface CanonicalSkill {
  name: string;
  description: string;
  body: string;
  license?: string;
  compatibility?: string;
  metadata?: Record<string, string>;
  allowedTools?: string;
  scripts?: FileMeta[];
  references?: FileMeta[];
}

export interface AdapterIssue {
  platform: TargetPlatform;
  severity: 'error' | 'warning';
  message: string;
}

export interface AdapterOutput {
  files: { path: string; content: string }[];
  /**
   * Per-platform findings (e.g. Claude reserved words). Distinct from spec-validation
   * issues: never merged into validationIssues, never change validationStatus, never
   * gate packaging (R5.6, R9.4, R11.8).
   */
  issues?: AdapterIssue[];
}

export interface PlatformAdapter {
  readonly platform: TargetPlatform;
  transform(skill: CanonicalSkill, canonicalMd: string): AdapterOutput;
}
