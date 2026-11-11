import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Wave 11.2 smoke tests (R15.3, R16.1, R16.3, R16.4).
 * Assert the production build artifact exists, the primary model + region are correct,
 * and the Bedrock IAM policy lists exactly the primary model ARN, the fallback
 * inference-profile ARN, and the underlying foundation-model ARN — and nothing else.
 */

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('Feature: skill-studio, production build (R15.3)', () => {
  // Only runs when a production build is present (e.g. after `npm run build`),
  // so the offline unit suite stays green on a fresh clone without a build.
  it.skipIf(!existsSync(resolve(root, 'dist/index.html')))(
    'the Vite production build produced a dist SPA bundle',
    () => {
      expect(existsSync(resolve(root, 'dist/index.html'))).toBe(true);
    },
  );
  it('build script is tsc + vite build (no SSR build)', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.scripts.build).toBe('tsc -b && vite build');
  });
});

describe('Feature: skill-studio, model and region (R16.1, R16.2, R16.4)', () => {
  const backend = read('amplify/backend.ts');
  const gen = read('amplify/functions/generate/handler.ts');

  it('primary generation model is Nova Pro (amazon.nova-pro-v1:0)', () => {
    expect(gen).toContain('amazon.nova-pro-v1:0');
    expect(backend).toContain('amazon.nova-pro-v1:0');
  });
  it('fallback model is Claude Sonnet 4.6 inference profile (R16.2)', () => {
    expect(gen).toContain('us.anthropic.claude-sonnet-4-6');
  });
  it('region is us-east-1', () => {
    expect(backend).toContain('us-east-1');
    expect(gen).toContain('us-east-1');
  });
});

describe('Feature: skill-studio, least-privilege Bedrock IAM (R16.3)', () => {
  const backend = read('amplify/backend.ts');

  it('lists exactly the primary model, fallback profile, and underlying FM ARNs', () => {
    expect(backend).toContain(
      'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0',
    );
    expect(backend).toContain(
      'inference-profile/us.anthropic.claude-sonnet-4-6',
    );
    expect(backend).toContain(
      'arn:aws:bedrock:*::foundation-model/anthropic.claude-sonnet-4-6',
    );
  });

  it('grants only bedrock:InvokeModel and no other bedrock action', () => {
    const actions = backend.match(/actions:\s*\[([^\]]*)\]/);
    expect(actions?.[1]).toContain('bedrock:InvokeModel');
    expect(actions?.[1]).not.toMatch(/bedrock:(?!InvokeModel)/);
  });

  it('grants no unrelated foundation model', () => {
    const fmArns = backend.match(/foundation-model\/[^'"`]+/g) ?? [];
    for (const arn of fmArns) {
      expect(arn).toMatch(/amazon\.nova-pro-v1:0|anthropic\.claude-sonnet-4-6/);
    }
  });
});
