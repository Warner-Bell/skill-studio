import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { globSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Wave 1.5 smoke tests (R15.1, R15.2).
 * Assert the backend composes auth + data, the schema is code-first (no schema.graphql),
 * and the frontend is a Vite SPA with no server-side-rendering entrypoint.
 */

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('Feature: skill-studio, backend composition (R15.1)', () => {
  const backend = read('amplify/backend.ts');

  it('backend.ts composes auth and data via defineBackend', () => {
    expect(backend).toMatch(/defineBackend\s*\(/);
    expect(backend).toMatch(/\bauth\b/);
    expect(backend).toMatch(/\bdata\b/);
    expect(backend).toMatch(/\bstorage\b/);
    expect(backend).toMatch(/\bprocessSkill\b/);
  });

  it('imports auth and data resources', () => {
    expect(backend).toMatch(/from '\.\/auth\/resource'/);
    expect(backend).toMatch(/from '\.\/data\/resource'/);
  });
});

describe('Feature: skill-studio, code-first schema (R15.1)', () => {
  it('data schema is defined in TypeScript with defineData', () => {
    const data = read('amplify/data/resource.ts');
    expect(data).toMatch(/defineData\s*\(/);
    expect(data).toMatch(/a\.schema\s*\(/);
  });

  it('no schema.graphql exists anywhere in the project', () => {
    const matches = globSync('**/schema.graphql', {
      cwd: root,
      exclude: (p) => p.includes('node_modules'),
    });
    expect(matches).toEqual([]);
  });
});

describe('Feature: skill-studio, Vite SPA with no SSR (R15.2)', () => {
  it('has a single-page index.html with a root mount node', () => {
    const html = read('index.html');
    expect(html).toMatch(/<div id="root">/);
    expect(html).toMatch(/src="\/src\/main\.tsx"/);
  });

  it('has no server-side rendering entrypoint', () => {
    expect(existsSync(resolve(root, 'src/entry-server.tsx'))).toBe(false);
    expect(existsSync(resolve(root, 'src/entry-server.ts'))).toBe(false);
    expect(existsSync(resolve(root, 'server.ts'))).toBe(false);
    expect(existsSync(resolve(root, 'server.js'))).toBe(false);
  });

  it('vite config declares no SSR entry', () => {
    const vite = read('vite.config.ts');
    expect(vite).not.toMatch(/ssr\s*:/);
  });
});
