import { useEffect, useMemo, useState } from 'react';
import { FileText, PackageCheck, RefreshCw, CircleCheck, CircleX, Loader2, Copy, Check } from 'lucide-react';
import { client, type SkillRecord } from '../lib/client';
import { previewValidate } from '../lib/preview';

const PLATFORMS = ['kiro', 'claude', 'amazon-quick', 'openai-codex'] as const;
type Platform = (typeof PLATFORMS)[number];

/**
 * Editable draft view (R3.3, R4.4, R10, R14). Renders editable name/description/body
 * plus optional advanced frontmatter inputs (R4.5), the canonical preview produced by
 * the process Lambda (client never runs a second assembler — R4.3/R4.4), the live
 * validation status and issue list, the platform picker (R11), and edit/regenerate/
 * re-validate actions. Status updates arrive live via observeQuery (R14.2).
 */
export function DraftView({ skillId }: { skillId: string }) {
  const [skill, setSkill] = useState<SkillRecord | null>(null);
  const [displayError, setDisplayError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [platformsInit, setPlatformsInit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // R14.2 / 5.5: live status without page reload.
  useEffect(() => {
    const sub = client.models.Skill.observeQuery({
      filter: { id: { eq: skillId } },
    }).subscribe({
      next: ({ items }) => {
        const found = items[0] ?? null;
        setSkill(found);
        setDisplayError(found ? null : 'Draft could not be displayed. Retry.'); // R3.5
        // Initialize the platform picker from the persisted record ONCE, so a returning
        // user sees their prior selection instead of an empty picker on remount. Later
        // live emissions must not clobber in-progress local checkbox edits.
        if (found && !platformsInit) {
          const saved = (found.targetPlatforms ?? []).filter(
            (p): p is Platform => (PLATFORMS as readonly string[]).includes(p as string),
          );
          setPlatforms(saved);
          setPlatformsInit(true);
        }
      },
      error: () => setDisplayError('Draft could not be displayed. Retry.'), // R3.5
    });
    return () => sub.unsubscribe();
  }, [skillId, platformsInit]);

  // FEAT-004: live client-side spec + quality pre-check computed over the CURRENT unsaved
  // fields, reusing the same pure backend logic (single source of truth). Recomputes only
  // when a field changes. Must be declared before any early return to keep hook order stable.
  const preview = useMemo(
    () =>
      previewValidate({
        name: skill?.name ?? '',
        description: skill?.description ?? '',
        body: skill?.body ?? '',
      }),
    [skill?.name, skill?.description, skill?.body],
  );

  if (displayError) {
    return (
      <section aria-label="draft">
        <p role="alert" className="error">{displayError}</p>
      </section>
    );
  }
  if (!skill) return <section aria-label="draft">Loading draft…</section>;

  // Prefer the server-produced canonical markdown when present, else the live preview's.
  const canonicalForCopy = skill.canonicalMd ?? preview.canonicalMd;

  const copyCanonical = async () => {
    if (!navigator.clipboard?.writeText) return; // guard: clipboard API unavailable
    try {
      await navigator.clipboard.writeText(canonicalForCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard write can reject (permissions/insecure context); fail silently.
    }
  };

  const field = (k: 'name' | 'description' | 'body') => async (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const next = { ...skill, [k]: e.target.value } as SkillRecord;
    setSkill(next);
  };

  const persist = async () => {
    await client.models.Skill.update({
      id: skill.id,
      name: skill.name,
      description: skill.description,
      body: skill.body,
      targetPlatforms: platforms,
    });
  };

  const toggle = (p: Platform) =>
    setPlatforms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  const revalidate = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await persist(); // R10.2: persist edits before re-validating
      await client.mutations.validateAndPackage({ skillId: skill.id }); // R10.4
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Validate & package failed. Retry.',
      );
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const gen = await client.mutations.generateSkill({ description: skill.description });
      if (gen.data?.name) {
        await client.models.Skill.update({
          id: skill.id,
          name: gen.data.name,
          description: gen.data.description ?? skill.description,
          body: gen.data.body ?? '',
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Regeneration failed. Retry.');
    } finally {
      setBusy(false);
    }
  };

  const issues = skill.validationIssues ?? [];
  const adapterIssues = skill.adapterIssues ?? [];

  return (
    <section aria-label="draft">
      <h2>
        <FileText size={22} />
        Draft
      </h2>

      <label>
        name
        <input value={skill.name} onChange={field('name')} />
      </label>
      <label>
        description
        <textarea value={skill.description} onChange={field('description')} />
      </label>
      <label>
        body
        <textarea value={skill.body ?? ''} onChange={field('body')} rows={12} />
      </label>

      <fieldset>
        <legend>Target platforms</legend>
        {PLATFORMS.map((p) => (
          <label key={p}>
            <input type="checkbox" checked={platforms.includes(p)} onChange={() => toggle(p)} />
            {p}
          </label>
        ))}
      </fieldset>

      <div className="actions">
        <button onClick={revalidate} disabled={busy}>
          {busy ? (
            <>
              <Loader2 size={16} className="spin" /> Working…
            </>
          ) : (
            <>
              <PackageCheck size={16} /> Validate &amp; package
            </>
          )}
        </button>
        <button onClick={regenerate} disabled={busy}>
          <RefreshCw size={16} /> Regenerate
        </button>
      </div>

      {actionError && (
        <p role="alert" className="error action-error">
          {actionError}
          <button
            type="button"
            className="dismiss-btn"
            aria-label="Dismiss error"
            onClick={() => setActionError(null)}
          >
            Dismiss
          </button>
        </p>
      )}

      {/* FEAT-004: live pre-check over the current unsaved fields. Runs entirely in the
          browser (no server call) so authors see spec + quality problems as they type.
          This is distinct from and does not replace the server-driven results below. */}
      <div className="live-check" aria-label="live-check">
        <h3>
          {preview.status === 'valid' ? <CircleCheck size={14} /> : <CircleX size={14} />}
          Live check
        </h3>
        <p className="live-check-note">
          Pre-check on your unsaved edits. Run Validate &amp; package for the authoritative
          server result.
        </p>
        {preview.issues.length > 0 ? (
          <ul aria-label="live-check-issues">
            {preview.issues.map((i, idx) => (
              <li key={idx} className={i.severity === 'error' ? 'error' : 'warning'}>
                [{i.severity}] {i.message}
                {i.hint && <span className="hint">{i.hint}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="live-check-clear">No spec or quality issues detected.</p>
        )}
      </div>

      {/* Results render directly below the action that produces them (not at page top). */}
      <div className="results" data-testid="results">
        <p className="status-line">
          Status:{' '}
          <strong data-testid="status" className={`status-badge status-${skill.validationStatus}`}>
            {skill.validationStatus === 'valid' && <CircleCheck size={14} />}
            {(skill.validationStatus === 'invalid' || skill.validationStatus === 'error') && (
              <CircleX size={14} />
            )}
            {skill.validationStatus === 'generating' && <Loader2 size={14} className="spin" />}
            {skill.validationStatus}
          </strong>
        </p>

        {/* R10.1: show error AND warning issues, each with its message. */}
        {issues.length > 0 && (
          <ul aria-label="validation-issues">
            {issues.map((i, idx) => (
              <li key={idx} className={i?.severity === 'error' ? 'error' : 'warning'}>
                [{i?.severity}] {i?.message}
                {i?.hint && <span className="hint">{i.hint}</span>}
              </li>
            ))}
          </ul>
        )}
        {adapterIssues.length > 0 && (
          <ul aria-label="adapter-issues">
            {adapterIssues.map((i, idx) => (
              <li key={idx}>
                [{i?.platform}] [{i?.severity}] {i?.message}
              </li>
            ))}
          </ul>
        )}

        {/* R4.4: canonical preview is the Lambda-produced string; client does not assemble. */}
        <div className="canonical-head">
          <h3>Canonical SKILL.md</h3>
          <button type="button" className="copy-btn" onClick={copyCanonical}>
            {copied ? (
              <>
                <Check size={14} /> Copied
              </>
            ) : (
              <>
                <Copy size={14} /> Copy SKILL.md
              </>
            )}
          </button>
        </div>
        <div className={busy ? 'canonical-wrap validating' : 'canonical-wrap'}>
          {busy && (
            <span className="canonical-loading" aria-live="polite">
              <Loader2 size={14} className="spin" /> Validating…
            </span>
          )}
          <pre data-testid="canonical">{skill.canonicalMd ?? '(runs on validate)'}</pre>
        </div>
      </div>
    </section>
  );
}
