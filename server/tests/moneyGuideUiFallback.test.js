import { describe, expect, it, vi } from 'vitest';
import { createAiGuidanceOrchestrator } from '../src/services/aiGuidanceOrchestrator.js';
import { createAiConversationService } from '../src/services/aiConversationService.js';
import { AI_CONVERSATION_SCRIPTS } from '../src/services/aiConversationScripts.js';

function makeLocalOrchestrator() {
  const provider = { generateGuidance: vi.fn(), generateConversation: vi.fn() };
  const quota = { getEntitlement: async () => ({ plan: 'free' }),
    getProviderDispatchGate: async () => ({ enabled: false, verified: false, limit: 0 }), reserve: vi.fn() };
  return { provider, quota, orchestrator: createAiGuidanceOrchestrator({ quotaService: quota,
    geminiService: provider, clock: () => new Date('2026-12-24T12:00:00Z') }) };
}

describe('local fictional chat fallback refinements', () => {
  it('gives actionable guidance for the scripted purchase follow-up', async () => {
    const { orchestrator, provider, quota } = makeLocalOrchestrator();
    const script = AI_CONVERSATION_SCRIPTS['purchase-decisions'];
    const result = await orchestrator.generate({ userId: 'synthetic', requestId: 'local-test-0001',
      scenario: script.scenario, conversation: { question: script.turns[1].question, history: [] }, ruleBasedOnly: true });
    expect(result.mode).toBe('rule_based');
    expect(result.points).toEqual(expect.arrayContaining([expect.stringContaining('delay'), expect.stringContaining('lower-cost')]));
    expect(provider.generateConversation).not.toHaveBeenCalled();
    expect(quota.reserve).not.toHaveBeenCalled();
  });
  it('answers the local savings timeline suggestion using the fictional plan', async () => {
    const { orchestrator, provider, quota } = makeLocalOrchestrator();
    const historyStore = {
      create: async (_user, data) => ({ id: 'synthetic-conversation', ...data }),
      loadForResume: async () => ({ turnCount: 0 }), appendTurn: vi.fn(),
      list: vi.fn(), deleteOne: vi.fn(), deleteAll: vi.fn(),
    };
    const service = createAiConversationService({ orchestrator, historyStore });
    const session = await service.startSession('synthetic', { scriptId: 'savings-planning' });
    const result = await service.sendTurn('synthetic', { sessionToken: session.sessionToken,
      turnToken: session.turnToken, question: 'How long might the savings goal take?' });
    expect(result.mode).toBe('rule_based');
    expect(result.points[0]).toContain('4 whole months');
    expect(result.facts.find(fact => fact.key === 'savingsPlan').value.targetPaise).toBe(5000000);
    expect(provider.generateConversation).not.toHaveBeenCalled();
    expect(quota.reserve).not.toHaveBeenCalled();
  });
});