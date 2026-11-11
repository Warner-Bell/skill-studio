import { describe, it, expect } from 'vitest';
import { asUser, signOut, USER_A, USER_B, RUN } from './harness';

/**
 * Task 9.6 — integration test for owner isolation (R1). User A creates a Skill; User B must
 * neither see it in a list nor fetch it by id (allow.owner()). Self-skips unless RUN_INTEGRATION=1.
 */
describe.skipIf(!RUN)('integration: owner isolation (9.6)', () => {
  it("a user cannot see or fetch another user's skills", async () => {
    const a = await asUser(USER_A);
    const created = await a.models.Skill.create({
      name: 'owner-iso-probe',
      description: 'Owner isolation probe. Use it only in the 9.6 integration test.',
    });
    expect(created.errors, JSON.stringify(created.errors)).toBeFalsy();
    const id = created.data!.id;

    const b = await asUser(USER_B);
    const bList = await b.models.Skill.list();
    expect(bList.errors, JSON.stringify(bList.errors)).toBeFalsy();
    expect(bList.data.some((s) => s.id === id)).toBe(false);

    const bGet = await b.models.Skill.get({ id });
    expect(bGet.data).toBeNull();

    // cleanup as the owner
    const a2 = await asUser(USER_A);
    await a2.models.Skill.delete({ id });
    await signOut();
  }, 60_000);
});
