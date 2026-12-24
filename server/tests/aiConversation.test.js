import { describe, expect, it, vi } from 'vitest';
import { AiConversationError, createAiConversationService, isInternalAiConversationEnabled } from '../src/services/aiConversationService.js';
import { aiConversationTurnSchema } from '../src/validators/aiConversationValidator.js';
import { AI_CONVERSATION_SCRIPTS, CANONICAL_CONVERSATION_QUESTIONS, CANONICAL_FOLLOWUP_QUESTION } from '../src/services/aiConversationScripts.js';

const aiTurn = { mode: 'ai', points: ['Review flexible costs before deciding what to change.'] };
function createTestService(orchestrator, clock) {
  const records = new Map();
  let sequence = 0;
  const historyStore = {
    async create(userId, data) {
      const id = (++sequence).toString(16).padStart(24, '0');
      const record = { id, ...data, userId, messages: [], turnCount: 0, scriptTurnIndex: 0, contextHistory: [] };
      records.set(id, record); return record;
    },
    async loadForResume(userId, id) {
      const record = records.get(id); if (!record || record.userId !== userId) throw new Error('not found');
      return structuredClone(record);
    },
    async list() { return { items: [], nextCursor: null }; },
    async appendTurn(userId, id, data) {
      const record = records.get(id); if (!record || record.userId !== userId || record.turnCount !== data.expectedTurnCount) throw new Error('conflict');
      record.messages.push(data.userMessage, data.assistantMessage); record.turnCount += 1;
      record.scriptTurnIndex = data.scriptTurnIndex; record.contextHistory = data.contextHistory; record.lastIntent = data.lastIntent;
    },
    async deleteOne(userId, id) { const record = records.get(id); if (!record || record.userId !== userId) throw new Error('not found'); records.delete(id); },
    async deleteAll(userId) { for (const [id, row] of records) if (row.userId === userId) records.delete(id); },
  };
  return createAiConversationService({ orchestrator, historyStore, clock });
}
const start = service => service.startSession('synthetic-user', { scriptId: 'student-monthly-review' });

describe('internal interactive fictional conversation', () => {
  it('reuses the previous purchase options for a contextual local follow-up', async () => {
    const generate = vi.fn(async () => ({ mode: 'rule_based', points: ['Review the options.'], facts: [{ key: 'purchaseComparison', value: {
      primaryPurchasePaise: 1500000, alternativePurchasePaise: 500000, primaryAfterPurchasePaise: 100000, alternativeAfterPurchasePaise: 1100000 } }] }));
    const service = createTestService({ generate });
    const session = await service.startSession('synthetic-user', { scriptId: 'purchase-decisions' });
    const script = AI_CONVERSATION_SCRIPTS['purchase-decisions'];
    const first = await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken,
      turnToken: session.turnToken, scriptedTurnId: script.turns[0].id });
    const followup = await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken,
      turnToken: first.nextTurn.turnToken, question: 'What about the expensive option?' });
    expect(followup.points[0]).toContain('₹1000.00');
    const ambiguous = await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken,
      turnToken: followup.nextTurn.turnToken, question: 'What about the other option?' });
    expect(ambiguous.clarification).toContain('first or second');
    expect(generate.mock.calls[1][0]).toMatchObject({ ruleBasedOnly: true, scenario: {
      tool: 'purchaseAssistant', plannedPurchasePaise: 1500000, whatIf: { plannedPurchasePaise: 500000 } } });
  });

  it('switches from a purchase script to spending using the matching fictional categories', async () => {
    const generate = vi.fn(async () => ({ mode: 'rule_based', points: ['Review the recorded categories.'] }));
    const service = createTestService({ generate });
    const session = await service.startSession('synthetic-user', { scriptId: 'purchase-decisions' });
    await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken, turnToken: session.turnToken,
      question: 'Review the fictional spending categories' });
    const input = generate.mock.calls[0][0];
    expect(input.ruleBasedOnly).toBe(true);
    expect(input.scenario.tool).toBe('spendingInsights');
    expect(input.scenario.categoryBreakdown.reduce((sum, row) => sum + row.expensePaise, 0)).toBe(input.scenario.expensesPaise);
    expect(input.scenario).not.toHaveProperty('whatIf');
  });
  it('deduplicates simultaneous turns even while history is loading', async () => {
    const generate = vi.fn(async () => aiTurn);
    const service = createTestService({ generate });
    const session = await start(service);
    const request = { sessionToken: session.sessionToken, turnToken: session.turnToken,
      scriptedTurnId: AI_CONVERSATION_SCRIPTS['student-monthly-review'].turns[0].id };
    const [first, duplicate] = await Promise.all([service.sendTurn('synthetic-user', request),
      service.sendTurn('synthetic-user', request)]);
    expect(duplicate).toEqual(first);
    expect(generate).toHaveBeenCalledOnce();
  });
  it('classifies natural questions locally and keeps raw wording and amounts out of Gemini context', async () => {
    const generate = vi.fn(async () => aiTurn);
    const service = createTestService({ generate });
    const session = await start(service);
    const question = 'Could the fictional student buy a book costing ₹5,000?';
    const first = await service.sendTurn('synthetic-user', {
      sessionToken: session.sessionToken, turnToken: session.turnToken, question,
    });
    expect(first.mode).toBe('ai');
    expect(generate).toHaveBeenCalledOnce();
    const input = generate.mock.calls[0][0];
    expect(input.scenario).toMatchObject({ fictional: true, tool: 'purchaseAssistant', plannedPurchasePaise: 500000 });
    expect(input.conversation).toEqual({ question: CANONICAL_CONVERSATION_QUESTIONS.purchaseAssistant, history: [] });
    expect(input).toMatchObject({ useScriptScenario: false, ruleBasedOnly: true });
    expect(JSON.stringify(input.conversation)).not.toContain('5,000');
    expect(JSON.stringify(input.conversation)).not.toContain(question);

    const followup = 'Why does that matter?';
    const second = await service.sendTurn('synthetic-user', {
      sessionToken: session.sessionToken, turnToken: first.nextTurn.turnToken, question: followup,
    });
    expect(second.mode).toBe('ai');
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0].conversation).toEqual({
      question: CANONICAL_FOLLOWUP_QUESTION,
      history: [
        { role: 'user', content: CANONICAL_CONVERSATION_QUESTIONS.purchaseAssistant },
        { role: 'assistant', content: JSON.stringify(aiTurn.points) },
      ],
    });
    expect(JSON.stringify(generate.mock.calls[1][0].conversation)).not.toContain(followup);
  });

  it('uses backend scenario comparisons for fictional purchase choices without forwarding typed wording', async () => {
    const generate = vi.fn(async () => aiTurn);
    const service = createTestService({ generate });
    const session = await start(service);
    const question = 'Compare ₹5,000 versus ₹3,000 for the fictional student';
    await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken,
      turnToken: session.turnToken, question });
    expect(generate.mock.calls[0][0].scenario).toMatchObject({
      tool: 'purchaseAssistant', plannedPurchasePaise: 500000, whatIf: { plannedPurchasePaise: 300000 },
    });
    expect(JSON.stringify(generate.mock.calls[0][0].conversation)).not.toContain(question);
  });

  it('sends each server-authored topic prompt directly and carries the actual bounded answer into its follow-up', async () => {
    for (const scriptId of ['expense-reduction', 'purchase-decisions', 'savings-planning', 'budget-planning', 'monthly-summary']) {
      const generate = vi.fn(async () => aiTurn);
      const service = createTestService({ generate });
      const session = await service.startSession('synthetic-user', { scriptId });
      const script = AI_CONVERSATION_SCRIPTS[scriptId];
      expect(session).toMatchObject({ title: script.title, scriptedTurn: script.turns[0] });

      const first = await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken,
        turnToken: session.turnToken, scriptedTurnId: script.turns[0].id });
      expect(first.mode).toBe('ai');
      expect(generate.mock.calls[0][0]).toMatchObject({
        scenario: script.scenario, useScriptScenario: true, ruleBasedOnly: false,
        conversation: { question: script.turns[0].question, history: [] },
      });
      expect(first.nextScriptedTurn).toEqual(script.turns[1]);

      await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken,
        turnToken: first.nextTurn.turnToken, scriptedTurnId: script.turns[1].id });
      expect(generate.mock.calls[1][0].conversation).toEqual({
        question: script.turns[1].question,
        history: [
          { role: 'user', content: script.turns[0].question },
          { role: 'assistant', content: JSON.stringify(aiTurn.points) },
        ],
      });
      expect(generate.mock.calls[1][0].useScriptScenario).toBe(true);
    }
  });

  it('returns local clarifications for unsupported, ambiguous and privacy-sensitive questions without quota/provider use', async () => {
    const generate = vi.fn(async () => aiTurn);
    const service = createTestService({ generate });
    const session = await start(service);
    const replies = [];
    let token = session.turnToken;
    for (const question of [
      'Can the student buy a ₹5,000 item or save ₹2,000?',
      'Can the student buy an item for ₹2k?',
      'What are my bank account details?',
      'Contact student@example.test about spending',
      'Tell me a joke',
    ]) {
      const result = await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken, turnToken: token, question });
      replies.push(result);
      token = result.nextTurn.turnToken;
    }
    expect(replies.every(reply => reply.mode === 'clarification')).toBe(true);
    expect(replies.some(reply => reply.clarification?.includes('fictional student'))).toBe(true);
    expect(JSON.stringify(replies)).not.toContain('student@example.test');
    expect(generate).not.toHaveBeenCalled();
  });

  it('accepts only approved fictional topic scripts and rejects unknown scripts', async () => {
    const generate = vi.fn(async () => aiTurn);
    const service = createTestService({ generate });
    for (const scriptId of ['expense-reduction', 'purchase-decisions', 'savings-planning', 'budget-planning', 'monthly-summary']) {
      await expect(service.startSession('synthetic-user', { scriptId })).resolves.toMatchObject({ scriptId });
    }
    await expect(service.startSession('synthetic-user', { scriptId: 'user-authored' }))
      .rejects.toThrowError(AiConversationError);
  });

  it('uses recognized follow-ups and caps temporary sessions', async () => {
    const generate = vi.fn(async () => aiTurn);
    const service = createTestService({ generate });
    const session = await start(service);
    const result = await service.sendTurn('synthetic-user', { sessionToken: session.sessionToken,
      turnToken: session.turnToken, question: 'What does the fictional student have left this month?' });
    expect(result).toMatchObject({ mode: 'ai', nextTurn: { turnToken: expect.any(String) } });
    expect(generate.mock.calls[0][0].scenario).toMatchObject({ tool: 'monthlyReview' });
  });

  it('keeps dispatch default-off and outside-development/loopback disabled', () => {
    expect(isInternalAiConversationEnabled({ NODE_ENV: 'development' })).toBe(false);
    expect(isInternalAiConversationEnabled({ NODE_ENV: 'production', MONEY_GUIDE_CHAT_INTERNAL_ENABLED: 'true' }, '127.0.0.1')).toBe(false);
    expect(isInternalAiConversationEnabled({ NODE_ENV: 'development', MONEY_GUIDE_CHAT_INTERNAL_ENABLED: 'true' }, '10.0.0.2')).toBe(false);
    expect(isInternalAiConversationEnabled({ NODE_ENV: 'development', MONEY_GUIDE_CHAT_INTERNAL_ENABLED: 'true' }, '127.0.0.1')).toBe(true);
  });

  it('reuses an in-flight result for duplicate submissions and binds the session to its owner', async () => {
    let resolveTurn;
    const generate = vi.fn(() => new Promise(resolve => { resolveTurn = resolve; }));
    const service = createTestService({ generate });
    const session = await start(service);
    const request = { sessionToken: session.sessionToken, turnToken: session.turnToken, question: 'Review this fictional student monthly spending.' };
    const first = service.sendTurn('synthetic-user', request);
    await vi.waitFor(() => expect(generate).toHaveBeenCalledOnce());
    const duplicate = service.sendTurn('synthetic-user', request);
    await vi.waitFor(() => expect(resolveTurn).toBeTypeOf('function'));
    resolveTurn(aiTurn);
    await expect(Promise.all([first, duplicate])).resolves.toHaveLength(2);
    expect(generate).toHaveBeenCalledOnce();
    await expect(service.sendTurn('different-user', request))
      .rejects.toMatchObject({ code: 'forbidden' });
  });

  it('strictly bounds user-submitted text and rejects extra client history', () => {
    expect(aiConversationTurnSchema.safeParse({ sessionToken: 's'.repeat(40), turnToken: 't'.repeat(40), question: 'spending' }).success).toBe(true);
    expect(aiConversationTurnSchema.safeParse({ sessionToken: 's'.repeat(40), turnToken: 't'.repeat(40), scriptedTurnId: 'purchase-decision-review' }).success).toBe(true);
    expect(aiConversationTurnSchema.safeParse({ sessionToken: 's'.repeat(40), turnToken: 't'.repeat(40), scriptedTurnId: 'purchase-decision-review', question: 'also ask this' }).success).toBe(false);
    expect(aiConversationTurnSchema.safeParse({ sessionToken: 's'.repeat(40), turnToken: 't'.repeat(40), question: 'x'.repeat(241) }).success).toBe(false);
    expect(aiConversationTurnSchema.safeParse({ sessionToken: 's'.repeat(40), turnToken: 't'.repeat(40), question: 'spending', history: [] }).success).toBe(false);
  });
});
