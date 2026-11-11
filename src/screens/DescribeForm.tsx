import { useState } from 'react';
import { PencilLine, Sparkles, Loader2 } from 'lucide-react';
import { client } from '../lib/client';
import {
  validateDescription,
  composeDescription,
  REQUEST_MESSAGE,
  type DescriptionInput,
} from '../lib/description';

// Required fields and their human labels for inline per-field "missing" feedback (R2.4).
const REQUIRED_FIELDS: { key: keyof DescriptionInput; label: string }[] = [
  { key: 'intent', label: 'Intent' },
  { key: 'behavior', label: 'Behavior' },
  { key: 'triggerConditions', label: 'Trigger conditions' },
];

/**
 * Description form (R2, R3). Accepts intent, behavior, trigger conditions, and optional
 * script/reference notes. Rejects empty/whitespace-only/incomplete input before creating
 * a record (R2.4). Only after passing does it create a Skill with status `generating`
 * (R2.3), then invoke the generateSkill route (R3.1) and hand the draft off.
 */
export function DescribeForm({ onDraft }: { onDraft: (skillId: string) => void }) {
  const [form, setForm] = useState<DescriptionInput>({
    intent: '',
    behavior: '',
    triggerConditions: '',
    scriptNotes: '',
    referenceNotes: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<(keyof DescriptionInput)[]>([]);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof DescriptionInput) => (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [k]: value }));
    // Clear a field's "missing" flag as soon as the author types non-whitespace into it.
    if (value.trim()) setMissing((m) => m.filter((x) => x !== k));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const check = validateDescription(form);
    if (!check.ok) {
      // Per-field feedback: flag exactly which required field(s) are empty (R2.4)...
      setMissing(REQUIRED_FIELDS.filter((r) => !(form[r.key] ?? '').trim()).map((r) => r.key));
      // ...while keeping REQUEST_MESSAGE as the aria-alert fallback.
      setError(check.message ?? REQUEST_MESSAGE); // R2.4: state unchanged, no record created
      return;
    }
    setMissing([]);

    setBusy(true);
    const description = composeDescription(form);
    let skillId: string | undefined;
    try {
      // R2.3: create the record only after validation passes.
      const created = await client.models.Skill.create({
        name: '(generating)',
        description,
        validationStatus: 'generating',
      });
      skillId = created.data?.id;
      if (!skillId) throw new Error('Failed to create skill record');

      // R3.1: request structured fields from the generation mutation (Converse + fallback).
      const gen = await client.mutations.generateSkill({ description });
      const fields = gen.data;
      if (!fields?.name) throw new Error('Generation returned no fields');

      await client.models.Skill.update({
        id: skillId,
        name: fields.name,
        description: fields.description ?? description,
        body: fields.body ?? '',
      });
      onDraft(skillId);
    } catch (err) {
      // R3.4: on generation failure mark the created record 'error' so it no longer
      // lingers as an orphaned 'generating' skill in the Library, then surface the error.
      const baseMessage = err instanceof Error ? err.message : 'Generation failed';
      let cleanupFailed = false;
      if (skillId) {
        try {
          await client.models.Skill.update({ id: skillId, validationStatus: 'error' });
        } catch {
          // The cleanup itself failed, so the record may still show as 'generating' in the
          // Library. Signal that to the user rather than swallowing it silently.
          cleanupFailed = true;
        }
      }
      setError(
        cleanupFailed
          ? `${baseMessage} The draft may still appear as “generating” in your Library; refresh or delete it.`
          : baseMessage,
      );
    } finally {
      setBusy(false);
    }
  }

  const isMissing = (k: keyof DescriptionInput) => missing.includes(k);

  return (
    <form onSubmit={submit} aria-label="describe" aria-busy={busy}>
      <h2>
        <PencilLine size={22} />
        Describe your skill
      </h2>
      {error && <p role="alert" className="error">{error}</p>}
      <label>
        Intent
        <textarea
          value={form.intent}
          onChange={set('intent')}
          aria-invalid={isMissing('intent')}
        />
        {isMissing('intent') && <span className="field-missing">Intent is required.</span>}
      </label>
      <label>
        Behavior
        <textarea
          value={form.behavior}
          onChange={set('behavior')}
          aria-invalid={isMissing('behavior')}
        />
        {isMissing('behavior') && <span className="field-missing">Behavior is required.</span>}
      </label>
      <label>
        Trigger conditions
        <textarea
          value={form.triggerConditions}
          onChange={set('triggerConditions')}
          aria-invalid={isMissing('triggerConditions')}
        />
        {isMissing('triggerConditions') && (
          <span className="field-missing">Trigger conditions are required.</span>
        )}
      </label>
      <label>
        Script notes (optional)
        <textarea value={form.scriptNotes} onChange={set('scriptNotes')} />
      </label>
      <label>
        Reference notes (optional)
        <textarea value={form.referenceNotes} onChange={set('referenceNotes')} />
      </label>
      <button type="submit" disabled={busy}>
        {busy ? (
          <>
            <Loader2 size={16} className="spin" /> Generating…
          </>
        ) : (
          <>
            <Sparkles size={16} /> Generate skill
          </>
        )}
      </button>
    </form>
  );
}
