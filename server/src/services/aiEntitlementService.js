import { computeProSubscriptionState, resolveProSubscriptionState } from './userService.js';
import User from '../models/User.js';

export const AI_DAILY_RESPONSE_LIMITS = Object.freeze({ free: 2, pro: 5 });
const DAY_MS = 86400000;

export function getAiEntitlement(user, now = new Date(), quotaConnected = false,
  subscription = computeProSubscriptionState(user, now)) {
  const plan = subscription.isPro ? 'pro' : 'free';
  return Object.freeze({ plan, dailyAiResponseLimit: AI_DAILY_RESPONSE_LIMITS[plan],
    advancedGuidance: plan === 'pro', quotaTimezone: 'UTC', quotaConnected });
}

export async function getResolvedAiEntitlement(user, now = new Date(), quotaConnected = false) {
  return getAiEntitlement(user, now, quotaConnected, await resolveProSubscriptionState(user, now));
}

export function utcAiQuotaWindow(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

// Usage storage owns concurrency safety. Plan and quota limit are always resolved from MongoDB.
export function createAiQuotaService(usageStore, { findUser = id => User.findOne({ _id: id })
  .select('isPro proUpgradedAt proExpiresAt').lean() } = {}) {
  if (typeof usageStore?.reserveResponse !== 'function') {
    throw new Error('AI quota storage must implement atomic reserveResponse');
  }
  return {
    getProviderDispatchGate() {
      return usageStore.getProviderDispatchGate?.() ?? { enabled: false, verified: false, limit: 0 };
    },
    async getEntitlement(userId, now = new Date()) {
      const user = await findUser(userId);
      if (!user) throw new Error('AI quota account is unavailable');
      return getResolvedAiEntitlement(user, now, true);
    },
    async reserve(userId, requestId, now = new Date(), expectedPlan = null, providerInputTokens = undefined) {
      if (typeof requestId !== 'string' || requestId.trim().length < 8 || requestId.length > 128) {
        throw new Error('AI quota request ID must contain 8 to 128 characters');
      }
      const entitlement = await this.getEntitlement(userId, now);
      if (expectedPlan && expectedPlan !== entitlement.plan) {
        return { allowed: false, used: 0, duplicate: false, reason: 'entitlement_changed',
          limit: entitlement.dailyAiResponseLimit, plan: entitlement.plan, remaining: entitlement.dailyAiResponseLimit };
      }
      const window = utcAiQuotaWindow(now);
      const result = await usageStore.reserveResponse({ userId, requestId: requestId.trim(), ...window,
        limit: entitlement.dailyAiResponseLimit, now, ...(providerInputTokens === undefined ? {} : { providerInputTokens }) });
      if (typeof result?.allowed !== 'boolean' || !Number.isSafeInteger(result.used) || result.used < 0) {
        throw new Error('AI quota store returned an invalid reservation');
      }
      return { ...result, limit: entitlement.dailyAiResponseLimit,
        plan: entitlement.plan, advancedGuidance: entitlement.advancedGuidance, quotaConnected: true,
        remaining: Math.max(0, entitlement.dailyAiResponseLimit - result.used), window };
    },
  };
}
