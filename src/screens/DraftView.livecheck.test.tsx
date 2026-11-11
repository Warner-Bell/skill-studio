// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

/**
 * FEAT-004 live pre-check test. Isolated from DraftView.test.tsx. Mocks ../lib/client
 * exactly like the existing DraftView.test.tsx (observeQuery/update/get) plus the
 * mutations surface so we can assert the live check runs WITHOUT any server call.
 */

type Observer = { next: (v: { items: unknown[] }) => void; error?: (e: unknown) => void };

const h = vi.hoisted(() => {
  const state: { observer: Observer | null } = { observer: null };
  const observeQuery = vi.fn(() => ({
    subscribe: (obs: Observer) => {
      state.observer = obs;
      return { unsubscribe: () => {} };
    },
  }));
  const validateAndPackage = vi.fn();
  return { state, observeQuery, validateAndPackage };
});

vi.mock('../lib/client', () => ({
  client: {
    models: { Skill: { observeQuery: h.observeQuery, update: vi.fn(), get: vi.fn() } },
    mutations: { validateAndPackage: h.validateAndPackage, generateSkill: vi.fn() },
  },
}));

import { DraftView } from './DraftView';

const record = {
  id: 's1',
  name: 'ticket-summarizer',
  description: 'Use this when the user asks to summarize a support ticket.',
  body: '# Ticket Summarizer\n\nSummarize the ticket.',
  canonicalMd: '---\nname: ticket-summarizer\n---\n\n# body\n',
  validationStatus: 'valid',
  validationIssues: [],
  adapterIssues: [],
};

describe('DraftView live pre-check (FEAT-004)', () => {
  it('shows a name issue in the live-check region when the name becomes invalid, without a server call', async () => {
    render(<DraftView skillId="s1" />);
    h.state.observer?.next({ items: [record] });

    // Region exists once the draft is loaded.
    const live = await screen.findByLabelText('live-check');
    // Initially the valid record has no error-severity issue in the live check.
    expect(within(live).queryByText(/may contain only lowercase letters/)).not.toBeInTheDocument();

    // Type an invalid name (space + uppercase) into the name input.
    const nameInput = screen.getByLabelText('name');
    fireEvent.change(nameInput, { target: { value: 'Bad Name' } });

    // Live-check now surfaces the spec name error (the issue message, not the hint).
    await waitFor(() =>
      expect(
        within(screen.getByLabelText('live-check')).getByText(/may contain only lowercase letters/),
      ).toBeInTheDocument(),
    );

    // Crucially, the pre-check never hits the server.
    expect(h.validateAndPackage).not.toHaveBeenCalled();
  });
});
