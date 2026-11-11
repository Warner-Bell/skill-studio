import type { PlatformAdapter, TargetPlatform } from '../types';
import { kiroAdapter } from './kiro';
import { claudeAdapter } from './claude';
import { amazonQuickAdapter } from './amazonQuick';
import { codexAdapter } from './codex';

/**
 * Adapter registry (R11.1, R11.7). New platforms are additive: register a new adapter
 * here without modifying any existing adapter.
 */
export const ADAPTERS: Record<TargetPlatform, PlatformAdapter> = {
  kiro: kiroAdapter,
  claude: claudeAdapter,
  'amazon-quick': amazonQuickAdapter,
  'openai-codex': codexAdapter,
};

export function getAdapter(platform: TargetPlatform): PlatformAdapter {
  return ADAPTERS[platform];
}

export const ALL_PLATFORMS = Object.keys(ADAPTERS) as TargetPlatform[];
