#!/usr/bin/env node
// Destroy everything scripts/deploy.mjs (or an Amplify Hosting app) creates, then sweep.
//
//  1. Find the backend stacks: the sandbox stack for identifier "skill-studio"
//     (amplify-<backend>-<identifier>-sandbox-<hash>) and, for any Amplify Hosting app named
//     "skill-studio", every amplify-<appId>-* branch stack.
//  2. Walk each stack tree and record what it contains BEFORE deleting: DynamoDB tables,
//     S3 buckets, Cognito user and identity pools, Lambda functions, log groups, AppSync APIs.
//     Branch deployments retain tables, buckets and user pools by default, so deleting the
//     stack alone leaves them behind.
//  3. Delete the stacks, then the Hosting app.
//  4. Delete every recorded resource that still exists (deletion protection is turned off
//     first), plus /aws/lambda/<function> and /aws/appsync/apis/<id> log groups.
//  5. Sweep: report anything still present and exit 1 if so.
//
// Usage: node scripts/destroy.mjs          plan only (lists what exists)
//        node scripts/destroy.mjs --yes    delete
// Region: AWS_REGION (default us-east-1).
import { execFileSync } from 'node:child_process';

const APP_NAME = 'skill-studio';
const SANDBOX_IDS = ['skill-studio', 'skillstudio'];
const REGION = process.env.AWS_REGION || 'us-east-1';
const YES = process.argv.includes('--yes');

function aws(args, { quiet = false } = {}) {
  try {
    const out = execFileSync('aws', [...args, '--region', REGION, '--output', 'json'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', quiet ? 'ignore' : 'inherit'],
    });
    return out.trim() ? JSON.parse(out) : {};
  } catch (e) {
    if (quiet) return null;
    throw e;
  }
}

const LIVE = ['CREATE_COMPLETE', 'UPDATE_COMPLETE', 'UPDATE_ROLLBACK_COMPLETE', 'ROLLBACK_COMPLETE',
  'CREATE_FAILED', 'DELETE_FAILED', 'UPDATE_ROLLBACK_FAILED', 'IMPORT_COMPLETE'];

function rootStacks() {
  const all = aws(['cloudformation', 'list-stacks', '--stack-status-filter', ...LIVE]).StackSummaries || [];
  const roots = all.filter((s) => !s.ParentId).map((s) => s.StackName);
  const sandbox = roots.filter((n) => n.startsWith('amplify-') &&
    SANDBOX_IDS.some((id) => n.includes(`-${id}-sandbox-`)));
  const apps = (aws(['amplify', 'list-apps']).apps || []).filter((a) => a.name === APP_NAME);
  const hosted = apps.flatMap((a) => roots.filter((n) => n.startsWith(`amplify-${a.appId}-`)));
  return { stacks: [...sandbox, ...hosted], apps: apps.map((a) => a.appId) };
}

function walk(stack, found) {
  const res = aws(['cloudformation', 'list-stack-resources', '--stack-name', stack]).StackResourceSummaries || [];
  for (const r of res) {
    const id = r.PhysicalResourceId;
    if (!id) continue;
    const t = r.ResourceType;
    if (t === 'AWS::CloudFormation::Stack') walk(id, found);
    else if (t === 'AWS::DynamoDB::Table' || t === 'Custom::AmplifyDynamoDBTable') found.tables.add(id);
    else if (t === 'AWS::S3::Bucket') found.buckets.add(id);
    else if (t === 'AWS::Cognito::UserPool') found.userPools.add(id);
    else if (t === 'AWS::Cognito::IdentityPool') found.identityPools.add(id);
    else if (t === 'AWS::Lambda::Function') found.logGroups.add(`/aws/lambda/${id}`);
    else if (t === 'AWS::Logs::LogGroup') found.logGroups.add(id);
    else if (t === 'AWS::AppSync::GraphQLApi') found.logGroups.add(`/aws/appsync/apis/${id.split('/').pop()}`);
  }
}

const exists = {
  tables: (n) => aws(['dynamodb', 'describe-table', '--table-name', n], { quiet: true }) !== null,
  buckets: (n) => aws(['s3api', 'head-bucket', '--bucket', n], { quiet: true }) !== null,
  userPools: (n) => aws(['cognito-idp', 'describe-user-pool', '--user-pool-id', n], { quiet: true }) !== null,
  identityPools: (n) => aws(['cognito-identity', 'describe-identity-pool', '--identity-pool-id', n], { quiet: true }) !== null,
  logGroups: (n) => ((aws(['logs', 'describe-log-groups', '--log-group-name-prefix', n], { quiet: true }) || {}).logGroups || [])
    .some((g) => g.logGroupName === n),
};

function emptyBucket(b) {
  for (;;) {
    const v = aws(['s3api', 'list-object-versions', '--bucket', b, '--max-items', '1000']);
    const objs = [...(v.Versions || []), ...(v.DeleteMarkers || [])].map((o) => ({ Key: o.Key, VersionId: o.VersionId }));
    if (!objs.length) return;
    aws(['s3api', 'delete-objects', '--bucket', b, '--delete', JSON.stringify({ Objects: objs, Quiet: true })]);
  }
}

const remove = {
  tables: (n) => {
    aws(['dynamodb', 'update-table', '--table-name', n, '--no-deletion-protection-enabled'], { quiet: true });
    aws(['dynamodb', 'delete-table', '--table-name', n]);
  },
  buckets: (n) => { emptyBucket(n); aws(['s3api', 'delete-bucket', '--bucket', n]); },
  userPools: (n) => {
    aws(['cognito-idp', 'update-user-pool', '--user-pool-id', n, '--deletion-protection', 'INACTIVE'], { quiet: true });
    const d = aws(['cognito-idp', 'describe-user-pool', '--user-pool-id', n]).UserPool || {};
    if (d.Domain) aws(['cognito-idp', 'delete-user-pool-domain', '--user-pool-id', n, '--domain', d.Domain]);
    aws(['cognito-idp', 'delete-user-pool', '--user-pool-id', n]);
  },
  identityPools: (n) => aws(['cognito-identity', 'delete-identity-pool', '--identity-pool-id', n]),
  logGroups: (n) => aws(['logs', 'delete-log-group', '--log-group-name', n]),
};

const { stacks, apps } = rootStacks();
const found = { tables: new Set(), buckets: new Set(), userPools: new Set(), identityPools: new Set(), logGroups: new Set() };
for (const s of stacks) walk(s, found);
console.log(`region ${REGION}\n  stacks: ${stacks.join(', ') || '-'}\n  hosting apps: ${apps.join(', ') || '-'}`);
for (const [k, v] of Object.entries(found)) console.log(`  ${k}: ${[...v].join(', ') || '-'}`);
if (!YES) {
  console.log('\nplan only; re-run with --yes to delete');
  process.exit(0);
}

for (const s of stacks) {
  console.log('stack:', s);
  aws(['cloudformation', 'delete-stack', '--stack-name', s]);
}
for (const s of stacks) aws(['cloudformation', 'wait', 'stack-delete-complete', '--stack-name', s]);
for (const a of apps) { console.log('hosting app:', a); aws(['amplify', 'delete-app', '--app-id', a]); }
for (const [k, v] of Object.entries(found)) {
  for (const n of v) if (exists[k](n)) { console.log(`${k}:`, n); remove[k](n); }
}

const left = [];
for (const s of stacks) if (aws(['cloudformation', 'describe-stacks', '--stack-name', s], { quiet: true })) left.push(`stack ${s}`);
for (const [k, v] of Object.entries(found)) for (const n of v) if (exists[k](n)) left.push(`${k} ${n}`);
const again = rootStacks();
left.push(...again.stacks.map((s) => `stack ${s}`), ...again.apps.map((a) => `hosting app ${a}`));
console.log(`\nSWEEP (${REGION}): ${left.length} left`);
for (const x of left) console.log('  LEFT:', x);
process.exit(left.length ? 1 : 0);
