/**
 * Integration-test harness (3.10 / 7.11 / 9.6). Configures Amplify against the LIVE sandbox
 * (amplify_outputs.json) and signs a test user in so tests exercise the deployed backend under
 * real userPool auth. Run only with RUN_INTEGRATION=1 (tests self-skip otherwise) so the normal
 * `vitest run` stays offline. Users are provisioned by tests/integration/provision-test-users.sh.
 */
import { Amplify } from 'aws-amplify';
import { signIn, signOut } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../../amplify/data/resource';
import outputs from '../../amplify_outputs.json';

Amplify.configure(outputs);

export const RUN = process.env.RUN_INTEGRATION === '1';

export const USER_A = { username: 'skillstudio-test-a@example.com', password: 'TestPass123!' };
export const USER_B = { username: 'skillstudio-test-b@example.com', password: 'TestPass123!' };

export type IntegrationClient = ReturnType<typeof generateClient<Schema>>;

/** Sign out any current session, sign in as the given user, return an authed Data client. */
export async function asUser(u: { username: string; password: string }): Promise<IntegrationClient> {
  try {
    await signOut();
  } catch {
    /* no active session */
  }
  await signIn({ username: u.username, password: u.password });
  return generateClient<Schema>({ authMode: 'userPool' });
}

export { signOut };
