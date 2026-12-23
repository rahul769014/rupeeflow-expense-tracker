import { describe, expect, it, vi } from 'vitest';
import {
  createGeminiService, GEMINI_MAX_OUTPUT_TOKENS, GEMINI_MODEL_ID,
} from '../src/services/geminiService.js';
import { AI_CONVERSATION_VERIFICATION_SCRIPT } from '../src/services/aiConversationScripts.js';

const scenario = {
  fictional: true, tool: 'budgetPlanner', period: 'month_to_date',
  incomePaise: 2500000, expensesPaise: 900000, remainingPaise: 1600000,
  monthlyLimitPaise: 1200000,
};
const generated = {
  tips: ['Look at flexible expenses before setting a lower limit.'],
  caution: 'This suggestion is based only on the supplied records.',
};
const geminiResponse = (content = generated, finishReason = 'STOP') => new Response(JSON.stringify({
  candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(content) }] } }],
}), { status: 200, headers: { 'content-type': 'application/json' } });

describe('Gemini Free API foundation', () => {
  it('sends only allow-listed fictional aggregates to the fixed stable model and validates structured output', async () => {
    const fetchImpl = vi.fn(async () => geminiResponse());
    const service = createGeminiService({ apiKey: 'mock-only-key', fetchImpl });
    const result = await service.generateGuidance(scenario);

    expect(result).toEqual({ ...generated, provider: 'gemini', model: GEMINI_MODEL_ID });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, request] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_ID}:generateContent`);
    expect(request.headers['x-goog-api-key']).toBe('mock-only-key');
    expect(url).not.toContain('key=');
    const body = JSON.parse(request.body);
    expect(body.generationConfig.maxOutputTokens).toBe(GEMINI_MAX_OUTPUT_TOKENS);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.contents[0].parts[0].text).toContain('"incomePaise":2500000');
    expect(body.contents[0].parts[0].text).not.toContain('email');
  });

  it('rejects extra/personal fields before network access and requires a server key', async () => {
    const fetchImpl = vi.fn();
    const service = createGeminiService({ apiKey: '', fetchImpl });
    await expect(service.generateGuidance({ ...scenario, email: 'fictional@example.invalid' }))
      .rejects.toMatchObject({ code: 'invalid_input' });
    const { fictional: _fictional, ...unmarkedScenario } = scenario;
    await expect(service.generateGuidance(unmarkedScenario)).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(service.generateGuidance(scenario)).rejects.toMatchObject({ code: 'not_configured' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects malformed, incomplete and unsupported provider output', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('{bad json', { status: 200 }))
      .mockResolvedValueOnce(geminiResponse({ tips: [], caution: 'No amount.' }))
      .mockResolvedValueOnce(geminiResponse({ tips: ['Spend ₹500 less.'], caution: 'No amount.' }))
      .mockResolvedValueOnce(geminiResponse(generated, 'MAX_TOKENS'));
    const service = createGeminiService({ apiKey: 'mock-only-key', fetchImpl });
    for (let i = 0; i < 4; i += 1) {
      await expect(service.generateGuidance(scenario)).rejects.toMatchObject({ code: 'invalid_response' });
    }
  });

  it('sends fictional scripted questions with bounded follow-up context and validates conversational output', async () => {
    const scenario = { fictional: true, tool: 'spendingInsights', period: 'month_to_date',
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
      categoryBreakdown: [{ category: 'food', expensePaise: 1600000 }, { category: 'housing', expensePaise: 1000000 },
        { category: 'transport', expensePaise: 600000 }] };
    const answer = { points: ['Food is the largest recorded category to review.'],
      clarification: 'Would you like to look at one flexible category?' };
    const fetchImpl = vi.fn(async () => geminiResponse(answer));
    const service = createGeminiService({ apiKey: 'mock-only-key', fetchImpl });
    const result = await service.generateConversation(scenario, { question: 'Why does that matter for the money left this month?',
      history: [{ role: 'user', content: 'For this fictional student, which spending area is largest and worth reviewing first?' },
        { role: 'assistant', content: 'In the fictional example, the earlier response identified food as the largest recorded spending area.' }] });

    expect(result).toMatchObject({ ...answer, provider: 'gemini', model: GEMINI_MODEL_ID });
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.contents).toHaveLength(3);
    expect(body.contents[1].role).toBe('model');
    expect(body.contents[2].parts[0].text).toContain('Why does that matter');
    expect(body.contents[2].parts[0].text).toContain('"fictional":true');
    expect(body.generationConfig.maxOutputTokens).toBe(GEMINI_MAX_OUTPUT_TOKENS);
  });

  it('allows only the two fixed developer-authored fictional verification turns', async () => {
    const firstAnswer = { points: ['The lower-cost option leaves more room after planned bills.',
      'The higher-cost option leaves a smaller cushion after the scheduled bill.'] };
    const secondAnswer = { points: ['The higher-cost choice leaves less room for other planned essentials.',
      'Check upcoming bills and keep an emergency buffer before deciding.'] };
    const fetchImpl = vi.fn().mockResolvedValueOnce(geminiResponse(firstAnswer)).mockResolvedValueOnce(geminiResponse(secondAnswer));
    const service = createGeminiService({ apiKey: 'mock-only-key', fetchImpl });
    const { turns, scenario } = AI_CONVERSATION_VERIFICATION_SCRIPT;
    const first = await service.generateConversation(scenario, { plan: 'pro', question: turns[0].question, history: [] });
    const actualFirstAnswer = JSON.stringify(first.points);
    await service.generateConversation(scenario, { plan: 'pro', question: turns[1].question,
      history: [{ role: 'user', content: turns[0].question }, { role: 'assistant', content: actualFirstAnswer }] });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const secondRequest = JSON.parse(fetchImpl.mock.calls[1][1].body);
    expect(secondRequest.contents.map(turn => turn.role)).toEqual(['user', 'model', 'user']);
    expect(secondRequest.contents[1].parts[0].text).toContain(actualFirstAnswer);
    await expect(service.generateConversation(scenario, { plan: 'pro', question: 'Any user question goes here', history: [] }))
      .rejects.toMatchObject({ code: 'invalid_input' });
    await expect(service.generateConversation(scenario, { plan: 'pro', question: turns[1].question,
      history: [{ role: 'assistant', content: JSON.stringify(['The account has ₹500.']) }] }))
      .rejects.toMatchObject({ code: 'invalid_input' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('rejects unrestricted conversation payloads and unsafe conversational output before returning it', async () => {
    const fetchImpl = vi.fn(async () => geminiResponse({ points: ['You have ₹500 left.'] }));
    const service = createGeminiService({ apiKey: 'mock-only-key', fetchImpl });
    await expect(service.generateConversation(scenario, { question: 'Personal account details', history: [
      ...Array.from({ length: 4 }, () => ({ role: 'user', content: 'bounded fictional prompt' })),
      { role: 'user', content: 'extra context' },
    ] })).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(service.generateConversation(scenario, { question: 'A scripted fictional question', history: [] }))
      .rejects.toMatchObject({ code: 'invalid_input' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('aborts slow requests and maps provider rate limits without retries or raw error details', async () => {
    const timeoutFetch = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('request aborted')), { once: true });
    }));
    const timeoutService = createGeminiService({ apiKey: 'mock-only-key', fetchImpl: timeoutFetch, timeoutMs: 10 });
    await expect(timeoutService.generateGuidance(scenario)).rejects.toMatchObject({ code: 'timeout' });
    expect(timeoutFetch).toHaveBeenCalledOnce();

    const rateLimitFetch = vi.fn(async () => new Response('private provider detail', { status: 429 }));
    const limitedService = createGeminiService({ apiKey: 'mock-only-key', fetchImpl: rateLimitFetch });
    await expect(limitedService.generateGuidance(scenario)).rejects.toMatchObject({ code: 'rate_limited' });
    expect(rateLimitFetch).toHaveBeenCalledOnce();
  });
});
