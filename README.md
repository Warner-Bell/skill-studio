# Skill Studio

**Describe a skill in plain language, get back a spec-valid, packaged `SKILL.md` for the
agent platform you use.** Skill Studio is a reference implementation of a generation
pipeline where the model supplies *content* and deterministic code owns *format,
validation, and packaging*. It is a React 19 + Vite single-page app on an AWS Amplify Gen 2
(code-first) backend, with Amazon Bedrock for generation.

The flow is **Describe → Draft → Library → Download**: describe what the skill should do
(and optionally the helper scripts and references it ships with), review and edit the
generated draft with a live spec pre-check, pick target platforms, and download a zip with
the canonical `SKILL.md` plus one bundle per platform.

> **Status: working prototype.** Built as a one-week exercise and deployed end to end on
> Amplify Hosting. It is not production-hardened; see [Production notes](#production-notes).

---

## The problem

Agent Skills are portable instructions: a `SKILL.md` with YAML frontmatter (`name`,
`description`) and a markdown body, optionally with `scripts/` and `references/`. Several
agent platforms consume the same format, but each has its own quirks (install path,
reserved words, character restrictions). Writing a skill that is valid everywhere means
knowing the spec cold and remembering every platform rule. Most hand-written skills fail
validation on the first try, and an LLM asked to "write a SKILL.md" will happily emit
frontmatter the spec rejects.

## The core idea

**Separate what the model is good at from what code is good at.**

- The model is asked for exactly three strings: `name`, `description`, `body`. The system
  prompt forbids frontmatter, code fences, and anything outside a JSON object.
- Code normalizes those fields into spec shape, assembles the canonical `SKILL.md`,
  validates it against the Agent Skills spec, gates packaging on error-severity issues
  only, and runs a per-platform adapter that rewrites what each platform needs.
- Validation is a pure, infrastructure-free module, so the **same code runs in the browser
  as a live pre-check and in the Lambda as the authoritative check.** What the author sees
  while typing is what the server will decide.
- Quality heuristics (missing trigger keywords, terse description, placeholder markers)
  surface as warnings with actionable hints but never block packaging. Spec correctness and
  skill quality are different questions, and the pipeline keeps them separate.

## Architecture

![Skill Studio architecture](docs/architecture.png)

*Green edges are the request path the author drives (sign-in and GraphQL calls). Blue edges
are the backend data path (Lambda to DynamoDB, Bedrock, S3). Dashed edges are the model
fallback and the time-limited presigned download. The diagram is rendered from
[`docs/render_architecture.py`](docs/render_architecture.py) and every node maps to a
construct in `amplify/`.*

**Frontend.** React 19 + TypeScript + Vite SPA served by Amplify Hosting. The Amplify
Authenticator gates access; `src/App.tsx` routes four screens and threads the active skill
id through the flow. An error boundary wraps the content region so a render failure in one
screen degrades gracefully. The Draft screen imports the backend's pure validation modules
directly and re-runs them on every keystroke.

**Backend (Amplify Gen 2, code-first).** `amplify/backend.ts` composes six resources:

| Resource | Definition | What it does |
|----------|------------|--------------|
| Auth | `amplify/auth/resource.ts` | Cognito user pool, email sign-in. Identity only; isolation comes from owner auth on the data model. |
| Data | `amplify/data/resource.ts` | AppSync GraphQL API derived from a TypeScript schema (no `schema.graphql`). One `Skill` model with `allow.owner()` as the sole per-record access control, plus three custom operations backed by Lambdas. |
| Storage | `amplify/storage/resource.ts` | S3 bucket `skill-bundles` with per-identity prefixes (`skills/{entity_id}/*`). The process and bundle-URL functions get resource-level grants. |
| `generateSkill` | `amplify/functions/generate/` | Bedrock Converse with Amazon Nova Pro as primary; on any failure, falls back to a Claude Sonnet cross-region inference profile. Parses the response, normalizes the fields into spec shape, and returns them. IAM is scoped to exactly those model ARNs. |
| `validateAndPackage` | `amplify/functions/process/` | I/O shell over the pure pipeline: fetch the record, assemble, validate, gate, adapt, package; if valid, zip and upload to S3; persist status, issues, and `s3Key`. |
| `getBundleUrl` | `amplify/functions/bundleUrl/` | Verifies the caller owns the skill, then returns a 15-minute presigned GET URL. Presigning server-side avoids the Cognito identity-id vs owner-sub prefix mismatch that blocks client-side `getUrl`. |

**Pure-logic core.** `amplify/functions/process/lib/` holds the pipeline with no AWS
imports: generation parsing, normalization, assembly, spec validation, quality heuristics,
the packaging gate, four platform adapters (Kiro, Claude, Amazon Quick, OpenAI Codex), and
package assembly. Each stage is property-tested with `fast-check`. See
[`amplify/functions/process/lib/README.md`](amplify/functions/process/lib/README.md) for the
module map.

### Request flow

1. **Describe.** The author submits a description. The SPA creates a `Skill` record with
   status `generating`, then calls `generateSkill`; the Lambda invokes Bedrock, normalizes
   the three fields into spec shape, and returns `{ name, description, body }`, which the
   client writes back to the record as the first draft. A generation failure marks the
   record `error` rather than leaving an orphan.
2. **Draft.** The author edits fields and selects platforms. The live pre-check runs
   `assemble → specValidate → qualityChecks → mapDiagnostics` in the browser. Saving calls
   `validateAndPackage`; the Lambda runs the same pipeline authoritatively, zips the
   canonical `SKILL.md` plus per-platform bundles, uploads to S3, and writes status and issues
   back to the record.
3. **Library.** Owner-scoped list with search and status filter, driven by AppSync
   `observeQuery` so updates from the process Lambda appear without a refresh.
4. **Download.** `getBundleUrl` owner-checks and presigns; the browser fetches the zip.

### Design decisions worth reusing

- **Model returns content, code owns format.** No frontmatter from the model means no
  frontmatter to repair. The normalizer and assembler are deterministic and testable.
- **One validator, two call sites.** Keeping validation free of infrastructure imports
  makes the browser pre-check and the Lambda check the same function, not two
  approximations of each other.
- **Gate on severity, not on count.** Any number of warnings packages; one error blocks.
  Adapter findings (a Claude reserved word in the name, for example) are a distinct type
  that is surfaced but never changes validation status or the gate. Conflating the two
  types was a real bug this design fixed.
- **Adapters are additive.** A new platform is a new file registered in `adapters/registry.ts`;
  no existing adapter changes.
- **Owner auth everywhere.** Data isolation is `allow.owner()` on the model; storage
  isolation is the identity prefix; the presign Lambda re-checks ownership before signing.

## Stack

React 19, TypeScript 5.8, Vite 6, Amplify UI React · AWS Amplify Gen 2 (Cognito, AppSync,
DynamoDB, S3, Lambda) · Amazon Bedrock (Nova Pro, Claude Sonnet inference profile) · Vitest +
fast-check, Testing Library, Playwright · ESLint.

## Setup and run

### Prerequisites

- **Node.js** 22 or newer and **npm** 10 or newer (the repo uses `package-lock.json`).
  Node.js 20 reached end of life on 2026-04-30; the backend Lambdas run on `nodejs22.x`.
- An **AWS account** with Amazon Bedrock model access in `us-east-1` for both generation
  models: Amazon Nova Pro (`amazon.nova-pro-v1:0`, primary) and Claude Sonnet 4.6
  (`us.anthropic.claude-sonnet-4-6`, fallback). The fallback id is a cross-region inference
  profile, so enabling only the base `anthropic.claude-sonnet-4-6` model is not enough; the
  account needs access through the inference profile. Required only for a live backend; the
  unit tests and production build run offline.

### Install

```bash
npm install
```

### Local backend (sandbox)

```bash
npx ampx sandbox
```

This deploys a personal backend stack to your AWS account and writes `amplify_outputs.json`
to the repo root. The file is gitignored; both `npm run build` and `npm test` import it.

`node scripts/deploy.mjs` runs the whole sequence (install, a one-shot sandbox deploy under the
identifier `skill-studio`, tests, build). `node scripts/destroy.mjs --yes` removes everything:
the sandbox stack, any Amplify Hosting app named `skill-studio` with its branch stacks, and the
tables, buckets, user pools and log groups those stacks leave behind; it ends with a leftover
sweep and exits non-zero if anything remains. Without `--yes` it only lists what exists. Neither
script has yet been run end to end against a live deployment, so treat the first run as its test.

If you only want to build or run tests without a live backend, a structurally valid stub
with `version`, `auth`, and `data` keys at the repo root is enough for `Amplify.configure`
and the TypeScript JSON import to succeed.

### Run

```bash
npm run dev        # Vite dev server with HMR
npm run build      # tsc -b, then vite build into dist/
npm test           # Vitest unit + component suite (offline)
npm run lint       # ESLint
npm run test:e2e   # Playwright end-to-end tests in e2e/ (needs a live backend)
```

The e2e tests sign in as a real Cognito user, so set `E2E_EMAIL` and `E2E_PASSWORD` for a
confirmed user in your sandbox user pool before running them.
`tests/integration/provision-test-users.sh` creates the Cognito test users in the sandbox
pool and sets permanent passwords for them.

### Hosted deploy

`amplify.yml` is a complete Amplify Hosting build spec: connect the repository to an
Amplify app and the backend deploys with `ampx pipeline-deploy` per branch, then the SPA
builds from `dist/`. The hosted build regenerates `amplify_outputs.json` from the branch
backend, so nothing environment-specific is committed. Branch deployments retain their tables,
buckets and user pools when the stack is deleted; `node scripts/destroy.mjs --yes` removes those too.

### Testing notes

- Unit and component tests run fully offline given an `amplify_outputs.json` at the root.
  Component tests opt into jsdom with a top-of-file `// @vitest-environment jsdom` pragma.
- Integration tests under `tests/integration/` self-skip unless `RUN_INTEGRATION=1` is set
  and a live backend is reachable. `tests/integration/provision-test-users.sh` creates the
  two Cognito test users they expect.

## Verified

Verified 2026-11-08 in `us-east-1` on Node.js 22 through an isolated `ampx sandbox` deploy.
Ran live against the sandbox: sign-in, `generateSkill` (real Bedrock output),
`validateAndPackage`, `getBundleUrl`, and the zip download, plus the full Playwright e2e
suite (`describe -> generate -> draft` and the navigation smoke). The offline unit and
component suite, ESLint, `tsc -b`, and the production build all pass from a fresh clone.
Not exercised: the GitHub-connected Amplify Hosting pipeline deploy path.

## Production notes

This is a prototype. Taking it to production would at minimum require:

- **Region and model configuration.** The Bedrock region and model ids are constants in
  `amplify/functions/generate/handler.ts`. Externalize them and confirm model access and
  quotas in your target region.
- **Cost and abuse controls.** There is no per-user rate limit or token budget on
  generation. Add throttling at AppSync or the Lambda, and alarms on Bedrock spend.
- **Observability.** Structured logging, metrics, and tracing on the three Lambdas.
- **Lifecycle.** S3 lifecycle rules for stale bundles; the presigned URL is 15 minutes but
  objects persist indefinitely.
- **Security review.** `skill-lint` is listed as a dependency for a planned optional
  security scan of generated skills (prompt-injection and exfiltration patterns); it is not
  wired into the pipeline today.

## Repository layout

```
amplify/
  backend.ts                  resource composition, Bedrock IAM policy, resource tags
  auth/  data/  storage/      Cognito, AppSync schema, S3
  functions/generate/         Bedrock Converse handler (primary + fallback)
  functions/process/          validateAndPackage handler + lib/ (pure pipeline, tests)
  functions/bundleUrl/        owner-checked presigned download
src/
  App.tsx  main.tsx           authenticated shell, four screens
  screens/                    DescribeForm, DraftView, Library, Download
  lib/                        Amplify data client, description helpers, live pre-check
  components/                 ErrorBoundary
docs/                         architecture diagram + render script
e2e/                          Playwright flow test
scripts/deploy.mjs            full sandbox deploy (install, deploy, test, build)
scripts/destroy.mjs           full teardown (sandbox, hosting app, retained resources) and sweep
tests/                        smoke tests + integration tests (live backend)
amplify.yml                   Amplify Hosting build spec
```

A note on code comments: identifiers such as `R6.3`, `FEAT-004`, and `Wave 2` trace
requirements and build phases back to the requirements spec and plan that drove the
build. The spec is not included in this repository; the comments stand on their own.

## License

Apache-2.0. See [LICENSE](LICENSE).
