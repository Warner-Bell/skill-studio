import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../../amplify/data/resource';

/**
 * Shared Amplify Data client, typed from the code-first schema. Used by every screen
 * for model CRUD, the generateSkill generation route, and the validateAndPackage mutation.
 */
export const client = generateClient<Schema>();

export type SkillRecord = Schema['Skill']['type'];
