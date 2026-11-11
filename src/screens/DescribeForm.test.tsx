// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const { create, update, generateSkill } = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  generateSkill: vi.fn(),
}));

vi.mock('../lib/client', () => ({
  client: {
    models: { Skill: { create, update } },
    mutations: { generateSkill },
  },
}));

import { DescribeForm } from './DescribeForm';
import { REQUEST_MESSAGE } from '../lib/description';

describe('DescribeForm (generation-to-draft flow)', () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
    generateSkill.mockReset();
  });

  // R2.4 / Property 10 at the UI: invalid submit creates no record and shows the message.
  it('rejects an empty submission with the request message and creates no record', async () => {
    render(<DescribeForm onDraft={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /generate/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(REQUEST_MESSAGE);
    expect(create).not.toHaveBeenCalled();
  });

  // R2.3, R3.1, R3.3: valid submit creates (generating), generates, and hands off the draft.
  it('creates a generating record, generates fields, and calls onDraft', async () => {
    create.mockResolvedValue({ data: { id: 's1' } });
    generateSkill.mockResolvedValue({
      data: { name: 'ticket-summarizer', description: 'summarize tickets', body: '# body' },
    });
    update.mockResolvedValue({});
    const onDraft = vi.fn();

    render(<DescribeForm onDraft={onDraft} />);
    fireEvent.change(screen.getByLabelText('Intent'), { target: { value: 'summarize' } });
    fireEvent.change(screen.getByLabelText('Behavior'), { target: { value: 'condense' } });
    fireEvent.change(screen.getByLabelText('Trigger conditions'), {
      target: { value: 'on summarize' },
    });
    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(onDraft).toHaveBeenCalledWith('s1'));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ validationStatus: 'generating' }),
    );
    expect(generateSkill).toHaveBeenCalledOnce();
  });

  // R3.4 (FEAT-005): a generation failure must not leave an orphaned 'generating' record —
  // the created skill is updated to status 'error' and the user sees an error alert.
  it('sets the created skill status to error when generateSkill rejects', async () => {
    create.mockResolvedValue({ data: { id: 's1' } });
    generateSkill.mockRejectedValue(new Error('bedrock unavailable'));
    update.mockResolvedValue({});
    const onDraft = vi.fn();

    render(<DescribeForm onDraft={onDraft} />);
    fireEvent.change(screen.getByLabelText('Intent'), { target: { value: 'summarize' } });
    fireEvent.change(screen.getByLabelText('Behavior'), { target: { value: 'condense' } });
    fireEvent.change(screen.getByLabelText('Trigger conditions'), {
      target: { value: 'on summarize' },
    });
    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 's1', validationStatus: 'error' }),
      ),
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onDraft).not.toHaveBeenCalled();
  });
});
