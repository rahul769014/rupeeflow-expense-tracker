import { randomBytes, randomUUID } from 'node:crypto';
import { detectMoneyGuideIntent } from './moneyGuideIntent.js';
import { paiseToRupeeString } from '../utils/money.js';
import { aiConversationStartSchema, aiConversationTurnSchema } from '../validators/aiConversationValidator.js';
import {
  AI_CONVERSATION_SCRIPTS, CANONICAL_ASSISTANT_CONTEXT, CANONICAL_CONVERSATION_QUESTIONS,
  CANONICAL_FOLLOWUP_QUESTION,
} from './aiConversationScripts.js';

const SESSION_TTL_MS = 15 * 60 * 1000;
const MAX_SESSIONS = 100;
const MAX_TURNS = 10;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE = /(?:\+?91[\s().-]*)?[6-9](?:[\s().-]*\d){9}\b/;
const LONG_IDENTIFIER = /\b\d(?:[\s-]*\d){12,18}\b/;
const PERSONAL_FINANCIAL_TERMS = /\b(?:aadhaar|pan card|bank account|account number|debit card|credit card|card number|upi id|ifsc|my salary|my income records|my transactions|my bank|my account)\b/i;

export function isInternalAiConversationEnabled(environment = process.env, remoteAddress = '') {
  const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress);
  return environment.NODE_ENV === 'development' && environment.MONEY_GUIDE_CHAT_INTERNAL_ENABLED === 'true' && loopback;
}

export class AiConversationError extends Error {
  constructor(code, message) { super(message); this.name = 'AiConversationError'; this.code = code; }
}

function containsPersonalData(question) {
  return EMAIL.test(question) || PHONE.test(question) || LONG_IDENTIFIER.test(question) ||
    PERSONAL_FINANCIAL_TERMS.test(question);
}
function isContextualFollowup(question) {
  return /^(?:why\b|how so\b|what does that mean\b|what about it\b|tell me more\b|can you explain\b|and then\b|what should i do next\b|(?:what|how) about (?:the )?(?:more expensive|expensive|cheaper|higher-cost|lower-cost|other|first|second) (?:option|one)\b)/i
    .test(question.trim());
}
function scenarioForIntent(base, intent) {
  const scenario = { ...base, tool: intent.tool, period: 'month_to_date' };
  for (const key of ['remainingPaise', 'whatIf', 'plannedPurchasePaise', 'monthlyLimitPaise', 'savingsTargetPaise', 'months']) delete scenario[key];
  if (intent.tool === 'purchaseAssistant') {
    scenario.period = 'planned_purchase';
    scenario.plannedPurchasePaise = intent.amountPaise;
    if (intent.comparisonAmountPaise !== undefined) scenario.whatIf = { plannedPurchasePaise: intent.comparisonAmountPaise };
  } else if (intent.tool === 'spendingInsights' && !scenario.categoryBreakdown) {
    scenario.categoryBreakdown = AI_CONVERSATION_SCRIPTS['student-monthly-review'].scenario.categoryBreakdown;
  } else if (intent.tool === 'budgetPlanner') {
    scenario.monthlyLimitPaise = intent.amountPaise;
  } else if (intent.tool === 'savingsPlanner') {
    scenario.period = 'savings_goal';
    scenario.savingsTargetPaise = intent.amountPaise;
    scenario.months = intent.months;
  }
  return scenario;
}
function intentFromScript(scenario) {
  const tool = scenario.tool;
  const amountPaise = tool === 'purchaseAssistant' ? scenario.plannedPurchasePaise
    : tool === 'budgetPlanner' ? scenario.monthlyLimitPaise : tool === 'savingsPlanner' ? scenario.savingsTargetPaise : undefined;
  return { status: 'recognized', intent: tool, tool,
    ...(amountPaise === undefined ? {} : { amountPaise }),
    ...(tool === 'purchaseAssistant' && scenario.whatIf?.plannedPurchasePaise !== undefined
      ? { comparisonAmountPaise: scenario.whatIf.plannedPurchasePaise } : {}),
    ...(tool === 'savingsPlanner' ? { months: scenario.months } : {}) };
}
function focusedPurchasePoints(result, question) {
  const focus = optionFocus(question);
  const comparison = result.facts?.find(fact => fact.key === 'purchaseComparison')?.value;
  if (!focus || !comparison) return null;
  const { primaryPurchasePaise, alternativePurchasePaise, primaryAfterPurchasePaise, alternativeAfterPurchasePaise } = comparison;
  if (![primaryPurchasePaise, alternativePurchasePaise, primaryAfterPurchasePaise, alternativeAfterPurchasePaise].every(Number.isSafeInteger)) return null;
  const useAlternative = focus === 'second' ||
    (['more expensive', 'expensive', 'higher-cost'].includes(focus) && alternativePurchasePaise > primaryPurchasePaise) ||
    (['cheaper', 'lower-cost'].includes(focus) && alternativePurchasePaise < primaryPurchasePaise);
  const remaining = useAlternative ? alternativeAfterPurchasePaise : primaryAfterPurchasePaise;
  return ['This option leaves an estimated ₹' + paiseToRupeeString(remaining) + ' after recorded upcoming expenses.',
    'Check essential costs and your emergency buffer before deciding.'];
}
function focusedSavingsTimelinePoints(result) {
  const plan = result.facts?.find(fact => fact.key === 'savingsPlan')?.value;
  if (!Number.isSafeInteger(plan?.targetPaise) || !Number.isSafeInteger(plan?.averageMonthlySurplusPaise) ||
      plan.targetPaise <= 0 || plan.averageMonthlySurplusPaise <= 0) {
    return ['The recent recorded pace does not support a reliable timeline.',
      'Review essential costs and choose a timeline once a positive monthly remainder is recorded.'];
  }
  const months = Number((BigInt(plan.targetPaise) + BigInt(plan.averageMonthlySurplusPaise) - 1n) / BigInt(plan.averageMonthlySurplusPaise));
  return [`At the recent recorded pace, the fictional target would take about ${months} whole months.`,
    'This estimate assumes the same monthly remainder and excludes interest or future changes.'];
}
function titleFor(toolKey) {
  return ({ purchaseAssistant: 'Purchase decision', spendingInsights: 'Spending habits',
    monthlyReview: 'Monthly review', budgetPlanner: 'Budget planning', savingsPlanner: 'Savings plan' })[toolKey] || 'Money Guide chat';
}
function assistantMessage(result, createdAt) {
  const points = Array.isArray(result.points) ? result.points.slice(0, 3)
    : Array.isArray(result.tips) ? result.tips.slice(0, 3)
      : Array.isArray(result.recommendations) ? result.recommendations.slice(0, 3) : [];
  const content = [result.summary, ...points, result.clarification].filter(Boolean).join('\n').slice(0, 1200) || 'Guidance is available.';
  return { role: 'assistant', content, mode: result.mode || 'rule_based',
    ...(result.title ? { title: result.title } : {}), ...(result.summary ? { summary: result.summary } : {}),
    points, ...(Array.isArray(result.facts) ? { facts: result.facts } : {}),
    ...(Array.isArray(result.assumptions) ? { assumptions: result.assumptions.slice(0, 6) } : {}),
    ...(result.clarification ? { clarification: result.clarification } : {}),
    ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}), createdAt };
}
function issueNextToken(session, lastIntent, now) {
  session.turnCount += 1;
  session.lastIntent = lastIntent || null;
  session.expiresAt = now + SESSION_TTL_MS;
  if (session.turnCount >= MAX_TURNS) {
    session.turnToken = null;
    return null;
  }
  session.turnToken = randomBytes(32).toString('base64url');
  session.requestId = randomUUID();
  return session.turnToken;
}
function optionFocus(question) {
  const match = question.trim().match(/^(?:what|how) about (?:the )?(more expensive|expensive|cheaper|higher-cost|lower-cost|other|first|second) (?:option|one)\b/i);
  return match?.[1]?.toLowerCase() || null;
}
function classificationFor(question, previousIntent) {
  let result = detectMoneyGuideIntent(question);
  if (result.status === 'clarification' && result.reason === 'unsupported_question' && optionFocus(question) === 'other') {
    return { status: 'clarification', clarifyingQuestion: 'Do you mean the first or second purchase option?' };
  }
  if (result.status === 'clarification' && result.reason === 'unsupported_question' && optionFocus(question) &&
      (previousIntent?.tool !== 'purchaseAssistant' || previousIntent.comparisonAmountPaise === undefined)) {
    return { status: 'clarification', clarifyingQuestion: 'Please give both purchase prices so I can compare the options.' };
  }
  if (result.status === 'clarification' && result.reason === 'unsupported_question' &&
      previousIntent && isContextualFollowup(question) && !/\d|₹|\b(?:rs|inr)\b/i.test(question)) {
    return { ...previousIntent, status: 'recognized', contextualFollowup: true };
  }
  return result;
}

export function createAiConversationService({ orchestrator, historyStore, clock = () => Date.now() } = {}) {
  if (typeof orchestrator?.generate !== 'function') throw new Error('AI conversation orchestration is required');
  if (!historyStore || ['create', 'loadForResume', 'list', 'appendTurn', 'deleteOne', 'deleteAll']
    .some(method => typeof historyStore[method] !== 'function')) throw new Error('Persistent Money Guide history is required');
  const sessions = new Map();

  function pruneSessions(now) {
    for (const [token, session] of sessions) if (session.expiresAt <= now) sessions.delete(token);
    if (sessions.size >= MAX_SESSIONS) throw new AiConversationError('capacity', 'Fictional chat sessions are temporarily full.');
  }

  function makeSession(userId, conversation, now) {
    const token = randomBytes(32).toString('base64url');
  const turnToken = (conversation.turnCount ?? 0) < MAX_TURNS ? randomBytes(32).toString('base64url') : null;
    const session = { userId: String(userId), conversationId: conversation.id, scriptId: conversation.scriptId,
      scriptTurnIndex: conversation.scriptTurnIndex ?? 0, turnCount: conversation.turnCount ?? 0,
      history: conversation.contextHistory || [], lastIntent: conversation.lastIntent || null, turnToken, requestId: randomUUID(),
      completed: new Map(), pending: null, expiresAt: now + SESSION_TTL_MS };
    sessions.set(token, session);
    return { sessionToken: token, turnToken };
  }

  async function persistLocalReply(session, turnToken, { clarification, question, omitQuestion = false }) {
    const now = clock();
    const script = AI_CONVERSATION_SCRIPTS[session.scriptId];
    const nextScriptedTurn = script.turns[session.scriptTurnIndex] || null;
    const response = { conversationId: session.conversationId, scriptId: session.scriptId,
      mode: 'clarification', points: [], clarification,
      ...(omitQuestion ? { questionRedacted: true } : {}),
      ...(nextScriptedTurn ? { nextScriptedTurn } : {}) };
    const assistant = assistantMessage(response, new Date(now));
    const userMessage = { role: 'user', content: omitQuestion ? 'Question hidden for privacy.' : question,
      scripted: false, createdAt: new Date(now) };
    await historyStore.appendTurn(session.userId, session.conversationId, {
      expectedTurnCount: session.turnCount, userMessage, assistantMessage: assistant,
      contextHistory: session.history, scriptTurnIndex: session.scriptTurnIndex, lastIntent: session.lastIntent,
    });
    const nextTurnToken = issueNextToken(session, session.lastIntent, now);
    if (nextTurnToken) response.nextTurn = { turnToken: nextTurnToken };
    session.completed.set(turnToken, response);
    return response;
  }

  return {
    async startSession(userId, request) {
      const parsed = aiConversationStartSchema.safeParse(request);
      if (!parsed.success) throw new AiConversationError('invalid_request', 'Fictional chat request is invalid.');
      const now = clock();
      pruneSessions(now);
      const scriptId = parsed.data.scriptId;
      const script = AI_CONVERSATION_SCRIPTS[scriptId];
      const record = await historyStore.create(userId, { scriptId, title: script.title });
      const tokens = makeSession(userId, { ...record, scriptTurnIndex: 0, turnCount: 0, contextHistory: [] }, now);
      return { conversationId: record.id, scriptId, title: script.title, description: script.description,
        scriptedTurn: script.turns[0], ...tokens };
    },

    async listConversations(userId, query) { return historyStore.list(userId, query); },

    async resumeSession(userId, conversationId) {
      const now = clock();
      pruneSessions(now);
      const record = await historyStore.loadForResume(userId, conversationId);
      const script = AI_CONVERSATION_SCRIPTS[record.scriptId];
      const tokens = makeSession(userId, record, now);
      return { conversationId: record.id, scriptId: record.scriptId, title: record.title,
        messages: record.messages, scriptedTurn: script.turns[record.scriptTurnIndex] || null, ...tokens };
    },

    async deleteConversation(userId, conversationId) {
      const result = await historyStore.deleteOne(userId, conversationId);
      for (const [token, session] of sessions) if (session.userId === String(userId) && session.conversationId === conversationId) sessions.delete(token);
      return result;
    },

    async deleteAllConversations(userId) {
      const result = await historyStore.deleteAll(userId);
      for (const [token, session] of sessions) if (session.userId === String(userId)) sessions.delete(token);
      return result;
    },

    async sendTurn(userId, request) {
      const parsed = aiConversationTurnSchema.safeParse(request);
      if (!parsed.success) throw new AiConversationError('invalid_request', 'Fictional chat request is invalid.');
      const { sessionToken, turnToken, question, scriptedTurnId } = parsed.data;
      const session = sessions.get(sessionToken);
      if (!session || session.expiresAt <= clock()) throw new AiConversationError('expired', 'This fictional chat session expired. Start again.');
      if (session.userId !== String(userId)) throw new AiConversationError('forbidden', 'This fictional chat session is unavailable.');
      const cached = session.completed.get(turnToken);
      if (cached) return cached;
      if (session.pending?.turnToken === turnToken) return session.pending.promise;
      if (session.turnToken !== turnToken) throw new AiConversationError('out_of_order', 'Continue the fictional conversation in order.');
      if (session.turnCount >= MAX_TURNS) throw new AiConversationError('capacity', 'This chat reached its turn limit. Start a new conversation.');

      const pending = (async () => {
        const saved = await historyStore.loadForResume(userId, session.conversationId);
        if (saved.turnCount !== session.turnCount) throw new AiConversationError('out_of_order', 'This conversation changed in another session. Reopen it to continue.');

        const script = AI_CONVERSATION_SCRIPTS[session.scriptId];
        const isScriptedTurn = scriptedTurnId !== undefined;
        const scriptedTurn = isScriptedTurn ? script.turns[session.scriptTurnIndex] : null;
        if (isScriptedTurn && (!scriptedTurn || scriptedTurn.id !== scriptedTurnId)) {
          throw new AiConversationError('out_of_order', 'Choose the next question in this fictional conversation.');
        }

        if (!isScriptedTurn && containsPersonalData(question)) {
          return persistLocalReply(session, turnToken, { question, omitQuestion: true,
            clarification: 'Please keep this conversation about the fictional student. Remove names, contact details, account numbers and personal financial records.' });
        }

        const isSavingsTimelineSuggestion = !isScriptedTurn && session.scriptId === 'savings-planning' &&
          question.trim().toLowerCase() === 'how long might the savings goal take?';
        const classification = isScriptedTurn ? null : isSavingsTimelineSuggestion
          ? { ...intentFromScript(script.scenario), contextualFollowup: true }
          : classificationFor(question, session.lastIntent);
        if (classification && classification.status !== 'recognized') {
          return persistLocalReply(session, turnToken, { question, clarification: classification.clarifyingQuestion });
        }

        const tool = isScriptedTurn ? script.scenario.tool : classification.tool;
        const toolKey = tool === 'monthlyReview' ? 'monthlyReview' : tool;
        const canonicalQuestion = isScriptedTurn ? scriptedTurn.question
          : classification.contextualFollowup ? CANONICAL_FOLLOWUP_QUESTION : CANONICAL_CONVERSATION_QUESTIONS[toolKey];
        const nextIntent = isScriptedTurn ? intentFromScript(script.scenario)
          : { status: 'recognized', intent: classification.intent, tool: classification.tool,
            ...(classification.amountPaise === undefined ? {} : { amountPaise: classification.amountPaise }),
            ...(classification.comparisonAmountPaise === undefined ? {} : { comparisonAmountPaise: classification.comparisonAmountPaise }),
            ...(classification.months === undefined ? {} : { months: classification.months }) };
        const scenario = isScriptedTurn || isSavingsTimelineSuggestion ? script.scenario : scenarioForIntent(script.scenario, nextIntent);
        const requestId = session.requestId;
        const conversation = { question: canonicalQuestion, history: session.history.slice(-4) };
        const result = await orchestrator.generate({ userId, requestId, scenario, conversation,
          useScriptScenario: isScriptedTurn, ruleBasedOnly: !isScriptedTurn });
        const focused = isSavingsTimelineSuggestion ? focusedSavingsTimelinePoints(result)
          : classification?.contextualFollowup ? focusedPurchasePoints(result, question) : null;
        const answer = focused || (Array.isArray(result.points) ? result.points
          : Array.isArray(result.tips) ? result.tips : Array.isArray(result.recommendations) ? result.recommendations : []);
        const nextScriptTurnIndex = session.scriptTurnIndex + (isScriptedTurn ? 1 : 0);
        const nextScriptedTurn = script.turns[nextScriptTurnIndex] || null;
        const response = { conversationId: session.conversationId, scriptId: session.scriptId, mode: result.mode, points: answer,
          ...(nextScriptedTurn ? { nextScriptedTurn } : {}),
          ...(result.title ? { title: result.title } : {}), ...(result.summary ? { summary: result.summary } : {}),
          ...(result.facts ? { facts: result.facts } : {}), ...(result.assumptions ? { assumptions: result.assumptions } : {}),
          ...(result.clarification ? { clarification: result.clarification } : {}),
          ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}),
          ...(result.quota ? { quota: result.quota } : {}) };
        const assistantContext = result.mode === 'ai' && Array.isArray(result.points)
          ? JSON.stringify(result.points) : CANONICAL_ASSISTANT_CONTEXT[toolKey];
        const nextHistory = [...session.history, { role: 'user', content: canonicalQuestion },
          { role: 'assistant', content: assistantContext.length <= 768 ? assistantContext : CANONICAL_ASSISTANT_CONTEXT[toolKey] }].slice(-4);
        const now = new Date(clock());
        const userMessage = { role: 'user', content: isScriptedTurn ? canonicalQuestion : question,
          scripted: isScriptedTurn, createdAt: now };
        const savedAssistant = assistantMessage({ ...result, points: answer }, now);
        await historyStore.appendTurn(userId, session.conversationId, {
          expectedTurnCount: session.turnCount, userMessage, assistantMessage: savedAssistant,
          contextHistory: nextHistory, scriptTurnIndex: nextScriptTurnIndex, lastIntent: nextIntent,
        });
        session.history = nextHistory;
        session.scriptTurnIndex = nextScriptTurnIndex;
        const nextTurnToken = issueNextToken(session, nextIntent, now.getTime());
        if (nextTurnToken) response.nextTurn = { turnToken: nextTurnToken };
        session.completed.set(turnToken, response);
        return response;
      })();
      session.pending = { turnToken, promise: pending };
      try { return await pending; }
      finally { if (session.pending?.turnToken === turnToken) session.pending = null; }
    },
  };
}
