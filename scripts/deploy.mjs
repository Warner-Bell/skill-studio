#!/usr/bin/env node
// Deploy Skill Studio's Amplify Gen 2 backend as a sandbox (auth, data, storage, the process
// function) and write amplify_outputs.json, then build the SPA.
// Paired with scripts/destroy.mjs, which removes everything this creates.
//
// The hosted path (an Amplify Hosting app connected to your Git repository, building from
// amplify.yml) is set up in the Amplify console; destroy.mjs removes that app too.
//
// Usage: node scripts/deploy.mjs            (region: AWS_REGION, default us-east-1)
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SANDBOX_ID = 'skill-studio';
const env = { ...process.env, AWS_REGION: process.env.AWS_REGION || 'us-east-1' };

function run(cmd, args) {
  console.log('+', cmd, args.join(' '));
  execFileSync(cmd, args, { cwd: ROOT, env, stdio: 'inherit' });
}

run('npm', ['ci', '--no-audit', '--no-fund']);
run('npx', ['ampx', 'sandbox', '--once', '--identifier', SANDBOX_ID]);
run('npm', ['test']);
run('npm', ['run', 'build']);
console.log(`\nBackend deployed (sandbox "${SANDBOX_ID}", ${env.AWS_REGION}); amplify_outputs.json written.`);
console.log('Run locally with: npm run dev. Remove everything with: node scripts/destroy.mjs --yes');
