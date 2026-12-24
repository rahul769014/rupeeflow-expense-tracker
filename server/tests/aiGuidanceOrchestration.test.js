import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import User from '../src/models/User.js';
import AiQuota from '../src/models/AiQuota.js';
import { createAiQuotaService } from '../src/services/aiEntitlementService.js';
import { createMongoAiQuotaStore } from '../src/services/mongoAiQuotaStore.js';
import { createAiGuidanceOrchestrator as createDefaultOrchestrator } from '../src/services/aiGuidanceOrchestrator.js';
import { AI_CONVERSATION_PROVIDER_SCENARIO, AI_CONVERSATION_SCRIPTS, CANONICAL_CONVERSATION_QUESTIONS } from '../src/services/aiConversationScripts.js';

// Unit tests exercise calculation and quota paths with a mocked provider.
const createAiGuidanceOrchestrator = options => createDefaultOrchestrator({ ...options, allowProviderDispatch: () => true });

const frozenNow = new Date('2025-01-15T12:00:00.000Z');
const validResponse = { tips: ['Review flexible spending before making a change.'],
  caution: 'This fictional example does not predict future costs.' };
const scenarios = {
  askAi: { fictional: true, tool: 'askAi', period: 'month_to_date', incomePaise: 5000000, expensesPaise: 3200000 },
  spendingInsights: { fictional: true, tool: 'spendingInsights', period: 'month_to_date', incomePaise: 5000000,
    expensesPaise: 3200000, categoryBreakdown: [{ category: 'food', expensePaise: 2000000 }, { category: 'transport', expensePaise: 1200000 }] },
  budgetPlanner: { fictional: true, tool: 'budgetPlanner', period: 'month_to_date', incomePaise: 5000000,
    expensesPaise: 3200000, monthlyLimitPaise: 4000000 },
  purchaseAssistant: { fictional: true, tool: 'purchaseAssistant', period: 'planned_purchase', incomePaise: 5000000,
    expensesPaise: 3200000, upcomingExpensesPaise: 300000, plannedPurchasePaise: 250000 },
  savingsPlanner: { fictional: true, tool: 'savingsPlanner', period: 'savings_goal', incomePaise: 5000000,
    expensesPaise: 3200000, averageMonthlySurplusPaise: 1000000, savingsTargetPaise: 600000, months: 6 },
  monthlyReview: { fictional: true, tool: 'monthlyReview', period: 'month_to_date', incomePaise: 5000000,
    expensesPaise: 3200000, previousIncomePaise: 4500000, previousExpensesPaise: 3400000 },
};

function makeQuota({ plan = 'free', allowed = true, gate = { enabled: true, verified: true, limit: 100 },
  reason = undefined } = {}) {
  const reservation = { allowed, plan, used: 1, limit: plan === 'pro' ? 5 : 2, remaining: plan === 'pro' ? 4 : 1,
    ...(reason ? { reason } : {}) };
  return { getProviderDispatchGate: vi.fn(() => gate),
    getEntitlement: vi.fn(async () => ({ plan, dailyAiResponseLimit: reservation.limit, advancedGuidance: plan === 'pro' })),
    reserve: vi.fn(async () => reservation) };
}
function makeOrchestrator({ quota = makeQuota(), response = validResponse, providerError = null } = {}) {
  const generateGuidance = vi.fn(async () => {
    if (providerError) throw providerError;
    return response;
  });
  return { orchestrator: createAiGuidanceOrchestrator({ quotaService: quota,
    geminiService: { generateGuidance }, clock: () => frozenNow }), quota, generateGuidance };
}

describe('internal AI guidance orchestration with mocked Gemini', () => {
  it('allows only exact server-owned scripts in explicitly enabled development', async () => {
    const quota = makeQuota({ plan: 'pro' });
    const generateConversation = vi.fn(async () => ({ points: ['Review flexible costs while protecting essentials.'] }));
    const orchestrator = createDefaultOrchestrator({ quotaService: quota,
      geminiService: { generateGuidance: vi.fn(), generateConversation }, clock: () => frozenNow });
    const script = AI_CONVERSATION_SCRIPTS['expense-reduction'];
    const input = { userId: 'synthetic-user', requestId: 'scope-check-0001', scenario: script.scenario,
      conversation: { question: script.turns[0].question, history: [] }, useScriptScenario: true };
    try {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('MONEY_GUIDE_CHAT_INTERNAL_ENABLED', 'true');
      expect(await orchestrator.generate(input)).toMatchObject({ mode: 'rule_based', fallbackReason: 'provider_scope_disabled' });
      vi.stubEnv('NODE_ENV', 'development');
      expect(await orchestrator.generate({ ...input, scenario: { ...script.scenario } }))
        .toMatchObject({ mode: 'rule_based', fallbackReason: 'provider_scope_disabled' });
      expect(await orchestrator.generate({ ...input, useScriptScenario: false }))
        .toMatchObject({ mode: 'rule_based', fallbackReason: 'provider_scope_disabled' });
      expect(generateConversation).not.toHaveBeenCalled();
      expect(quota.reserve).not.toHaveBeenCalled();
      const result = await orchestrator.generate(input);
      expect(result).toMatchObject({ mode: 'ai', entitlement: { plan: 'pro' }, whatIfComparison: null });
      expect(generateConversation).toHaveBeenCalledOnce();
      expect(quota.reserve).toHaveBeenCalledOnce();
    } finally { vi.unstubAllEnvs(); }
  });
  it('dispatches bounded scripted conversation context through shared quota and fallback gates', async () => {
    const quota = makeQuota();
    const generateConversation = vi.fn(async () => ({ points: ['Food is the largest recorded category to review.'] }));
    const orchestrator = createAiGuidanceOrchestrator({ quotaService: quota,
      geminiService: { generateGuidance: vi.fn(), generateConversation }, clock: () => frozenNow });
    const conversation = { question: 'Why does that matter for the money left this month?', history: [
      { role: 'user', content: 'For this fictional student, which spending area is largest and worth reviewing first?' },
      { role: 'assistant', content: 'In the fictional example, the earlier response identified food as the largest recorded spending area.' },
    ] };
    const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: 'scripted-chat-0001',
      scenario: scenarios.spendingInsights, conversation });
    expect(result).toMatchObject({ mode: 'ai', points: ['Food is the largest recorded category to review.'] });
    expect(generateConversation).toHaveBeenCalledWith(AI_CONVERSATION_PROVIDER_SCENARIO,
      { plan: 'free', ...conversation });
    expect(quota.reserve).toHaveBeenCalledOnce();
    expect(quota.reserve.mock.calls[0][4]).toBeGreaterThan(0);

    const closedQuota = makeQuota({ gate: { enabled: false, verified: false, limit: 0 } });
    const closedProvider = vi.fn();
    const closed = createAiGuidanceOrchestrator({ quotaService: closedQuota,
      geminiService: { generateGuidance: vi.fn(), generateConversation: closedProvider }, clock: () => frozenNow });
    const fallback = await closed.generate({ userId: 'synthetic-user', requestId: 'scripted-chat-closed-01',
      scenario: scenarios.spendingInsights, conversation });
    expect(fallback).toMatchObject({ mode: 'rule_based', fallbackReason: 'global_cap_unverified' });
    expect(fallback.points).toEqual(expect.arrayContaining([expect.stringContaining('Food & Dining is the largest recorded spending area'),
      expect.stringContaining('₹32000.00 spent from ₹50000.00 received'),
      expect.stringContaining('Review optional costs')]));
    expect(fallback.facts.find(fact => fact.key === 'currentMonth').value).toMatchObject({
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
    });
    expect(closedProvider).not.toHaveBeenCalled();
    expect(closedQuota.reserve).not.toHaveBeenCalled();

    const followUp = await closed.generate({ userId: 'synthetic-user', requestId: 'scripted-chat-followup-closed',
      scenario: scenarios.spendingInsights, conversation: { question: 'Why does that matter for the money left this month?', history: [] } });
    expect(followUp.points).toEqual(expect.arrayContaining([
      expect.stringContaining('₹20000.00'), expect.stringContaining('₹32000.00 spent from ₹50000.00 received'),
      expect.stringContaining('leaving ₹18000.00 this month'),
    ]));

    const failedProvider = vi.fn(async () => { throw new Error('mock provider failure'); });
    const failed = createAiGuidanceOrchestrator({ quotaService: makeQuota(),
      geminiService: { generateGuidance: vi.fn(), generateConversation: failedProvider }, clock: () => frozenNow });
    const safeFallback = await failed.generate({ userId: 'synthetic-user', requestId: 'scripted-chat-fail-001',
      scenario: scenarios.spendingInsights, conversation });
    expect(safeFallback).toMatchObject({ mode: 'rule_based', fallbackReason: 'provider_failure' });
    expect(safeFallback.points.length).toBeGreaterThan(1);
    expect(safeFallback.points[0]).toContain('Food & Dining is the largest recorded spending area');
    expect(failedProvider).toHaveBeenCalledOnce();
  });

  it('calculates user-selected fictional amounts locally but sends only the fixed scenario to Gemini', async () => {
    const quota = makeQuota();
    const generateConversation = vi.fn(async () => ({ points: ['Compare the purchase with the fictional monthly plan.'] }));
    const orchestrator = createAiGuidanceOrchestrator({ quotaService: quota,
      geminiService: { generateGuidance: vi.fn(), generateConversation }, clock: () => frozenNow });
    const scenario = { ...scenarios.purchaseAssistant, plannedPurchasePaise: 987654, upcomingExpensesPaise: 120000 };
    const conversation = { question: CANONICAL_CONVERSATION_QUESTIONS.purchaseAssistant, history: [] };
    const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: 'chat-privacy-0001', scenario, conversation });
    expect(result.facts.find(fact => fact.key === 'purchaseCheck').value).toMatchObject({
      availableAfterUpcomingPaise: 1680000, afterPurchasePaise: 692346,
    });
    expect(generateConversation).toHaveBeenCalledOnce();
    expect(generateConversation).toHaveBeenCalledWith(AI_CONVERSATION_PROVIDER_SCENARIO,
      { plan: 'free', ...conversation });
    expect(JSON.stringify(generateConversation.mock.calls[0])).not.toContain('987654');
    expect(quota.reserve).toHaveBeenCalledOnce();
  });

  it('routes the selected developer-owned fictional scenario to Gemini but leaves typed turns rule based', async () => {
    for (const scriptId of ['expense-reduction', 'purchase-decisions', 'savings-planning']) {
      const script = AI_CONVERSATION_SCRIPTS[scriptId];
      const generateConversation = vi.fn(async () => ({ points: ['Try one practical change and review the recorded results.'] }));
      const quota = makeQuota();
      const orchestrator = createAiGuidanceOrchestrator({ quotaService: quota,
        geminiService: { generateGuidance: vi.fn(), generateConversation }, clock: () => frozenNow });
      const conversation = { question: script.turns[0].question, history: [] };
      const response = await orchestrator.generate({ userId: 'synthetic-user', requestId: `${scriptId}-selected-01`,
        scenario: script.scenario, conversation, useScriptScenario: true });
      expect(response.mode).toBe('ai');
      const { whatIf, ...freeScenario } = script.scenario;
      expect(generateConversation).toHaveBeenCalledWith(freeScenario, { plan: 'free', ...conversation });
      expect(quota.reserve).toHaveBeenCalledOnce();
    }

    const script = AI_CONVERSATION_SCRIPTS['expense-reduction'];
    const localProvider = vi.fn();
    const quota = makeQuota();
    const localOrchestrator = createAiGuidanceOrchestrator({ quotaService: quota,
      geminiService: { generateGuidance: vi.fn(), generateConversation: localProvider }, clock: () => frozenNow });
    const localResult = await localOrchestrator.generate({ userId: 'synthetic-user', requestId: 'typed-local-001',
      scenario: script.scenario, conversation: { question: script.turns[0].question, history: [] }, ruleBasedOnly: true });
    expect(localResult).toMatchObject({ mode: 'rule_based', fallbackReason: 'free_text_is_local_only' });
    expect(localProvider).not.toHaveBeenCalled();
    expect(quota.reserve).not.toHaveBeenCalled();
  });

  it('uses only the selected server-authored fictional scenario for scripted Gemini turns and keeps typed turns local', async () => {
    const quota = makeQuota();
    const scriptedProvider = vi.fn(async () => ({ points: ['Review flexible spending while keeping essentials covered.'] }));
    const orchestrator = createAiGuidanceOrchestrator({ quotaService: quota,
      geminiService: { generateGuidance: vi.fn(), generateConversation: scriptedProvider }, clock: () => frozenNow });
    const script = AI_CONVERSATION_SCRIPTS['expense-reduction'];
    const scriptedConversation = { question: script.turns[0].question, history: [] };
    await orchestrator.generate({ userId: 'synthetic-user', requestId: 'developer-script-turn-01',
      scenario: script.scenario, conversation: scriptedConversation, useScriptScenario: true });
    const { whatIf, ...freeScenario } = script.scenario;
    expect(scriptedProvider).toHaveBeenCalledWith(freeScenario, { plan: 'free', ...scriptedConversation });
    expect(quota.reserve).toHaveBeenCalledOnce();

    const localProvider = vi.fn();
    const localQuota = makeQuota({ gate: { enabled: true, verified: true, limit: 100 } });
    const localOnly = createAiGuidanceOrchestrator({ quotaService: localQuota,
      geminiService: { generateGuidance: vi.fn(), generateConversation: localProvider }, clock: () => frozenNow });
    const result = await localOnly.generate({ userId: 'synthetic-user', requestId: 'typed-local-turn-01',
      scenario: script.scenario, conversation: scriptedConversation, ruleBasedOnly: true });
    expect(result).toMatchObject({ mode: 'rule_based', fallbackReason: 'free_text_is_local_only' });
    expect(localProvider).not.toHaveBeenCalled();
    expect(localQuota.reserve).not.toHaveBeenCalled();
  });

  it('supports all six tools with basic Free output and sends only fictional allow-listed fields', async () => {
    for (const [tool, scenario] of Object.entries(scenarios)) {
      const { orchestrator, generateGuidance, quota } = makeOrchestrator();
      const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: `${tool}-request-001`, scenario });
      expect(result).toMatchObject({ tool, mode: 'ai', label: 'Basic AI guidance', entitlement: { plan: 'free' } });
      expect(generateGuidance).toHaveBeenCalledOnce();
      const [providerScenario, providerOptions] = generateGuidance.mock.calls[0];
      expect(providerScenario.fictional).toBe(true);
      expect(providerScenario).not.toHaveProperty('question');
      expect(providerScenario.remainingPaise).toBe(1800000);
      expect(providerScenario).not.toHaveProperty('whatIf');
      expect(providerOptions).toEqual({ plan: 'free' });
      expect(quota.reserve.mock.calls[0][4]).toBeGreaterThan(0);
    }
  });

  it('adds deterministic Pro what-if comparisons and detailed provider mode', async () => {
    const quota = makeQuota({ plan: 'pro' });
    const { orchestrator, generateGuidance } = makeOrchestrator({ quota });
    const scenario = { ...scenarios.monthlyReview, whatIf: { expensesPaise: 2500000 } };
    scenario.remainingPaise = 99999999;
    const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: 'pro-what-if-0001', scenario });
    expect(result).toMatchObject({ mode: 'ai', label: 'Detailed AI guidance', entitlement: { plan: 'pro', advancedGuidance: true },
      whatIfComparison: { baseline: { remainingPaise: 1800000 }, alternative: { remainingPaise: 2500000 }, delta: { remainingPaise: 700000 } } });
    const [providerScenario, providerOptions] = generateGuidance.mock.calls[0];
    expect(providerScenario.remainingPaise).toBe(1800000);
    expect(providerScenario.whatIf.remainingPaise).toBe(2500000);
    expect(providerScenario.whatIfComparison.deltaRemainingPaise).toBe(700000);
    expect(providerOptions).toEqual({ plan: 'pro' });

    const purchaseScenario = { ...scenarios.purchaseAssistant, plannedPurchasePaise: 500000, upcomingExpensesPaise: 200000,
      whatIf: { plannedPurchasePaise: 1500000 } };
    const purchase = await orchestrator.generate({ userId: 'synthetic-user', requestId: 'pro-purchase-what-if-0001',
      scenario: purchaseScenario });
    expect(purchase.whatIfComparison).toMatchObject({
      baseline: { availableAfterUpcomingPaise: 1600000, afterPurchasePaise: 1100000 },
      alternative: { availableAfterUpcomingPaise: 1600000, afterPurchasePaise: 100000 },
      delta: { remainingPaise: -1000000, availablePaise: 0 },
    });
    const purchaseProviderScenario = generateGuidance.mock.calls[1][0];
    expect(purchaseProviderScenario.whatIfComparison).toMatchObject({
      baselineRemainingPaise: 1100000, alternativeRemainingPaise: 100000, deltaRemainingPaise: -1000000,
    });
  });

  it('does not reserve quota or dispatch when the global cap is zero, unverified or absent', async () => {
    for (const gate of [{ enabled: false, verified: false, limit: 0 },
      { enabled: true, verified: false, limit: 10 }, { enabled: true, verified: true, limit: 0 }]) {
      const quota = makeQuota({ gate });
      const { orchestrator, generateGuidance } = makeOrchestrator({ quota });
      const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: 'cap-guard-0001', scenario: scenarios.askAi });
      expect(result).toMatchObject({ mode: 'rule_based', fallbackReason: 'global_cap_unverified' });
      expect(quota.reserve).not.toHaveBeenCalled();
      expect(generateGuidance).not.toHaveBeenCalled();
    }
  });

  it('falls back without provider dispatch when any shared provider quota is exhausted', async () => {
    for (const [reason, expectedFallback] of [['provider_rpm_limit', 'provider_rpm_limit'],
      ['provider_input_tpm_limit', 'provider_input_tpm_limit'], ['provider_rpd_limit', 'provider_rpd_limit']]) {
      const quota = makeQuota({ allowed: false, reason });
      const { orchestrator, generateGuidance } = makeOrchestrator({ quota });
      const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: `${reason}-request-001`, scenario: scenarios.askAi });
      expect(result).toMatchObject({ mode: 'rule_based', fallbackReason: expectedFallback });
      expect(generateGuidance).not.toHaveBeenCalled();
    }
  });

  it('falls back without provider dispatch for exhausted or duplicate quota and quota database failure', async () => {
    for (const quota of [makeQuota({ allowed: false }), makeQuota({ allowed: false, reason: 'duplicate_request' })]) {
      const { orchestrator, generateGuidance } = makeOrchestrator({ quota });
      const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: 'denied-req-0001', scenario: scenarios.askAi });
      expect(result.mode).toBe('rule_based');
      expect(generateGuidance).not.toHaveBeenCalled();
    }
    const quota = makeQuota();
    quota.reserve.mockRejectedValue(new Error('database outage detail'));
    const { orchestrator, generateGuidance } = makeOrchestrator({ quota });
    const result = await orchestrator.generate({ userId: 'synthetic-user', requestId: 'storage-fail-001', scenario: scenarios.askAi });
    expect(result).toMatchObject({ mode: 'rule_based', fallbackReason: 'quota_unavailable' });
    expect(JSON.stringify(result)).not.toContain('database outage detail');
    expect(generateGuidance).not.toHaveBeenCalled();
  });

  it('uses safe rule guidance after provider failures or invalid structured responses without retrying', async () => {
    const providerFailure = makeOrchestrator({ providerError: Object.assign(new Error('secret provider detail'), { code: 'provider_unavailable' }) });
    const failed = await providerFailure.orchestrator.generate({ userId: 'synthetic-user', requestId: 'provider-fail-01', scenario: scenarios.askAi });
    expect(failed).toMatchObject({ mode: 'rule_based', fallbackReason: 'provider_failure' });
    expect(providerFailure.generateGuidance).toHaveBeenCalledOnce();
    expect(JSON.stringify(failed)).not.toContain('secret provider detail');

    const invalid = makeOrchestrator({ response: { tips: ['Spend ₹500 now.'], caution: 'Safe.' } });
    const invalidResult = await invalid.orchestrator.generate({ userId: 'synthetic-user', requestId: 'invalid-output-01', scenario: scenarios.askAi });
    expect(invalidResult).toMatchObject({ mode: 'rule_based', fallbackReason: 'invalid_provider_response' });
    expect(invalid.generateGuidance).toHaveBeenCalledOnce();
  });

  it('rejects real or free-text scenarios before quota lookup or provider access', async () => {
    const quota = makeQuota();
    const { orchestrator, generateGuidance } = makeOrchestrator({ quota });
    await expect(orchestrator.generate({ userId: 'synthetic-user', requestId: 'private-text-001',
      scenario: { ...scenarios.askAi, question: 'What did I spend at a particular store?' } })).rejects.toMatchObject({ code: 'invalid_scenario' });
    await expect(orchestrator.generate({ userId: 'synthetic-user', requestId: 'nonfiction-001',
      scenario: { ...scenarios.askAi, fictional: false } })).rejects.toMatchObject({ code: 'invalid_scenario' });
    expect(quota.getEntitlement).not.toHaveBeenCalled();
    expect(generateGuidance).not.toHaveBeenCalled();
  });
});

const testDb = new URL(process.env.MONGO_URI || 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest');
const isolated = process.env.NODE_ENV === 'test' && testDb.pathname === '/rupeeflow_test';
describe.skipIf(!isolated)('quota-protected duplicate provider dispatch', () => {
  let user;
  const quotaDate = new Date('2025-01-15T00:00:00.000Z');

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') throw new Error('Refusing non-isolated orchestration test database');
    await AiQuota.createIndexes();
    const id = new mongoose.Types.ObjectId();
    user = await User.create({ _id: id, name: 'Mock AI Test', email: `orchestration-${id}@example.test`,
      passwordHash: 'synthetic-test-only' });
  });
  afterAll(async () => {
    if (user) {
      await AiQuota.deleteMany({ scope: 'user', userId: user._id });
      await AiQuota.deleteMany({ scope: 'global', windowStart: quotaDate });
      await User.deleteOne({ _id: user._id });
    }
    await mongoose.disconnect();
  });

  it('dispatches one mocked provider call for concurrent duplicate request IDs', async () => {
    const quotaService = createAiQuotaService(createMongoAiQuotaStore({ globalDailyLimit: 3, globalLimitVerified: true }));
    const generateGuidance = vi.fn(async () => {
      await new Promise(resolve => setTimeout(resolve, 15));
      return validResponse;
    });
    const orchestrator = createAiGuidanceOrchestrator({ quotaService, geminiService: { generateGuidance }, clock: () => frozenNow });
    const results = await Promise.all(Array.from({ length: 10 }, () => orchestrator.generate({
      userId: user.id, requestId: 'same-concurrent-request-001', scenario: scenarios.askAi,
    })));
    expect(generateGuidance).toHaveBeenCalledOnce();
    expect(results.filter(result => result.mode === 'ai')).toHaveLength(1);
    expect(results.filter(result => result.fallbackReason === 'duplicate_request')).toHaveLength(9);
    expect(await AiQuota.findOne({ scope: 'user', userId: user._id, windowStart: quotaDate }).select('used').lean()).toMatchObject({ used: 1 });
  });
});
