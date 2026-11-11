import { useState } from 'react';
import { Download as DownloadIcon, Link2, Loader2 } from 'lucide-react';
import { client, type SkillRecord } from '../lib/client';

/** Status-specific explanation for why a skill cannot be downloaded yet (R13). */
function notDownloadableReason(skill: SkillRecord): string {
  switch (skill.validationStatus) {
    case 'generating':
      return 'This skill is still generating. It will be downloadable once it validates.';
    case 'invalid':
      return 'This skill is invalid. Fix the validation issues in Draft, then re-validate.';
    case 'error':
      return 'This skill hit an error. Re-generate or re-validate it in Draft to try again.';
    default:
      return 'Only a valid, packaged skill can be downloaded. Run Validate & package in Draft.';
  }
}

/**
 * Download view (R13). For a `valid` skill owned by the user, retrieves the stored package
 * via the getBundleUrl query (R13.4), which owner-checks and presigns the bundle server-side.
 */
export function Download({ skill }: { skill: SkillRecord }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canDownload = skill.validationStatus === 'valid' && !!skill.s3Key;

  async function fetchUrl() {
    setError(null);
    setLoading(true);
    try {
      const res = await client.queries.getBundleUrl({ skillId: skill.id });
      if (res.errors || !res.data) throw new Error('no url');
      setUrl(res.data);
    } catch {
      setError('Could not produce a download link.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-label="download">
      <h2>
        <DownloadIcon size={22} />
        Download
      </h2>
      {!canDownload && <p>{notDownloadableReason(skill)}</p>}
      {canDownload && !url && (
        <button onClick={fetchUrl} disabled={loading} aria-busy={loading}>
          {loading ? (
            <>
              <Loader2 size={16} className="spin" /> Preparing link…
            </>
          ) : (
            <>
              <Link2 size={16} /> Get download link
            </>
          )}
        </button>
      )}
      {url && (
        <a href={url} download>
          <DownloadIcon size={16} /> Download {skill.name}.zip
        </a>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}

/** Small wrapper that loads the record by id for the standalone Download screen. */
export function DownloadById({ skillId }: { skillId: string }) {
  const [skill, setSkill] = useState<SkillRecord | null>(null);
  if (!skill) {
    void client.models.Skill.get({ id: skillId }).then((r) => setSkill(r.data ?? null));
    return <section aria-label="download">Loading…</section>;
  }
  return <Download skill={skill} />;
}
