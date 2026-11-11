import { defineBackend } from '@aws-amplify/backend';
import { Stack, Tags } from 'aws-cdk-lib';
import { PolicyStatement, Effect } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { processSkill } from './functions/process/resource';
import { generateSkillFn } from './functions/generate/resource';
import { bundleUrlFn } from './functions/bundleUrl/resource';

/**
 * Backend composition (R15.1): auth + data + storage + process + generate + bundle-url.
 */
const backend = defineBackend({
  auth,
  data,
  storage,
  processSkill,
  generateSkillFn,
  bundleUrlFn,
});

/**
 * Least-privilege Bedrock access (R16.3): the primary model ARN, the fallback
 * inference-profile ARN, and the underlying foundation model the profile routes to.
 * The `us.` cross-region profile routes across us-east-1/us-east-2/us-west-2, so the
 * underlying foundation-model ARN is region-wildcarded; nothing else is granted.
 */
const dataStack = Stack.of(backend.data.resources.graphqlApi);
const account = dataStack.account;

const bedrockPolicy = new PolicyStatement({
  effect: Effect.ALLOW,
  actions: ['bedrock:InvokeModel'],
  resources: [
    'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0',
    `arn:aws:bedrock:us-east-1:${account}:inference-profile/us.anthropic.claude-sonnet-4-6`,
    'arn:aws:bedrock:*::foundation-model/anthropic.claude-sonnet-4-6',
  ],
});

// Grant to the generation function (it calls Bedrock Converse with primary + fallback).
backend.generateSkillFn.resources.lambda.addToRolePolicy(bedrockPolicy);

/**
 * Workload resource tagging. Every deployed resource must carry:
 *   auto-delete = no   (retention marker; excludes resources from auto-cleanup)
 *   Name        = skill-studio (workload identity)
 *
 * CDK Tags are Aspects that propagate to every taggable construct within a
 * stack's scope. We tag each backend nested stack AND the root stack explicitly
 * so coverage is guaranteed across the nested-stack boundary.
 */
const WORKLOAD_TAGS: Record<string, string> = {
  'auto-delete': 'no',
  Name: 'skill-studio',
};

const stacksToTag = new Set<Stack>([
  Stack.of(backend.auth.resources.userPool),
  dataStack,
  Stack.of(backend.storage.resources.bucket),
  Stack.of(backend.processSkill.resources.lambda),
  Stack.of(backend.generateSkillFn.resources.lambda),
  Stack.of(backend.bundleUrlFn.resources.lambda),
]);

// Include the root (parent) stack for any root-level resources.
for (const stack of [...stacksToTag]) {
  if (stack.nestedStackParent) stacksToTag.add(stack.nestedStackParent);
}

for (const stack of stacksToTag) {
  for (const [key, value] of Object.entries(WORKLOAD_TAGS)) {
    Tags.of(stack).add(key, value);
  }
}
