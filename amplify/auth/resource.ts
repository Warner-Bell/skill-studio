import { defineAuth } from '@aws-amplify/backend';

/**
 * Cognito user pool with email login (R1.1, R1.2).
 * Owner-based authorization on the Skill model provides per-user data isolation;
 * this resource only establishes identity.
 */
export const auth = defineAuth({
  loginWith: { email: true },
});
