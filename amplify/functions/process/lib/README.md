# Pure-logic core

Framework-independent modules that implement the skill pipeline. No Amplify or AWS SDK
imports live here, so every stage is unit-testable without a deploy, and the same modules
are imported by the browser (`src/lib/preview.ts`) for the live client-side pre-check.
Property tests use `fast-check` (minimum 100 iterations each) alongside example tests.

| Module | Responsibility |
|--------|----------------|
| `generation.ts` | Parse the model response into `{ name, description, body }`, stripping the code fences the fallback model emits. |
| `normalize.ts` | Coerce model-generated fields into spec shape (name charset and length, description length, body shape) so the first draft is usually spec-valid. |
| `assembler.ts` | `assemble(fields)` builds the canonical `SKILL.md` (frontmatter + body); `parse` reverses it. Directory name is derived from `name`. |
| `specValidator.ts` | Agent Skills spec field validator: name, description, and body rules, plus referenced-file presence. Emits error and warning diagnostics with actionable hints. |
| `quality.ts` | Non-gating quality heuristics: missing trigger keywords, terse description, empty or heading-less body, placeholder markers. Warnings only; never changes status. |
| `validate.ts` | `mapDiagnostics` maps diagnostics to a validation status and issue list. |
| `gate.ts` | Packaging gate: proceed only when there are zero error-severity issues. Adapter issues never reach the gate. |
| `adapters/` | `PlatformAdapter` registry: Kiro, Claude, Amazon Quick, OpenAI Codex. Each emits the canonical skill at its platform's path; Claude also strips angle brackets from the description and flags reserved words as adapter issues. New platforms are additive. |
| `packaging.ts` | Assemble the canonical `SKILL.md` plus exactly one bundle per selected platform. |
| `pipeline.ts` | `runPipeline`: assemble, validate, gate, adapt, package. Any thrown error becomes status `error` instead of an unhandled exception. |
| `library.ts` | Search and status-filter predicates for the Library screen. |
| `types.ts` | Shared types: `CanonicalSkill`, `TargetPlatform`, `PlatformAdapter`, `AdapterIssue`, `FileMeta`. |

Tests live in `__tests__/`. The Lambda handler in `../handler.ts` is an I/O shell over
`runPipeline`: fetch the record, run the pipeline, zip and upload if valid, persist status.
