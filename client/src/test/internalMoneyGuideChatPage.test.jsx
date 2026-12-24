import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InternalMoneyGuideChatPage } from '../pages/InternalMoneyGuideChatPage.jsx';
import { sendInternalMoneyGuideChatTurn, startInternalMoneyGuideChat, listInternalMoneyGuideConversations,
  resumeInternalMoneyGuideConversation, deleteInternalMoneyGuideConversation,
  deleteAllInternalMoneyGuideConversations } from '../services/moneyGuideService.js';
import { createAppStore } from '../store/store.js';

vi.mock('../services/moneyGuideService.js', () => ({
  startInternalMoneyGuideChat: vi.fn(), sendInternalMoneyGuideChatTurn: vi.fn(),
  listInternalMoneyGuideConversations: vi.fn(), resumeInternalMoneyGuideConversation: vi.fn(),
  deleteInternalMoneyGuideConversation: vi.fn(), deleteAllInternalMoneyGuideConversations: vi.fn(),
}));
function renderPage() { return render(<Provider store={createAppStore()}><MemoryRouter><InternalMoneyGuideChatPage /></MemoryRouter></Provider>); }
beforeEach(() => {
  vi.clearAllMocks();
  listInternalMoneyGuideConversations.mockResolvedValue({ items: [], nextCursor: null });
  startInternalMoneyGuideChat.mockResolvedValue({ scriptId: 'student-monthly-review',
    title: 'Monthly review',
    scriptedTurn: { id: 'opening', question: 'For this fictional student, which spending area is largest and worth reviewing first?' },
    sessionToken: 'session-token-00000000000000000000000000000000', turnToken: 'opening-turn-token-0000000000000000000000' });
  sendInternalMoneyGuideChatTurn.mockResolvedValue({ mode: 'rule_based',
    points: ['Food is the largest category to review.'],
    facts: [{ key: 'currentMonth', value: { incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000 } },
      { key: 'categoryComparison', value: [{ name: 'Food & Dining', totalPaise: 1600000 }] }],
    fallbackReason: 'global_cap_unverified', nextTurn: { turnToken: 'next-turn-token-0000000000000000000000' } });
});

describe('internal interactive Money Guide chat', () => {
  it('offers local follow-ups and shows only server-reported quota usage', async () => {
    startInternalMoneyGuideChat.mockResolvedValueOnce({ scriptId: 'purchase-decisions', title: 'Purchase decision',
      sessionToken: 'session-token-00000000000000000000000000000000',
      turnToken: 'opening-turn-token-0000000000000000000000' });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Purchase decision/ }));
    const input = await screen.findByRole('textbox', { name: 'Ask a local Money Guide question' });
    fireEvent.click(screen.getByRole('button', { name: 'What about the expensive option?' }));
    expect(input).toHaveValue('What about the expensive option?');
    expect(sendInternalMoneyGuideChatTurn).not.toHaveBeenCalled();
    sendInternalMoneyGuideChatTurn.mockResolvedValueOnce({ mode: 'rule_based', points: ['Review the remaining cushion.'],
      fallbackReason: 'global_cap_unverified', quota: { plan: 'free', used: 1, limit: 2, remaining: 1, timezone: 'UTC' },
      nextTurn: { turnToken: 'next-turn-token-0000000000000000000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('1 of 2 daily AI requests reserved · resets at UTC midnight')).toBeInTheDocument();
    expect(screen.getByText(/Rule-based fallback/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Private draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(input).toHaveValue('');
    expect(input).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));
    expect(input).toHaveValue('Private draft');
  });

  it('expands and collapses saved chats with an accessible control', async () => {
    renderPage();
    const toggle = screen.getByRole('button', { name: /Show saved chats/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /Hide saved chats/ })).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(listInternalMoneyGuideConversations).toHaveBeenCalled());
  });
  it('offers budget and monthly review conversations', async () => {
    renderPage();
    expect(screen.getByRole('button', { name: /Budget planning/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Monthly financial review/ }));
    await waitFor(() => expect(startInternalMoneyGuideChat).toHaveBeenCalledWith('monthly-summary'));
  });
  it('loads, reopens and deletes an owner history item, and confirms bulk deletion', async () => {
    listInternalMoneyGuideConversations.mockResolvedValueOnce({ items: [{ id: 'c'.repeat(24),
      title: 'Purchase decision', messageCount: 2, updatedAt: '2026-02-15T00:00:00.000Z' }], nextCursor: null });
    resumeInternalMoneyGuideConversation.mockResolvedValueOnce({ conversationId: 'c'.repeat(24),
      scriptId: 'purchase-decisions', title: 'Purchase decision',
      messages: [{ role: 'user', content: 'Fictional purchase question.' },
        { role: 'assistant', mode: 'rule_based', content: 'Review recorded costs.', points: ['Review recorded costs.'], facts: [] }],
      scriptedTurn: null, sessionToken: 'session-token-00000000000000000000000000000000',
      turnToken: 'turn-token-00000000000000000000000000000000' });
    deleteInternalMoneyGuideConversation.mockResolvedValueOnce({ id: 'c'.repeat(24) });
    deleteAllInternalMoneyGuideConversations.mockResolvedValueOnce({ deletedCount: 0 });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    const historyItem = await screen.findByRole('button', { name: /Purchase decision.*2 messages/i });
    fireEvent.click(historyItem);
    expect(await screen.findByText('Fictional purchase question.')).toBeInTheDocument();
    expect(screen.getByText('Review recorded costs.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Purchase decision' }));
    await waitFor(() => expect(deleteInternalMoneyGuideConversation).toHaveBeenCalledWith('c'.repeat(24)));
  });

  it('requires confirmation before bulk deletion', async () => {
    listInternalMoneyGuideConversations.mockResolvedValue({ items: [{ id: 'd'.repeat(24),
      title: 'Savings plan', messageCount: 4, updatedAt: '2026-02-15T00:00:00.000Z' }], nextCursor: null });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete all history' }));
    await waitFor(() => expect(deleteAllInternalMoneyGuideConversations).toHaveBeenCalledOnce());
  });

  it('offers selectable topics and sends only authored prompts to the genuine Gemini path', async () => {
    renderPage();
    expect(screen.getByText(/Do not enter names, contact details, account information or your personal financial records/)).toBeInTheDocument();
    startInternalMoneyGuideChat.mockResolvedValueOnce({ scriptId: 'expense-reduction', title: 'Reduce flexible expenses',
      scriptedTurn: { id: 'expense-reduction-review', question: 'For this fictional student, how can flexible spending be reduced?' },
      sessionToken: 'session-token-00000000000000000000000000000000', turnToken: 'opening-turn-token-0000000000000000000000' });
    fireEvent.click(screen.getByRole('button', { name: /Reduce flexible expenses/ }));
    expect(startInternalMoneyGuideChat).toHaveBeenCalledWith('expense-reduction');
    const input = await screen.findByRole('textbox', { name: 'Ask a local Money Guide question' });
    const question = 'For this fictional student, how can flexible spending be reduced?';
    sendInternalMoneyGuideChatTurn.mockResolvedValueOnce({ mode: 'rule_based',
      points: ['Food is the largest category to review.'],
      facts: [{ key: 'currentMonth', value: { incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000 } },
        { key: 'categoryComparison', value: [{ name: 'Food & Dining', totalPaise: 1600000 }] }],
      fallbackReason: 'global_cap_unverified', nextTurn: { turnToken: 'next-turn-token-0000000000000000000000' },
      nextScriptedTurn: { id: 'expense-reduction-followup', question: 'Based on your previous suggestions, which one small change should be tried first?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask this fictional question' }));
    expect(await screen.findByText('Rule-based response')).toBeInTheDocument();
    expect(screen.getByText(question)).toBeInTheDocument();
    expect(screen.getByText('Largest category: Food & Dining, ₹16,000.')).toBeInTheDocument();
    expect(sendInternalMoneyGuideChatTurn).toHaveBeenLastCalledWith({
      sessionToken: 'session-token-00000000000000000000000000000000',
      turnToken: 'opening-turn-token-0000000000000000000000',
      scriptedTurnId: 'expense-reduction-review',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.getByText('Question hidden while privacy mode is on.')).toBeInTheDocument();
    expect(screen.getByText('Conversation guidance and amounts are hidden while privacy mode is on.')).toBeInTheDocument();
    expect(screen.queryByText('Largest category: Food & Dining, ₹16,000.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));

    sendInternalMoneyGuideChatTurn.mockResolvedValueOnce({ mode: 'ai', points: ['Try one small change and compare the next month’s category totals.'],
      nextTurn: { turnToken: 'followup-turn-token-0000000000000000000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask this fictional question' }));
    expect(await screen.findByText('Genuine Gemini response')).toBeInTheDocument();
    expect(screen.getByText(/Only developer-authored fictional prompts can use Gemini/)).toBeInTheDocument();
  });

  it('labels local clarifications, keeps retry text and reset clears the temporary transcript', async () => {
    startInternalMoneyGuideChat.mockResolvedValueOnce({ scriptId: 'expense-reduction', title: 'Reduce flexible expenses',
      scriptedTurn: { id: 'expense-reduction-review', question: 'For this fictional student, how can flexible spending be reduced?' },
      sessionToken: 'session-token-00000000000000000000000000000000', turnToken: 'opening-turn-token-0000000000000000000000' });
    sendInternalMoneyGuideChatTurn.mockResolvedValueOnce({ mode: 'clarification', points: [],
      clarification: 'Ask about the fictional student scenario.', nextTurn: { turnToken: 'next-turn-token-0000000000000000000000' } });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Reduce flexible expenses/ }));
    const input = await screen.findByRole('textbox', { name: 'Ask a local Money Guide question' });
    fireEvent.change(input, { target: { value: 'Tell me a joke' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Local clarification · no AI request')).toBeInTheDocument();
    expect(screen.getByText('Ask about the fictional student scenario.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'New chat' })[0]);
    expect(screen.queryByText('Tell me a joke')).not.toBeInTheDocument();
  });

  it('keeps the question available for a retry after a request fails', async () => {
    sendInternalMoneyGuideChatTurn.mockRejectedValueOnce(new Error('Temporary server issue.'));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Reduce flexible expenses/ }));
    const input = await screen.findByRole('textbox', { name: 'Ask a local Money Guide question' });
    fireEvent.change(input, { target: { value: 'Review fictional spending.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Temporary server issue.');
    expect(input).toHaveValue('Review fictional spending.');
    sendInternalMoneyGuideChatTurn.mockResolvedValueOnce({ mode: 'rule_based', points: ['Check flexible costs.'] });
    fireEvent.click(screen.getByRole('button', { name: 'Retry question' }));
    await waitFor(() => expect(screen.getByText('Rule-based response')).toBeInTheDocument());
    expect(screen.getAllByText('Review fictional spending.')).toHaveLength(1);
  });
});
