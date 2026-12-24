import { z } from 'zod';
import { APPROVED_SCRIPTED_ASSISTANT_CONTEXT, APPROVED_SCRIPTED_QUESTIONS } from './aiConversationScripts.js';

export const GEMINI_MODEL_ID = 'gemini-3.5-flash-lite';
export const GEMINI_MAX_OUTPUT_TOKENS = 160;
export const GEMINI_TIMEOUT_MS = 8000;

const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_ID}:generateContent`;
const MAX_RESPONSE_BYTES = 32 * 1024;
const TOOLS = ['askAi', 'spendingInsights', 'budgetPlanner', 'purchaseAssistant', 'savingsPlanner', 'monthlyReview'];
const SAFE_CATEGORIES = ['food', 'housing', 'transport', 'utilities', 'shopping', 'education', 'health', 'other'];
const paise = z.number().int().safe();
const nonNegativePaise = paise.min(0);
const historyPaise = z.number().int().min(-Math.floor(Number.MAX_SAFE_INTEGER / 3)).max(Math.floor(Number.MAX_SAFE_INTEGER / 3));
const alternativeScenario = z.object({
  incomePaise: nonNegativePaise.optional(),
  expensesPaise: nonNegativePaise.optional(),
  remainingPaise: paise.optional(),
  upcomingExpensesPaise: nonNegativePaise.optional(),
  monthlyLimitPaise: nonNegativePaise.optional(),
  plannedPurchasePaise: nonNegativePaise.optional(),
  savingsTargetPaise: nonNegativePaise.optional(),
  months: z.number().int().min(1).max(120).optional(),
}).strict().superRefine((value, ctx) => {
  if (Object.keys(value).length === 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'An alternative scenario value is required' });
});
const whatIfComparisonSchema = z.object({
  baselineRemainingPaise: paise,
  alternativeRemainingPaise: paise,
  deltaRemainingPaise: paise,
  baselineAvailablePaise: paise,
  alternativeAvailablePaise: paise,
  deltaAvailablePaise: paise,
}).strict();

// Deliberately excludes names, account IDs, raw transaction rows, notes and free text.
export const geminiScenarioSchema = z.object({
  fictional: z.literal(true),
  tool: z.enum(TOOLS),
  period: z.enum(['month_to_date', 'recent_months', 'planned_purchase', 'savings_goal']),
  incomePaise: nonNegativePaise.optional(),
  expensesPaise: nonNegativePaise.optional(),
  remainingPaise: paise.optional(),
  upcomingExpensesPaise: nonNegativePaise.optional(),
  monthlyLimitPaise: nonNegativePaise.optional(),
  plannedPurchasePaise: nonNegativePaise.optional(),
  savingsTargetPaise: nonNegativePaise.optional(),
  months: z.number().int().min(1).max(120).optional(),
  averageMonthlySurplusPaise: historyPaise.optional(),
  previousIncomePaise: nonNegativePaise.optional(),
  previousExpensesPaise: nonNegativePaise.optional(),
  categoryBreakdown: z.array(z.object({
    category: z.enum(SAFE_CATEGORIES),
    expensePaise: nonNegativePaise,
    previousExpensePaise: nonNegativePaise.optional(),
  }).strict()).max(8).optional(),
  whatIf: alternativeScenario.optional(),
  whatIfComparison: whatIfComparisonSchema.optional(),
}).strict().superRefine((scenario, ctx) => {
  if (Object.keys(scenario).length <= 2) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'At least one recorded or planned value is required' });
  if (scenario.tool === 'savingsPlanner' && (scenario.savingsTargetPaise === undefined || scenario.months === undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Savings target and timeline are required' });
  }
  if (scenario.tool === 'budgetPlanner' && scenario.monthlyLimitPaise === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Monthly budget limit is required' });
  }
  if (scenario.tool === 'purchaseAssistant' && scenario.plannedPurchasePaise === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Planned purchase amount is required' });
  }
  if (scenario.tool === 'spendingInsights' && scenario.categoryBreakdown === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Fictional category breakdown is required' });
  }
  if (scenario.tool === 'spendingInsights' && scenario.categoryBreakdown) {
    const total = scenario.categoryBreakdown.reduce((sum, item) => sum + BigInt(item.expensePaise), 0n);
    if (total !== BigInt(scenario.expensesPaise ?? 0)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Category totals must match expenses' });
  }
});

const outputText = z.string().trim().min(1).max(240).refine(value =>
  !/[\d₹$€£]|https?:\/\/|www\./i.test(value), 'Generated text must not contain financial amounts, numbers or links');
export const geminiGuidanceSchema = z.object({
  tips: z.array(outputText).min(1).max(3),
  caution: outputText,
}).strict();

const conversationText = z.string().trim().min(1).max(240);
const historyText = z.string().trim().min(1).max(768);
const generatedAnswerHistory = historyText.refine(value => {
  try {
    const points = JSON.parse(value);
    return Array.isArray(points) && points.length >= 1 && points.length <= 3 &&
      points.every(point => outputText.safeParse(point).success);
  } catch { return false; }
}, 'Assistant history must contain a validated fictional response');
export const geminiConversationInputSchema = z.object({
  question: conversationText.refine(value => APPROVED_SCRIPTED_QUESTIONS.includes(value), 'Question is not part of an approved fictional script'),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: historyText }).strict()).max(4),
}).strict().superRefine((value, ctx) => {
  value.history.forEach((item, index) => {
    const validUserTurn = item.role === 'user' && conversationText.safeParse(item.content).success &&
      APPROVED_SCRIPTED_QUESTIONS.includes(item.content);
    const validAssistantTurn = item.role === 'assistant' && (APPROVED_SCRIPTED_ASSISTANT_CONTEXT.includes(item.content) ||
      generatedAnswerHistory.safeParse(item.content).success);
    if (!validUserTurn && !validAssistantTurn) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['history', index, 'content'],
      message: 'Conversation history is not part of an approved fictional script' });
  });
});
export const geminiConversationResponseSchema = z.object({
  points: z.array(outputText).min(1).max(3),
  clarification: outputText.optional(),
}).strict();

const RESPONSE_JSON_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    tips: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3 },
    caution: { type: 'string' },
  },
  required: ['tips', 'caution'],
  additionalProperties: false,
});
const CONVERSATION_RESPONSE_JSON_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    points: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3 },
    clarification: { type: 'string' },
  },
  required: ['points'],
  additionalProperties: false,
});

const SYSTEM_INSTRUCTION = 'Give brief, general money guidance for the supplied fictional scenario only. Do not calculate or repeat amounts; backend calculations are authoritative. Return one to three plain-language tips and one caution as JSON. Do not provide investment, tax, credit, legal, guaranteed-return or transaction instructions. Do not include numbers, currency values, URLs or personal data. When a backend-computed what-if comparison is supplied, describe only its direction and uncertainty; do not recalculate it.';
const CONVERSATION_INSTRUCTION = 'You are a concise conversational guide for a fictional money scenario. Understand the current question in light of the short conversation history. Answer the actual question in one to three simple, useful points. Ask one brief clarification only if essential information is missing. Do not calculate, invent or repeat amounts; backend calculations and facts in the fictional scenario are authoritative. Do not provide investment, tax, credit, legal, guaranteed-return or transaction instructions. Return JSON with points and an optional clarification. Omit clarification when it is not needed. Do not include numerals, currency values, URLs or personal data.';

function requestBodyFor(input, plan, conversation = null) {
  if (conversation) {
    const priorTurns = conversation.history.map(item => ({ role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }] }));
    const prompt = JSON.stringify({ fictionalScenario: input, currentQuestion: conversation.question });
    return {
      systemInstruction: { parts: [{ text: CONVERSATION_INSTRUCTION + (plan === 'pro'
        ? ' Explain the supplied what-if comparison when present and give practical trade-offs.'
        : ' Keep the guidance basic and concise.') }] },
      contents: [...priorTurns, { role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
        responseMimeType: 'application/json', responseJsonSchema: CONVERSATION_RESPONSE_JSON_SCHEMA },
    };
  }
  const detailInstruction = plan === 'pro'
    ? ' Provide detailed guidance and compare the supplied fictional what-if options where present.'
    : ' Provide basic guidance only; do not introduce comparisons.';
  const prompt = JSON.stringify({ task: input.tool, scenario: input });
  return {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION + detailInstruction }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
      responseMimeType: 'application/json', responseJsonSchema: RESPONSE_JSON_SCHEMA },
  };
}

// Reserve UTF-8 bytes as an upper-bound estimate for provider input tokens. This
// deliberately overestimates many scripts and is independent of provider calls.
export function estimateGeminiInputTokens(input, { plan = 'free' } = {}) {
  if (plan !== 'free' && plan !== 'pro') throw new GeminiServiceError('invalid_input', 'Membership plan is invalid.');
  const parsedInput = geminiScenarioSchema.safeParse(input);
  if (!parsedInput.success) throw new GeminiServiceError('invalid_input', 'Scenario input is invalid.');
  return new TextEncoder().encode(JSON.stringify(requestBodyFor(parsedInput.data, plan))).length;
}

export function estimateGeminiConversationInputTokens(input, conversation, { plan = 'free' } = {}) {
  if (plan !== 'free' && plan !== 'pro') throw new GeminiServiceError('invalid_input', 'Membership plan is invalid.');
  const parsedInput = geminiScenarioSchema.safeParse(input);
  const parsedConversation = geminiConversationInputSchema.safeParse(conversation);
  if (!parsedInput.success || !parsedConversation.success) throw new GeminiServiceError('invalid_input', 'Conversation input is invalid.');
  return new TextEncoder().encode(JSON.stringify(requestBodyFor(parsedInput.data, plan, parsedConversation.data))).length;
}

export class GeminiServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GeminiServiceError';
    this.code = code;
  }
}

function safeResponseText(payload, schema = geminiGuidanceSchema) {
  const candidate = payload?.candidates?.[0];
  if (!candidate || candidate.finishReason !== 'STOP') throw new GeminiServiceError('invalid_response', 'Gemini returned no complete guidance.');
  const text = candidate.content?.parts?.map(part => typeof part?.text === 'string' ? part.text : '').join('').trim();
  if (!text || text.length > 8000) throw new GeminiServiceError('invalid_response', 'Gemini returned an invalid response.');
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new GeminiServiceError('invalid_response', 'Gemini returned an invalid response.'); }
  const result = schema.safeParse(parsed);
  if (!result.success) throw new GeminiServiceError('invalid_response', 'Gemini returned an invalid response.');
  return result.data;
}

export function createGeminiService({ apiKey = process.env.GEMINI_API_KEY, fetchImpl = fetch, timeoutMs = GEMINI_TIMEOUT_MS } = {}) {
  return {
    async generateGuidance(input, { plan = 'free' } = {}) {
      if (plan !== 'free' && plan !== 'pro') throw new GeminiServiceError('invalid_input', 'Membership plan is invalid.');
      const parsedInput = geminiScenarioSchema.safeParse(input);
      if (!parsedInput.success) throw new GeminiServiceError('invalid_input', 'Scenario input is invalid.');
      const key = typeof apiKey === 'string' ? apiKey.trim() : '';
      if (!key) throw new GeminiServiceError('not_configured', 'Gemini Free API is not configured.');

      const result = await requestProvider({ apiKey: key, fetchImpl, timeoutMs,
        body: requestBodyFor(parsedInput.data, plan), schema: geminiGuidanceSchema });
      return { ...result, provider: 'gemini', model: GEMINI_MODEL_ID };
    },
    async generateConversation(input, { plan = 'free', question, history = [] } = {}) {
      if (plan !== 'free' && plan !== 'pro') throw new GeminiServiceError('invalid_input', 'Membership plan is invalid.');
      const parsedInput = geminiScenarioSchema.safeParse(input);
      const parsedConversation = geminiConversationInputSchema.safeParse({ question, history });
      if (!parsedInput.success || !parsedConversation.success) throw new GeminiServiceError('invalid_input', 'Conversation input is invalid.');
      const key = typeof apiKey === 'string' ? apiKey.trim() : '';
      if (!key) throw new GeminiServiceError('not_configured', 'Gemini Free API is not configured.');
      const result = await requestProvider({ apiKey: key, fetchImpl, timeoutMs,
        body: requestBodyFor(parsedInput.data, plan, parsedConversation.data), schema: geminiConversationResponseSchema });
      return { ...result, provider: 'gemini', model: GEMINI_MODEL_ID };
    },
  };
}

async function requestProvider({ apiKey, fetchImpl, timeoutMs, body, schema }) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          signal: controller.signal,
          body: JSON.stringify(body),
        });
        if (response.status === 429) throw new GeminiServiceError('rate_limited', 'Gemini Free API rate limit reached. Use rule-based guidance instead.');
        if (!response.ok) throw new GeminiServiceError('provider_unavailable', 'Gemini Free API is unavailable. Use rule-based guidance instead.');
        const length = Number(response.headers?.get?.('content-length') || 0);
        if (length > MAX_RESPONSE_BYTES) throw new GeminiServiceError('invalid_response', 'Gemini returned an oversized response.');
        const text = await response.text();
        if (text.length > MAX_RESPONSE_BYTES) throw new GeminiServiceError('invalid_response', 'Gemini returned an oversized response.');
        let payload;
        try { payload = JSON.parse(text); } catch { throw new GeminiServiceError('invalid_response', 'Gemini returned an invalid response.'); }
        return safeResponseText(payload, schema);
      } catch (error) {
        if (error instanceof GeminiServiceError) throw error;
        if (controller.signal.aborted) throw new GeminiServiceError('timeout', 'Gemini Free API timed out. Use rule-based guidance instead.');
        throw new GeminiServiceError('provider_unavailable', 'Gemini Free API is temporarily unavailable. Use rule-based guidance instead.');
      } finally {
        clearTimeout(timeout);
      }
}
