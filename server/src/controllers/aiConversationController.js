import { asyncHandler } from '../utils/asyncHandler.js';
import { AiConversationError } from '../services/aiConversationService.js';
import { getInternalAiConversation } from '../services/internalAiConversation.js';

function handleConversationError(error, res) {
  if (!(error instanceof AiConversationError)) throw error;
  const status = error.code === 'forbidden' ? 404 : error.code === 'expired' ? 410
    : error.code === 'capacity' ? 503 : 400;
  return res.status(status).set('Cache-Control', 'no-store').json({ success: false, message: error.message });
}

export const postInternalAiConversationStart = asyncHandler(async (req, res) => {
  try {
    const data = await getInternalAiConversation().startSession(req.user.id, req.validated.body);
    return res.status(200).set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) {
    return handleConversationError(error, res);
  }
});

export const getInternalAiConversationList = asyncHandler(async (req, res) => {
  const data = await getInternalAiConversation().listConversations(req.user.id, req.validated.query);
  return res.status(200).set('Cache-Control', 'no-store').json({ success: true, data });
});

export const postInternalAiConversationResume = asyncHandler(async (req, res) => {
  try {
    const data = await getInternalAiConversation().resumeSession(req.user.id, req.validated.params.conversationId);
    return res.status(200).set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) { return handleConversationError(error, res); }
});

export const deleteInternalAiConversation = asyncHandler(async (req, res) => {
  try {
    const data = await getInternalAiConversation().deleteConversation(req.user.id, req.validated.params.conversationId);
    return res.status(200).set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) { return handleConversationError(error, res); }
});

export const deleteAllInternalAiConversations = asyncHandler(async (req, res) => {
  try {
    const data = await getInternalAiConversation().deleteAllConversations(req.user.id);
    return res.status(200).set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) { return handleConversationError(error, res); }
});

export const postInternalAiConversationTurn = asyncHandler(async (req, res) => {
  try {
    const data = await getInternalAiConversation().sendTurn(req.user.id, req.validated.body);
    return res.status(200).set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) {
    return handleConversationError(error, res);
  }
});
