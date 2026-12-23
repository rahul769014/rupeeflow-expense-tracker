import { createAiQuotaService } from './aiEntitlementService.js';
import { createAiGuidanceOrchestrator } from './aiGuidanceOrchestrator.js';
import { createAiConversationService } from './aiConversationService.js';
import { createGeminiService } from './geminiService.js';
import { createMongoAiQuotaStore } from './mongoAiQuotaStore.js';
import moneyGuideHistoryStore from './moneyGuideHistoryService.js';

let conversationService;
export function getInternalAiConversation() {
  if (!conversationService) {
    const quotaService = createAiQuotaService(createMongoAiQuotaStore());
    const orchestrator = createAiGuidanceOrchestrator({ quotaService, geminiService: createGeminiService() });
    conversationService = createAiConversationService({ orchestrator, historyStore: moneyGuideHistoryStore });
  }
  return conversationService;
}
