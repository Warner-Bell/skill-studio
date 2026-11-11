// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

type Observer = { next: (v: { items: unknown[] }) => void; error?: (e: unknown) => void };

const h = vi.hoisted(() => {
  const state: { observer: Observer | null } = { observer: null };
  const observeQuery = vi.fn(() => ({
    subscribe: (obs: Observer) => {
      state.observer = obs;
      return { unsubscribe: () => {} };
    },
  }));
  return { state, observeQuery };
});

vi.mock('../lib/client', () => ({
  client: { models: { Skill: { observeQuery: h.observeQuery, update: vi.fn(), get: vi.fn() } } },
}));

import { DraftView } from './DraftView';

const record = (status: string) => ({
  id: 's1',
  name: 'ticket-summarizer',
  description: 'summarize tickets',
  body: '# body',
  canonicalMd: '---\nname: ticket-summarizer\n---\n\n# body\n',
  validationStatus: status,
  validationIssues: [],
  adapterIssues: [],
});

describe('DraftView (live status)', () => {
  // R14.2 / 9.7: a simulated subscription event updates displayed status without reload.
  it('updates the displayed status from a subscription event without reloading', async () => {
    render(<DraftView skillId="s1" />);

    h.state.observer?.next({ items: [record('generating')] });
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('generating'),
    );

    // A later event flips the status live — no remount, no reload.
    h.state.observer?.next({ items: [record('valid')] });
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('valid'));
  });
});
