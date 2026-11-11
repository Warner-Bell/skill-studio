// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

/**
 * FEAT-005: DraftView must surface async action failures via role="alert" instead of
 * swallowing them. Mocks ../lib/client like DraftView.test.tsx plus the mutations surface.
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
  const update = vi.fn();
  const validateAndPackage = vi.fn();
  return { state, observeQuery, update, validateAndPackage };
});

vi.mock('../lib/client', () => ({
  client: {
    models: { Skill: { observeQuery: h.observeQuery, update: h.update, get: vi.fn() } },
    mutations: { validateAndPackage: h.validateAndPackage, generateSkill: vi.fn() },
  },
}));

import { DraftView } from './DraftView';

const record = {
  id: 's1',
  name: 'ticket-summarizer',
  description: 'summarize tickets',
  body: '# body',
  canonicalMd: '---\nname: ticket-summarizer\n---\n\n# body\n',
  validationStatus: 'valid',
  validationIssues: [],
  adapterIssues: [],
  targetPlatforms: [],
};

describe('DraftView error handling (FEAT-005)', () => {
  it('shows an error alert when validateAndPackage rejects', async () => {
    h.update.mockResolvedValue({});
    h.validateAndPackage.mockRejectedValue(new Error('packaging failed'));

    render(<DraftView skillId="s1" />);
    h.state.observer?.next({ items: [record] });

    const button = await screen.findByRole('button', { name: /validate/i });
    fireEvent.click(button);

    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(alert).toHaveTextContent(/packaging failed/i));
  });
});
