import { calculateMoneyGuideMetrics, planBudget, assessPurchase, planSavings, subtractPaise } from './moneyGuideCalculations.js';
import { createRuleBasedGuidance } from './moneyGuideRules.js';
import { estimateGeminiConversationInputTokens, estimateGeminiInputTokens, geminiConversationInputSchema,
  geminiConversationResponseSchema, geminiGuidanceSchema, geminiScenarioSchema } from './geminiService.js';
import { paiseToRupeeString } from '../utils/money.js';
import { AI_CONVERSATION_PROVIDER_SCENARIO, AI_CONVERSATION_SCRIPTS } from './aiConversationScripts.js';

const BASE_CATEGORIES = Object.freeze({
  food: 'Food & Dining', housing: 'Housing', transport: 'Transportation', utilities: 'Utilities',
  shopping: 'Shopping', education: 'Education', health: 'Health', other: 'Other',
});

export class AiGuidanceInputError extends Error {
  constructor(code) { super('Fictional AI guidance scenario is invalid.'); this.name = 'AiGuidanceInputError'; this.code = code; }
}

function groupedTotals(income = 0, expenses = 0) {
  return [
    ...(income ? [{ _id: 'income', totalPaise: income, count: 1 }] : []),
    ...(expenses ? [{ _id: 'expense', totalPaise: expenses, count: 1 }] : []),
  ];
}

function historyRows(average, now) {
  if (average === undefined) return [];
  const rows = [];
  for (let offset = 3; offset > 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const month = date.toISOString().slice(0, 7);
    if (average > 0) rows.push({ _id: { month, type: 'income' }, totalPaise: average, count: 1 });
    else rows.push({ _id: { month, type: 'expense' }, totalPaise: Math.abs(average), count: 1 });
  }
  return rows;
}

function normalizedScenario(input) {
  const incomePaise = input.incomePaise ?? 0;
  const expensesPaise = input.expensesPaise ?? 0;
  return { ...input, incomePaise, expensesPaise, remainingPaise: subtractPaise(incomePaise, expensesPaise) };
}

function syntheticMetrics(scenario, now) {
  const current = groupedTotals(scenario.incomePaise, scenario.expensesPaise);
  const previous = groupedTotals(scenario.previousIncomePaise, scenario.previousExpensesPaise);
  const categoryRows = (scenario.categoryBreakdown || []).map((item, index) => ({
    _id: `${item.category}-${index}`, name: BASE_CATEGORIES[item.category], slug: item.category,
    totalPaise: item.expensePaise, count: item.expensePaise ? 1 : 0,
  }));
  const previousCategories = (scenario.categoryBreakdown || []).filter(item => item.previousExpensePaise !== undefined)
    .map((item, index) => ({ _id: `${item.category}-${index}`, name: BASE_CATEGORIES[item.category],
      totalPaise: item.previousExpensePaise }));
  const upcomingExpenses = scenario.upcomingExpensesPaise
    ? [{ _id: 'upcoming-other', name: 'Other', totalPaise: scenario.upcomingExpensesPaise, count: 1 }] : [];
  return calculateMoneyGuideMetrics({ asOfToday: current, currentMonth: current, previousMonth: previous,
    currentCategories: categoryRows, previousCategories, upcomingExpenses,
    history: historyRows(scenario.averageMonthlySurplusPaise, now) }, now);
}

function ruleInput(scenario) {
  const amountPaise = scenario.tool === 'budgetPlanner' ? scenario.monthlyLimitPaise
    : scenario.tool === 'purchaseAssistant' ? scenario.plannedPurchasePaise
      : scenario.tool === 'savingsPlanner' ? scenario.savingsTargetPaise : undefined;
  return { ...(amountPaise === undefined ? {} : { amountPaise }),
    ...(scenario.tool === 'purchaseAssistant' && scenario.whatIf?.plannedPurchasePaise !== undefined
      ? { comparisonAmountPaise: scenario.whatIf.plannedPurchasePaise } : {}),
    ...(scenario.months === undefined ? {} : { months: scenario.months }) };
}

function outcomeFor(tool, scenario, metrics) {
  if (tool === 'budgetPlanner') {
    const result = planBudget(metrics, scenario.monthlyLimitPaise);
    return { status: result.status, remainingBudgetPaise: result.remainingPaise,
      projectedMonthEndPaise: result.projectedMonthEndPaise };
  }
  if (tool === 'purchaseAssistant') {
    const result = assessPurchase(metrics, scenario.plannedPurchasePaise);
    return { status: result.status, afterPurchasePaise: result.afterPurchasePaise,
      availableAfterUpcomingPaise: result.availableAfterUpcomingPaise };
  }
  if (tool === 'savingsPlanner') {
    const result = planSavings(metrics, scenario.savingsTargetPaise, scenario.months);
    return { status: result.status, requiredMonthlyPaise: result.requiredMonthlyPaise,
      averageMonthlySurplusPaise: result.averageMonthlySurplusPaise };
  }
  return { incomePaise: metrics.currentMonth.incomePaise, expensesPaise: metrics.currentMonth.expensesPaise,
    remainingPaise: metrics.currentMonth.remainingPaise,
    availableAfterUpcomingPaise: metrics.availableAfterUpcomingPaise };
}

function isRelevantWhatIf(tool, alternative) {
  const fields = tool === 'budgetPlanner' ? ['monthlyLimitPaise', 'expensesPaise']
    : tool === 'purchaseAssistant' ? ['plannedPurchasePaise']
      : tool === 'savingsPlanner' ? ['savingsTargetPaise', 'months', 'expensesPaise', 'incomePaise']
        : tool === 'spendingInsights' ? ['expensesPaise'] : ['incomePaise', 'expensesPaise', 'upcomingExpensesPaise'];
  return fields.some(field => alternative[field] !== undefined);
}

function makeComparison(scenario, now) {
  const baselineMetrics = syntheticMetrics(scenario, now);
  if (!scenario.whatIf) return { baselineMetrics, comparison: null, providerComparison: null, alternativeMetrics: null };
  const alternative = normalizedScenario({ ...scenario, ...scenario.whatIf });
  const alternativeMetrics = syntheticMetrics(alternative, now);
  const baselineOutcome = outcomeFor(scenario.tool, scenario, baselineMetrics);
  const alternativeOutcome = outcomeFor(scenario.tool, alternative, alternativeMetrics);
  const purchaseBalancesAvailable = scenario.tool === 'purchaseAssistant' &&
    Number.isSafeInteger(baselineOutcome.afterPurchasePaise) && Number.isSafeInteger(alternativeOutcome.afterPurchasePaise);
  const baselineRemainingPaise = purchaseBalancesAvailable
    ? baselineOutcome.afterPurchasePaise : baselineMetrics.currentMonth.remainingPaise;
  const alternativeRemainingPaise = purchaseBalancesAvailable
    ? alternativeOutcome.afterPurchasePaise : alternativeMetrics.currentMonth.remainingPaise;
  const deltaRemainingPaise = subtractPaise(alternativeRemainingPaise, baselineRemainingPaise);
  const deltaAvailablePaise = subtractPaise(alternativeMetrics.availableAfterUpcomingPaise,
    baselineMetrics.availableAfterUpcomingPaise);
  return {
    baselineMetrics,
    alternativeMetrics,
    providerComparison: {
      baselineRemainingPaise,
      alternativeRemainingPaise,
      deltaRemainingPaise,
      baselineAvailablePaise: baselineMetrics.availableAfterUpcomingPaise,
      alternativeAvailablePaise: alternativeMetrics.availableAfterUpcomingPaise,
      deltaAvailablePaise,
    },
    comparison: {
      label: 'Fictional what-if comparison; calculated by the backend',
      baseline: baselineOutcome,
      alternative: alternativeOutcome,
      delta: {
        remainingPaise: deltaRemainingPaise,
        availablePaise: deltaAvailablePaise,
      },
    },
  };
}

function safeQuota(reservation, entitlement) {
  return reservation ? { plan: reservation.plan, used: reservation.used, limit: reservation.limit,
    remaining: reservation.remaining, timezone: 'UTC' }
    : { plan: entitlement?.plan ?? null, limit: entitlement?.dailyAiResponseLimit ?? null,
      timezone: 'UTC', quotaReserved: false };
}

function conversationFallbackPoints(baseRule, metrics, conversation) {
  const question = conversation?.question?.trim().toLowerCase();
  const top = metrics.currentCategories[0];
  const purchaseFollowup = AI_CONVERSATION_SCRIPTS['purchase-decisions'].turns[1].question.toLowerCase();
  if (question === purchaseFollowup && baseRule.tool === 'purchaseAssistant') {
    return [
      'If the purchase leaves too little for essentials, delay it until those costs are covered.',
      'Compare the lower-cost option with the recorded upcoming bills before deciding.',
      'Keep an emergency buffer aside; the estimate does not include savings outside the records.',
    ];
  }
  if (question === 'why does that matter for the money left this month?' && top) {
    const month = metrics.currentMonth;
    return [
      `${top.name} is the largest recorded spending area at ₹${paiseToRupeeString(top.totalPaise)}.`,
      `That spending is part of ₹${paiseToRupeeString(month.expensesPaise)} spent from ₹${paiseToRupeeString(month.incomePaise)} received, leaving ₹${paiseToRupeeString(month.remainingPaise)} this month.`,
      `Review optional costs in this category if you want to keep more money available, while protecting essential spending.`,
    ];
  }
  return [baseRule.summary, ...(baseRule.recommendations || [])].filter(Boolean);
}

// Provider dispatch is limited to the exact server-owned development scripts.
function isApprovedDevelopmentScript({ scenario, conversation, useScriptScenario }) {
  return process.env.NODE_ENV === 'development' && process.env.MONEY_GUIDE_CHAT_INTERNAL_ENABLED === 'true' &&
    useScriptScenario === true && Boolean(conversation) && Object.values(AI_CONVERSATION_SCRIPTS).some(script =>
      script.scenario === scenario && script.turns.some(turn => turn.question === conversation.question));
}
export function createAiGuidanceOrchestrator({ quotaService, geminiService, clock = () => new Date(),
  allowProviderDispatch = isApprovedDevelopmentScript } = {}) {
  if (typeof quotaService?.reserve !== 'function' || typeof quotaService?.getEntitlement !== 'function' ||
      typeof quotaService?.getProviderDispatchGate !== 'function' || typeof geminiService?.generateGuidance !== 'function') {
    throw new Error('AI guidance orchestration dependencies are required');
  }

  return {
    async generate({ userId, requestId, scenario, conversation = null, useScriptScenario = false, ruleBasedOnly = false }) {
      const parsed = geminiScenarioSchema.safeParse(scenario);
      if (!parsed.success) throw new AiGuidanceInputError('invalid_scenario');
      const parsedConversation = conversation === null ? null : geminiConversationInputSchema.safeParse(conversation);
      if (parsedConversation && !parsedConversation.success) throw new AiGuidanceInputError('invalid_conversation');
      const cleanConversation = parsedConversation?.data ?? null;
      const now = clock();
      const cleanScenario = normalizedScenario(parsed.data);
      let baselineMetrics;
      let comparison;
      let providerComparison;
      try { ({ baselineMetrics, comparison, providerComparison } = makeComparison(cleanScenario, now)); }
      catch { throw new AiGuidanceInputError('unsafe_scenario'); }
      const baseRule = createRuleBasedGuidance(cleanScenario.tool, baselineMetrics, ruleInput(cleanScenario));
      let entitlement;
      try { entitlement = await quotaService.getEntitlement(userId, now); }
      catch {
        return { ...baseRule, mode: 'rule_based', aiConnected: false,
          ...(cleanConversation ? { points: conversationFallbackPoints(baseRule, baselineMetrics, cleanConversation) } : {}),
          fallbackReason: 'quota_unavailable', quota: safeQuota(null, null), whatIfComparison: null };
      }
      const proComparison = entitlement.plan === 'pro' ? comparison : null;
      const fallback = (reason, reservation = null) => ({ ...baseRule, mode: 'rule_based', aiConnected: false,
        ...(cleanConversation ? { points: conversationFallbackPoints(baseRule, baselineMetrics, cleanConversation), clarification: undefined } : {}),
        fallbackReason: reason, quota: safeQuota(reservation, entitlement), whatIfComparison: proComparison });

      if (ruleBasedOnly) return fallback('free_text_is_local_only');
      if (!allowProviderDispatch({ scenario, conversation: cleanConversation, useScriptScenario })) return fallback('provider_scope_disabled');

      if (entitlement.plan === 'pro' && cleanScenario.whatIf && !isRelevantWhatIf(cleanScenario.tool, cleanScenario.whatIf)) {
        return fallback('what_if_required');
      }

      let gate;
      try { gate = await quotaService.getProviderDispatchGate(); }
      catch { return fallback('global_cap_unverified'); }
      if (gate?.enabled !== true || gate?.verified !== true || !Number.isSafeInteger(gate.limit) || gate.limit <= 0) {
        return fallback('global_cap_unverified');
      }

      const providerScenario = { ...cleanScenario };
      delete providerScenario.whatIf;
      delete providerScenario.whatIfComparison;
      if (entitlement.plan === 'pro' && cleanScenario.whatIf) {
        providerScenario.whatIf = { ...cleanScenario.whatIf,
          remainingPaise: subtractPaise(cleanScenario.whatIf.incomePaise ?? cleanScenario.incomePaise,
            cleanScenario.whatIf.expensesPaise ?? cleanScenario.expensesPaise) };
        providerScenario.whatIfComparison = providerComparison;
      }
      const providerInput = cleanConversation
        ? useScriptScenario ? providerScenario : AI_CONVERSATION_PROVIDER_SCENARIO
        : providerScenario;
      const safeInput = geminiScenarioSchema.safeParse(providerInput);
      if (!safeInput.success) return fallback('invalid_scenario');

      let inputTokenReservation;
      try {
        inputTokenReservation = cleanConversation
          ? estimateGeminiConversationInputTokens(safeInput.data, cleanConversation, { plan: entitlement.plan })
          : estimateGeminiInputTokens(safeInput.data, { plan: entitlement.plan });
      }
      catch { return fallback('invalid_scenario'); }

      let reservation;
      try { reservation = await quotaService.reserve(userId, requestId, now, entitlement.plan, inputTokenReservation); }
      catch { return fallback('quota_unavailable'); }
      if (!reservation.allowed) {
        const reason = reservation.reason === 'duplicate_request' ? 'duplicate_request'
          : reservation.reason === 'global_limit' ? 'global_cap_exhausted'
            : reservation.reason === 'provider_rpm_limit' || reservation.reason === 'provider_input_tpm_limit'
              || reservation.reason === 'provider_rpd_limit' ? reservation.reason
              : reservation.reason === 'entitlement_changed' ? 'entitlement_changed' : 'quota_exhausted';
        return fallback(reason, reservation);
      }

      let generated;
      try {
        generated = cleanConversation
          ? await geminiService.generateConversation(safeInput.data, { plan: reservation.plan, ...cleanConversation })
          : await geminiService.generateGuidance(safeInput.data, { plan: reservation.plan });
      }
      catch { return fallback('provider_failure', reservation); }
      const responseSchema = cleanConversation ? geminiConversationResponseSchema : geminiGuidanceSchema;
      const validResponse = responseSchema.safeParse(cleanConversation
        ? { points: generated?.points, ...(generated?.clarification ? { clarification: generated.clarification } : {}) }
        : { tips: generated?.tips, caution: generated?.caution });
      if (!validResponse.success) return fallback('invalid_provider_response', reservation);

      return {
        tool: cleanScenario.tool, mode: 'ai', label: reservation.plan === 'pro' ? 'Detailed AI guidance' : 'Basic AI guidance',
        title: baseRule.title, summary: baseRule.summary, facts: baseRule.facts, assumptions: baseRule.assumptions,
        tips: cleanConversation ? validResponse.data.points : validResponse.data.tips,
        ...(cleanConversation ? { points: validResponse.data.points,
          ...(validResponse.data.clarification ? { clarification: validResponse.data.clarification } : {}) }
          : { caution: validResponse.data.caution }),
        aiConnected: true,
        entitlement: { plan: reservation.plan, advancedGuidance: reservation.plan === 'pro' },
        quota: safeQuota(reservation, entitlement), whatIfComparison: reservation.plan === 'pro' ? comparison : null,
      };
    },
  };
}
