import { describe, it, expect } from 'vitest';
import { asUser, signOut, USER_A, RUN } from './harness';

/**
 * Task 7.11 — integration test for S3 storage and retrieval (R13). Create a spec-valid Skill,
 * run validateAndPackage (process Lambda: assemble -> validate -> adapt -> package -> S3 upload),
 * then retrieve the bundle via a signed URL and confirm it is a real zip. Self-skips unless
 * RUN_INTEGRATION=1.
 */
describe.skipIf(!RUN)('integration: S3 storage and retrieval (7.11)', () => {
  it('packages a valid skill to S3 and retrieves the bundle via a signed URL', async () => {
    const a = await asUser(USER_A);
    const created = await a.models.Skill.create({
      name: 's3-roundtrip-probe',
      description:
        'Packages a skill bundle to S3. Use it in the 7.11 integration test to verify ' +
        'storage and signed-URL retrieval when a skill is finalized.',
      body: '# S3 Roundtrip Probe\n\nA non-trivial body so the packaged bundle is meaningful.',
      targetPlatforms: ['kiro'],
    });
    expect(created.errors, JSON.stringify(created.errors)).toBeFalsy();
    const id = created.data!.id;

    const packaged = await a.mutations.validateAndPackage({ skillId: id });
    expect(packaged.errors, JSON.stringify(packaged.errors)).toBeFalsy();
    const skill = packaged.data!;
    expect(skill.validationStatus).toBe('valid');
    expect(skill.s3Key, 'expected an s3Key after packaging').toBeTruthy();

    // Retrieve via the server-side presign query (R13.4) and confirm it is a zip (PK magic).
    const link = await a.queries.getBundleUrl({ skillId: id });
    expect(link.errors, JSON.stringify(link.errors)).toBeFalsy();
    const url = link.data!;
    expect(url, 'expected a presigned URL').toBeTruthy();
    const resp = await fetch(url);
    expect(resp.ok, `signed-URL fetch status ${resp.status}`).toBe(true);
    const buf = new Uint8Array(await resp.arrayBuffer());
    expect(buf.length).toBeGreaterThan(0);
    expect(buf[0]).toBe(0x50); // 'P'
    expect(buf[1]).toBe(0x4b); // 'K' -> zip

    await a.models.Skill.delete({ id });
    await signOut();
  }, 90_000);
});
