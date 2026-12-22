import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import AiQuota from '../models/AiQuota.js';

const DAY_MS = 86400000;
const MINUTE_MS = 60000;
const WINDOW_DOC_TTL_MS = 120000;
const EPOCH = new Date(0);
const FAR_FUTURE = new Date('9999-12-31T23:59:59.999Z');
const DUPLICATE_KEY = 11000;
const PACIFIC_FORMATTER = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric',
  month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

export const DEFAULT_GEMINI_GLOBAL_LIMITS = Object.freeze({ rpm: 12, inputTpm: 200000, rpd: 400 });

function parseLimit(name, value, fallback, allowZero = false) {
  const raw = value ?? process.env[name];
  if (raw === undefined || raw === null || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < (allowZero ? 0 : 1)) {
    throw new Error(`${name} must be a ${allowZero ? 'non-negative' : 'positive'} safe integer`);
  }
  return parsed;
}

export function parseGlobalAiDailyLimit(value = process.env.AI_GLOBAL_DAILY_LIMIT) {
  return parseLimit('AI_GLOBAL_DAILY_LIMIT', value, 0, true);
}

export function isGlobalAiDailyLimitVerified(value = process.env.AI_GLOBAL_DAILY_LIMIT_VERIFIED) {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true';
}

export function pacificQuotaWindow(now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('Provider quota time is invalid');
  const parts = Object.fromEntries(PACIFIC_FORMATTER.formatToParts(now).map(part => [part.type, part.value]));
  const year = Number(parts.year), month = Number(parts.month), day = Number(parts.day);
  const localMidnightUtc = (y, m, d) => {
    const targetLocalAsUtc = Date.UTC(y, m - 1, d);
    let candidate = targetLocalAsUtc;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const atCandidate = Object.fromEntries(PACIFIC_FORMATTER.formatToParts(new Date(candidate)).map(part => [part.type, part.value]));
      const representedLocalAsUtc = Date.UTC(Number(atCandidate.year), Number(atCandidate.month) - 1,
        Number(atCandidate.day), Number(atCandidate.hour), Number(atCandidate.minute), Number(atCandidate.second));
      candidate += targetLocalAsUtc - representedLocalAsUtc;
    }
    return new Date(candidate);
  };
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const start = localMidnightUtc(year, month, day);
  const end = localMidnightUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
  return { start, end, dayKey: `${parts.year}-${parts.month}-${parts.day}`, timezone: 'America/Los_Angeles' };
}

function validateWindow({ start, end, limit, userId, requestId, now }) {
  if (!(start instanceof Date) || !Number.isFinite(start.getTime()) ||
      !(end instanceof Date) || end.getTime() !== start.getTime() + DAY_MS ||
      start.getUTCHours() !== 0 || start.getUTCMinutes() !== 0 || start.getUTCSeconds() !== 0 || start.getUTCMilliseconds() !== 0) {
    throw new Error('AI quota window must be one UTC day');
  }
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('AI quota time is invalid');
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 5) throw new Error('AI quota limit is invalid');
  if (!mongoose.isValidObjectId(userId)) throw new Error('AI quota user is invalid');
  if (typeof requestId !== 'string' || requestId.trim().length < 8 || requestId.length > 128) {
    throw new Error('AI quota request ID is invalid');
  }
}

function duplicateKey(error) { return error?.code === DUPLICATE_KEY; }
function userFilter(userId, start) { return { scope: 'user', userId, windowStart: start }; }
function globalFilter(metric, start) { return { scope: 'global', metric, windowStart: start }; }
function providerWindowFilter(metric) { return { scope: 'providerWindow', metric, windowStart: EPOCH }; }
function acceptedUserFilter(filter, limit, reservationHash) {
  return { ...filter, used: { $lt: limit }, reservationHashes: { $ne: reservationHash } };
}

function deniedResult(document, reservationHash) {
  const used = document?.used ?? 0;
  const duplicate = Boolean(document?.reservationHashes?.includes(reservationHash));
  return { allowed: false, used, duplicate, reason: duplicate ? 'duplicate_request' : 'daily_limit' };
}

function activeSamples(cutoff) {
  return { $filter: { input: { $ifNull: ['$samples', []] }, as: 'sample', cond: { $gt: ['$$sample.at', cutoff] } } };
}

function sampleUnits(cutoff) {
  return { $sum: { $map: { input: activeSamples(cutoff), as: 'sample', in: '$$sample.units' } } };
}

class QuotaLimitExceeded extends Error {
  constructor(reason) { super(reason); this.reason = reason; }
}

export function createMongoAiQuotaStore({ model = AiQuota, globalDailyLimit = parseGlobalAiDailyLimit(),
  globalLimitVerified = isGlobalAiDailyLimitVerified(), providerRpmLimit = parseLimit('AI_PROVIDER_RPM_LIMIT', undefined,
    DEFAULT_GEMINI_GLOBAL_LIMITS.rpm), providerInputTpmLimit = parseLimit('AI_PROVIDER_INPUT_TPM_LIMIT', undefined,
    DEFAULT_GEMINI_GLOBAL_LIMITS.inputTpm), providerDailyLimit = parseLimit('AI_PROVIDER_RPD_LIMIT', undefined,
    DEFAULT_GEMINI_GLOBAL_LIMITS.rpd) } = {}) {
  if (!Number.isSafeInteger(globalDailyLimit) || globalDailyLimit < 0) throw new Error('Global AI quota limit is invalid');
  for (const [name, value] of Object.entries({ providerRpmLimit, providerInputTpmLimit, providerDailyLimit })) {
    if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} is invalid`);
  }
  let indexPromise;
  async function ensureIndexes() {
    if (!indexPromise) indexPromise = (async () => {
      // Backfill the original Phase 3F.3B global daily bucket before installing
      // the metric-aware unique index. This is a metadata-only quota migration.
      await model.collection.updateMany({ scope: 'global', metric: { $exists: false } },
        { $set: { metric: 'applicationDaily' } });
      await model.createIndexes();
      // The previous index did not include metric and blocks multiple provider
      // counters for the same day. Drop only that known obsolete unique index.
      const indexes = await model.collection.indexes();
      const legacy = indexes.find(index => index.unique && index.key?.scope === 1 &&
        index.key?.windowStart === 1 && Object.keys(index.key).length === 2 &&
        index.partialFilterExpression?.scope === 'global');
      if (legacy) await model.collection.dropIndex(legacy.name);
    })();
    try { await indexPromise; } catch (error) { indexPromise = null; throw error; }
  }
  async function ensureBucket(filter, insert) {
    try { await model.updateOne(filter, { $setOnInsert: insert }, { upsert: true }); }
    catch (error) { if (!duplicateKey(error)) throw error; }
  }
  async function reserveCounter(filter, limit, session, reason) {
    const result = await model.findOneAndUpdate({ ...filter, used: { $lt: limit } }, { $inc: { used: 1 } },
      { returnDocument: 'after', session, projection: { used: 1 } }).lean();
    if (!result) throw new QuotaLimitExceeded(reason);
    return result.used;
  }
  async function reserveSlidingWindow(filter, limit, units, now, session, reason) {
    const cutoff = new Date(now.getTime() - MINUTE_MS);
    const total = sampleUnits(cutoff);
    const result = await model.findOneAndUpdate({ ...filter, $expr: { $lte: [{ $add: [total, units] }, limit] } }, [
      { $set: {
        samples: { $concatArrays: [activeSamples(cutoff), { $literal: [{ at: now, units }] }] },
        used: { $add: [total, units] },
        expiresAt: { $literal: new Date(now.getTime() + WINDOW_DOC_TTL_MS) },
      } },
    ], { updatePipeline: true, returnDocument: 'after', session, projection: { used: 1 } }).lean();
    if (!result) throw new QuotaLimitExceeded(reason);
    return result.used;
  }

  return {
    globalDailyLimit,
    providerLimits: Object.freeze({ rpm: providerRpmLimit, inputTpm: providerInputTpmLimit, rpd: providerDailyLimit }),
    getProviderDispatchGate() {
      const verified = globalDailyLimit > 0 && globalLimitVerified;
      return { enabled: verified, verified, limit: verified ? globalDailyLimit : 0,
        providerLimits: this.providerLimits };
    },
    async reserveResponse({ userId, requestId, start, end, limit, now = new Date(), providerInputTokens }) {
      validateWindow({ userId, requestId, start, end, limit, now });
      if (providerInputTokens !== undefined && (!Number.isSafeInteger(providerInputTokens) || providerInputTokens < 1)) {
        throw new Error('Provider input token reservation is invalid');
      }
      await ensureIndexes();
      const ownerId = new mongoose.Types.ObjectId(userId);
      const filter = userFilter(ownerId, start);
      const requestHash = createHash('sha256').update(requestId.trim()).digest('hex');
      await ensureBucket(filter, { ...filter, windowEnd: end, used: 0, reservationHashes: [], expiresAt: end });

      if (providerInputTokens === undefined && globalDailyLimit === 0) {
        const updated = await model.findOneAndUpdate(acceptedUserFilter(filter, limit, requestHash), {
          $inc: { used: 1 }, $addToSet: { reservationHashes: requestHash },
        }, { returnDocument: 'after', projection: { used: 1 } }).lean();
        if (updated) return { allowed: true, used: updated.used, duplicate: false };
        return deniedResult(await model.findOne(filter).select('+reservationHashes used').lean(), requestHash);
      }

      const appFilter = globalDailyLimit > 0 ? globalFilter('applicationDaily', start) : null;
      if (appFilter) await ensureBucket(appFilter, { ...appFilter, windowEnd: end, used: 0, expiresAt: end });

      let providerDay;
      let rpmFilter;
      let tpmFilter;
      if (providerInputTokens !== undefined) {
        if (providerInputTokens > providerInputTpmLimit) {
          return { allowed: false, used: (await model.findOne(filter).select('used').lean())?.used ?? 0,
            duplicate: false, reason: 'provider_input_tpm_limit', providerLimited: true };
        }
        providerDay = pacificQuotaWindow(now);
        const rpdFilter = globalFilter('providerRpd', providerDay.start);
        await ensureBucket(rpdFilter, { ...rpdFilter, windowEnd: providerDay.end, used: 0, expiresAt: providerDay.end });
        rpmFilter = providerWindowFilter('providerRpm');
        tpmFilter = providerWindowFilter('providerInputTpm');
        for (const providerFilter of [rpmFilter, tpmFilter]) {
          await ensureBucket(providerFilter, { ...providerFilter, windowEnd: FAR_FUTURE, used: 0, samples: [],
            expiresAt: new Date(now.getTime() + WINDOW_DOC_TTL_MS) });
        }
      }

      const session = await mongoose.startSession();
      let outcome;
      try {
        await session.withTransaction(async () => {
          const updated = await model.findOneAndUpdate(acceptedUserFilter(filter, limit, requestHash), {
            $inc: { used: 1 }, $addToSet: { reservationHashes: requestHash },
          }, { returnDocument: 'after', session, projection: { used: 1 } }).lean();
          if (!updated) {
            outcome = deniedResult(await model.findOne(filter).select('+reservationHashes used').session(session).lean(), requestHash);
            return;
          }
          let applicationUsed;
          if (appFilter) applicationUsed = await reserveCounter(appFilter, globalDailyLimit, session, 'global_limit');
          let providerUsage;
          if (providerInputTokens !== undefined) {
            const rpdFilter = globalFilter('providerRpd', providerDay.start);
            const rpdUsed = await reserveCounter(rpdFilter, providerDailyLimit, session, 'provider_rpd_limit');
            const rpmUsed = await reserveSlidingWindow(rpmFilter, providerRpmLimit, 1, now, session, 'provider_rpm_limit');
            const inputTpmUsed = await reserveSlidingWindow(tpmFilter, providerInputTpmLimit, providerInputTokens,
              now, session, 'provider_input_tpm_limit');
            providerUsage = { rpdUsed, rpmUsed, inputTpmUsed, providerDayKey: providerDay.dayKey,
              providerTimezone: providerDay.timezone, inputTokensReserved: providerInputTokens };
          }
          outcome = { allowed: true, used: updated.used, duplicate: false,
            ...(applicationUsed === undefined ? {} : { globalUsed: applicationUsed }),
            ...(providerUsage ? { providerUsage } : {}) };
        });
        return outcome;
      } catch (error) {
        if (!(error instanceof QuotaLimitExceeded)) throw error;
        return { allowed: false, used: (await model.findOne(filter).select('used').lean())?.used ?? 0,
          duplicate: false, reason: error.reason, providerLimited: error.reason.startsWith('provider_'),
          globalLimited: error.reason === 'global_limit' };
      } finally { await session.endSession(); }
    },
  };
}
