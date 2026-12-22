import { apiRequest } from './apiClient.js';

export async function requestMoneyGuide(tool, input = {}) {
  const response = await apiRequest('/money-guide/guidance', {
    method: 'POST', body: { tool, ...input },
  });
  return response.data;
}

export async function startInternalMoneyGuideChat(scriptId = 'student-monthly-review') {
  const response = await apiRequest('/money-guide/chat/session', {
    method: 'POST', body: { scriptId },
  });
  return response.data;
}

export async function sendInternalMoneyGuideChatTurn({ sessionToken, turnToken, question, scriptedTurnId }) {
  const response = await apiRequest('/money-guide/chat/turn', {
    method: 'POST', body: { sessionToken, turnToken, ...(question === undefined ? {} : { question }),
      ...(scriptedTurnId === undefined ? {} : { scriptedTurnId }) },
  });
  return response.data;
}

export async function listInternalMoneyGuideConversations({ before, limit = 20 } = {}) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (before) query.set('before', before);
  const response = await apiRequest(`/money-guide/chat/conversations?${query}`);
  return response.data;
}

export async function resumeInternalMoneyGuideConversation(conversationId) {
  const response = await apiRequest(`/money-guide/chat/conversations/${encodeURIComponent(conversationId)}/resume`, { method: 'POST' });
  return response.data;
}

export async function deleteInternalMoneyGuideConversation(conversationId) {
  const response = await apiRequest(`/money-guide/chat/conversations/${encodeURIComponent(conversationId)}`, { method: 'DELETE' });
  return response.data;
}

export async function deleteAllInternalMoneyGuideConversations() {
  const response = await apiRequest('/money-guide/chat/conversations', { method: 'DELETE' });
  return response.data;
}
