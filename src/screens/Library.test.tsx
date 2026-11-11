// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

/**
 * FEAT-005: Library must distinguish a loading state (before the first observeQuery
 * emission), an empty state (no skills at all), and a results state with status pills.
 */

type Observer = { next: (v: { items: unknown[] }) => void };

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
  client: { models: { Skill: { observeQuery: h.observeQuery } } },
}));

import { Library } from './Library';

describe('Library states (FEAT-005)', () => {
  it('shows a loading state before the first emission, then empty, then results', async () => {
    render(<Library onOpen={() => {}} />);

    // Loading: no emission yet.
    expect(screen.getByText(/loading your skills/i)).toBeInTheDocument();

    // Empty: first emission has no records.
    h.state.observer?.next({ items: [] });
    await waitFor(() =>
      expect(screen.getByText(/no skills yet/i)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/loading your skills/i)).not.toBeInTheDocument();

    // Results: a later emission carries a skill, rendered with a status pill.
    h.state.observer?.next({
      items: [
        {
          id: 's1',
          name: 'ticket-summarizer',
          description: 'summarize tickets',
          validationStatus: 'valid',
        },
      ],
    });
    await waitFor(() =>
      expect(screen.getByText('ticket-summarizer')).toBeInTheDocument(),
    );
    // The item's status pill lives inside the list item button (not the filter <option>).
    const item = screen.getByRole('button', { name: /ticket-summarizer/i });
    expect(within(item).getByText('valid')).toBeInTheDocument();
    expect(screen.queryByText(/no skills yet/i)).not.toBeInTheDocument();
  });
});
