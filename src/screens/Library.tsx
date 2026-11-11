import { useEffect, useState } from 'react';
import { LibraryBig } from 'lucide-react';
import { client, type SkillRecord } from '../lib/client';
import {
  searchSkills,
  filterByStatus,
  type ValidationStatus,
} from '../../amplify/functions/process/lib/library';

const STATUSES: (ValidationStatus | 'all')[] = [
  'all',
  'generating',
  'valid',
  'invalid',
  'error',
];

/**
 * Per-user library (R12). Lists the requesting user's skills (owner-scoped by the model's
 * owner auth), with a search box over name/description (R12.3) and a status filter (R12.4),
 * both backed by the property-tested predicates.
 */
export function Library({ onOpen }: { onOpen: (skillId: string) => void }) {
  const [records, setRecords] = useState<SkillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [term, setTerm] = useState('');
  const [status, setStatus] = useState<ValidationStatus | 'all'>('all');

  useEffect(() => {
    // Owner auth scopes this to the requesting user's records (R12.2).
    const sub = client.models.Skill.observeQuery().subscribe({
      next: ({ items }) => {
        setRecords(items);
        setLoading(false); // first emission arrived — leave the loading state
      },
    });
    return () => sub.unsubscribe();
  }, []);

  const summaries = records.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    validationStatus: r.validationStatus ?? 'generating',
  }));
  const searched = searchSkills(summaries, term);
  const filtered = status === 'all' ? searched : filterByStatus(searched, status);

  // Distinct states: loading (pre-first-emission), truly empty (no skills at all),
  // and filter-empty (skills exist but none match the search/status).
  const hasAnySkills = summaries.length > 0;

  return (
    <section aria-label="library">
      <h2>
        <LibraryBig size={22} />
        Your skills
      </h2>
      <div className="filters">
        <input
          placeholder="Search name or description"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="search"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as ValidationStatus | 'all')}
          aria-label="status-filter"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
      {loading ? (
        <p className="library-state" aria-live="polite">
          Loading your skills…
        </p>
      ) : !hasAnySkills ? (
        <p className="library-state">No skills yet — start from Describe.</p>
      ) : (
        <ul>
          {filtered.map((r) => (
            <li key={r.id}>
              <button className="library-item" onClick={() => onOpen(r.id)}>
                <span className="library-item-name">{r.name}</span>
                <span className={`status-badge status-${r.validationStatus}`}>
                  {r.validationStatus}
                </span>
              </button>
            </li>
          ))}
          {filtered.length === 0 && <li className="library-state">No skills match.</li>}
        </ul>
      )}
    </section>
  );
}
