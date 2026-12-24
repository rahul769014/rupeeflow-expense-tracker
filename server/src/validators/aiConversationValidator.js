import { z } from 'zod';
import { AI_CONVERSATION_SCRIPT_IDS } from '../services/aiConversationScripts.js';

export const aiConversationStartSchema = z.object({
  scriptId: z.enum(AI_CONVERSATION_SCRIPT_IDS),
}).strict();
export const aiConversationTurnSchema = z.object({
  sessionToken: z.string().min(32).max(128),
  turnToken: z.string().min(32).max(128),
  question: z.string().trim().min(1).max(240).optional(),
  scriptedTurnId: z.string().trim().min(1).max(48).optional(),
}).strict().superRefine((value, ctx) => {
  if ((value.question === undefined) === (value.scriptedTurnId === undefined)) ctx.addIssue({
    code: z.ZodIssueCode.custom, message: 'Send either a local question or an approved scripted turn',
  });
});

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const aiConversationIdSchema = z.object({ conversationId: objectId }).strict();
export const aiConversationListSchema = z.object({
  before: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(20).default(20),
}).strict();
