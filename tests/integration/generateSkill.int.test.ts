import { describe, it, expect } from 'vitest';
import { asUser, signOut, USER_A, RUN } from './harness';

/**
 * Task 3.10 — integration test for the generateSkill mutation (R3, R16) against the live
 * backend. Confirms the Converse Lambda (Nova Pro primary / Sonnet 4.6 fallback) returns the
 * three structured fields with a spec-shaped name. Self-skips unless RUN_INTEGRATION=1.
 */
describe.skipIf(!RUN)('integration: generateSkill (3.10)', () => {
  it('returns name/description/body for a natural-language description', async () => {
    const client = await asUser(USER_A);
    const res = await client.mutations.generateSkill({
      description:
        'A skill that summarizes long support tickets into three bullet points. ' +
        'Use it when a ticket thread exceeds ten messages.',
    });

    expect(res.errors, JSON.stringify(res.errors)).toBeFalsy();
    const skill = res.data;
    expect(skill).toBeTruthy();
    expect(typeof skill!.name).toBe('string');
    expect(skill!.name.length).toBeGreaterThan(0);
    // name must be spec-shaped (lowercase, digits, hyphens; no leading/trailing/consecutive)
    expect(skill!.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(skill!.description.length).toBeGreaterThan(0);
    expect(skill!.body.length).toBeGreaterThan(0);

    await signOut();
  }, 60_000);
});
