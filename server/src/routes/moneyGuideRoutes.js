import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { postMoneyGuideGuidance } from '../controllers/moneyGuideController.js';
import { postInternalAiConversationStart, postInternalAiConversationTurn, getInternalAiConversationList,
  postInternalAiConversationResume, deleteInternalAiConversation, deleteAllInternalAiConversations } from '../controllers/aiConversationController.js';
import { moneyGuideRequestSchema } from '../validators/moneyGuideValidator.js';
import { aiConversationStartSchema, aiConversationTurnSchema, aiConversationIdSchema,
  aiConversationListSchema } from '../validators/aiConversationValidator.js';
import { isInternalAiConversationEnabled } from '../services/aiConversationService.js';

const router = Router();
const guidanceLimiter = rateLimit({ windowMs: 60 * 1000, max: 30,
  standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => req.user.id,
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Guidance request limit reached. Please try again shortly.' }),
});
router.use(requireAuth);
router.post('/guidance', guidanceLimiter, verifyCsrf,
  validateRequest({ body: moneyGuideRequestSchema }), postMoneyGuideGuidance);
const requireInternalChat = (req, res, next) => {
  if (!isInternalAiConversationEnabled(process.env, req.socket.remoteAddress)) {
    return res.status(404).set('Cache-Control', 'no-store').json({ success: false, message: 'Route not found' });
  }
  return next();
};
router.post('/chat/session', requireInternalChat, guidanceLimiter, verifyCsrf,
  validateRequest({ body: aiConversationStartSchema }), postInternalAiConversationStart);
router.post('/chat/turn', requireInternalChat, guidanceLimiter, verifyCsrf,
  validateRequest({ body: aiConversationTurnSchema }), postInternalAiConversationTurn);
router.get('/chat/conversations', requireInternalChat, guidanceLimiter,
  validateRequest({ query: aiConversationListSchema }), getInternalAiConversationList);
router.post('/chat/conversations/:conversationId/resume', requireInternalChat, guidanceLimiter, verifyCsrf,
  validateRequest({ params: aiConversationIdSchema }), postInternalAiConversationResume);
router.delete('/chat/conversations/:conversationId', requireInternalChat, guidanceLimiter, verifyCsrf,
  validateRequest({ params: aiConversationIdSchema }), deleteInternalAiConversation);
router.delete('/chat/conversations', requireInternalChat, guidanceLimiter, verifyCsrf,
  deleteAllInternalAiConversations);
export default router;
