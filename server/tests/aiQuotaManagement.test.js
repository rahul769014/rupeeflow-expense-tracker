import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import User from '../src/models/User.js';
import AiQuota from '../src/models/AiQuota.js';
import { getMoneyGuideGuidance } from '../src/services/moneyGuideService.js';
import { createAiQuotaService } from '../src/services/aiEntitlementService.js';
import { createMongoAiQuotaStore, DEFAULT_GEMINI_GLOBAL_LIMITS, parseGlobalAiDailyLimit, pacificQuotaWindow } from '../src/services/mongoAiQuotaStore.js';

const testDb = new URL(process.env.MONGO_URI || 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest');
const isolated = process.env.NODE_ENV === 'test' && testDb.pathname === '/rupeeflow_test';
const firstDay = new Date('2025-01-15T00:00:00.000Z');
const midday = new Date('2025-01-15T12:00:00.000Z');
const nextDay = new Date('2025-01-16T00:00:00.000Z');
const userIds = [];
const testWindowStart = new Date('2025-01-15T00:00:00.000Z');

describe.skipIf(!isolated)('persistent AI quota management on isolated replica set', () => {
  let freeUser;
  let proUser;
  let expiredUser;
  let concurrentUser;
  let resetUser;
  let duplicateUser;
  let globalUsers = [];

  async function makeUser(prefix, subscription = {}) {
    const id = new mongoose.Types.ObjectId();
    const user = await User.create({ _id: id, name: 'Quota Test', email: `${prefix}-${id}@example.test`,
      passwordHash: 'synthetic-test-only', ...subscription });
    userIds.push(user._id);
    return user;
  }
  function service(globalDailyLimit = 0) {
    return createAiQuotaService(createMongoAiQuotaStore({ globalDailyLimit }));
  }
  async function clearProviderBuckets() {
    await AiQuota.deleteMany({ scope: 'providerWindow' });
    await AiQuota.deleteMany({ scope: 'global', metric: 'providerRpd' });
  }

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') throw new Error('Refusing non-isolated quota test database');
    await AiQuota.createIndexes();
    freeUser = await makeUser('quota-free');
    proUser = await makeUser('quota-pro', { isPro: true, proUpgradedAt: new Date('2025-01-01T00:00:00Z'),
      proExpiresAt: new Date('2025-02-01T00:00:00Z') });
    expiredUser = await makeUser('quota-expired', { isPro: true, proUpgradedAt: new Date('2025-01-01T00:00:00Z'),
      proExpiresAt: new Date('2025-01-15T10:00:00Z') });
    concurrentUser = await makeUser('quota-concurrent');
    resetUser = await makeUser('quota-reset');
    duplicateUser = await makeUser('quota-duplicate');
    globalUsers = await Promise.all(Array.from({ length: 5 }, (_, index) => makeUser(`quota-global-${index}`)));
  });

  afterAll(async () => {
    if (userIds.length) {
      await AiQuota.deleteMany({ scope: 'user', userId: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
    }
    await AiQuota.deleteMany({ scope: 'global', windowStart: testWindowStart });
    await mongoose.disconnect();
  });

  it('persists the Free limit of two across service instances and denies the third request', async () => {
    const firstService = service();
    expect(await firstService.reserve(freeUser.id, 'free-request-001', midday)).toMatchObject({ plan: 'free', limit: 2, used: 1, remaining: 1, allowed: true });
    const secondService = service();
    expect(await secondService.reserve(freeUser.id, 'free-request-002', midday)).toMatchObject({ used: 2, remaining: 0, allowed: true });
    expect(await secondService.reserve(freeUser.id, 'free-request-003', midday)).toMatchObject({ used: 2, allowed: false, reason: 'daily_limit' });
    expect(await AiQuota.findOne({ scope: 'user', userId: freeUser._id, windowStart: firstDay }).select('used').lean()).toMatchObject({ used: 2 });
  });

  it('enforces five Pro responses and downgrades an expired subscription to Free server-side', async () => {
    const quota = service();
    for (let index = 1; index <= 5; index++) {
      expect((await quota.reserve(proUser.id, `pro-request-${String(index).padStart(3, '0')}`, midday)).allowed).toBe(true);
    }
    expect(await quota.reserve(proUser.id, 'pro-request-006', midday)).toMatchObject({ plan: 'pro', used: 5, allowed: false });
    const expiryDay = new Date('2025-01-15T00:00:00Z');
    await quota.reserve(expiredUser.id, 'expired-pro-001', new Date('2025-01-15T09:00:00Z'));
    await quota.reserve(expiredUser.id, 'expired-pro-002', new Date('2025-01-15T09:30:00Z'));
    expect(await quota.reserve(expiredUser.id, 'expired-free-003', new Date('2025-01-15T10:01:00Z')))
      .toMatchObject({ plan: 'free', limit: 2, used: 2, allowed: false });
    expect(await AiQuota.findOne({ scope: 'user', userId: expiredUser._id, windowStart: expiryDay }).select('used').lean()).toMatchObject({ used: 2 });
  });

  it('resets only at the next UTC day boundary', async () => {
    const quota = service();
    await quota.reserve(resetUser.id, 'reset-request-01', new Date('2025-01-15T23:59:59.999Z'));
    await quota.reserve(resetUser.id, 'reset-request-02', new Date('2025-01-15T23:59:59.999Z'));
    expect((await quota.reserve(resetUser.id, 'reset-request-03', new Date('2025-01-15T23:59:59.999Z'))).allowed).toBe(false);
    expect(await quota.reserve(resetUser.id, 'reset-request-04', nextDay)).toMatchObject({ used: 1, allowed: true, remaining: 1 });
  });

  it('atomically limits concurrent Free requests and makes repeated request IDs idempotent', async () => {
    const quota = service();
    const parallel = await Promise.all(Array.from({ length: 16 }, (_, index) => quota.reserve(concurrentUser.id, `parallel-${String(index).padStart(8, '0')}`, midday)));
    expect(parallel.filter(result => result.allowed)).toHaveLength(2);
    const usedBeforeDuplicate = (await AiQuota.findOne({ scope: 'user', userId: concurrentUser._id, windowStart: firstDay }).select('used').lean()).used;
    const duplicate = await Promise.all(Array.from({ length: 8 }, () => quota.reserve(duplicateUser.id, 'same-request-key-001', midday)));
    expect(duplicate.filter(result => result.allowed)).toHaveLength(1);
    expect(duplicate.filter(result => result.reason === 'duplicate_request')).toHaveLength(7);
    expect((await AiQuota.findOne({ scope: 'user', userId: duplicateUser._id, windowStart: firstDay }).select('used').lean()).used).toBe(1);
    expect(usedBeforeDuplicate).toBe(2);
  });

  it('enforces a configurable global daily limit transactionally across users', async () => {
    const quota = service(3);
    const results = await Promise.all(globalUsers.map((user, index) => quota.reserve(user.id, `global-call-${String(index).padStart(8, '0')}`, midday)));
    expect(results.filter(result => result.allowed)).toHaveLength(3);
    expect(results.filter(result => result.globalLimited)).toHaveLength(2);
    expect(await AiQuota.findOne({ scope: 'global', windowStart: firstDay }).select('used').lean()).toMatchObject({ used: 3 });
    const userCounts = await AiQuota.aggregate([{ $match: { scope: 'user', userId: { $in: globalUsers.map(user => user._id) }, windowStart: firstDay } },
      { $group: { _id: null, used: { $sum: '$used' } } }]);
    expect(userCounts[0].used).toBe(3);
  });

  it('defaults the provider-wide limit to disabled and fails closed on storage errors', async () => {
    expect(createMongoAiQuotaStore().providerLimits).toEqual(DEFAULT_GEMINI_GLOBAL_LIMITS);
    expect(DEFAULT_GEMINI_GLOBAL_LIMITS).toEqual({ rpm: 12, inputTpm: 200000, rpd: 400 });
    expect(parseGlobalAiDailyLimit(undefined)).toBe(0);
    expect(parseGlobalAiDailyLimit('0')).toBe(0);
    expect(parseGlobalAiDailyLimit('20')).toBe(20);
    expect(() => parseGlobalAiDailyLimit('-1')).toThrow('non-negative');
    expect(createMongoAiQuotaStore({ globalDailyLimit: 20, globalLimitVerified: false }).getProviderDispatchGate())
      .toMatchObject({ enabled: false, verified: false, limit: 0 });
    expect(createMongoAiQuotaStore({ globalDailyLimit: 20, globalLimitVerified: true }).getProviderDispatchGate())
      .toMatchObject({ enabled: true, verified: true, limit: 20 });
    const broken = createAiQuotaService({ reserveResponse: async () => { throw new Error('database unavailable'); } },
      { findUser: async () => ({ isPro: false }) });
    await expect(broken.reserve(freeUser.id, 'db-failure-001', midday)).rejects.toThrow('database unavailable');
  });

  it('uses Pacific provider-day boundaries separately from the user UTC reset, including DST', () => {
    const beforePacificMidnight = pacificQuotaWindow(new Date('2025-01-16T07:59:59.999Z'));
    const afterPacificMidnight = pacificQuotaWindow(new Date('2025-01-16T08:00:00.000Z'));
    expect(beforePacificMidnight).toMatchObject({ dayKey: '2025-01-15', start: new Date('2025-01-15T08:00:00.000Z') });
    expect(afterPacificMidnight).toMatchObject({ dayKey: '2025-01-16', start: new Date('2025-01-16T08:00:00.000Z') });
    const spring = pacificQuotaWindow(new Date('2025-03-09T20:00:00.000Z'));
    const fall = pacificQuotaWindow(new Date('2025-11-02T20:00:00.000Z'));
    expect(spring.end.getTime() - spring.start.getTime()).toBe(23 * 3600000);
    expect(fall.end.getTime() - fall.start.getTime()).toBe(25 * 3600000);
  });

  it('atomically enforces provider RPM, input TPM and RPD across users and instances', async () => {
    await clearProviderBuckets();
    const limits = { providerRpmLimit: 12, providerInputTpmLimit: 200000, providerDailyLimit: 400 };
    const stores = Array.from({ length: 3 }, () => createAiQuotaService(createMongoAiQuotaStore(limits)));
    const rpmUsers = await Promise.all(Array.from({ length: 20 }, (_, index) => makeUser(`quota-rpm-${index}`)));
    // Keep provider-day reset (08:00Z in winter) inside the same UTC user day.
    const providerTime = new Date('2025-01-15T07:00:00.000Z');
    const rpmCalls = await Promise.all(Array.from({ length: 20 }, (_, index) =>
      stores[index % stores.length].reserve(rpmUsers[index].id,
        `rpm-quota-${String(index).padStart(5, '0')}`, providerTime, 'free', 1)));
    expect(rpmCalls.filter(item => item.allowed)).toHaveLength(12);
    expect(rpmCalls.filter(item => item.reason === 'provider_rpm_limit')).toHaveLength(8);

    await clearProviderBuckets();
    const tpmUsers = await Promise.all(Array.from({ length: 3 }, (_, index) => makeUser(`quota-tpm-${index}`)));
    const tpmCalls = await Promise.all(Array.from({ length: 3 }, (_, index) => stores[index].reserve(
      tpmUsers[index].id, `tpm-quota-${String(index).padStart(5, '0')}`, providerTime, 'free', 70000)));
    expect(tpmCalls.filter(item => item.allowed)).toHaveLength(2);
    expect(tpmCalls.filter(item => item.reason === 'provider_input_tpm_limit')).toHaveLength(1);

    await clearProviderBuckets();
    const smallRpdStores = Array.from({ length: 2 }, () => createAiQuotaService(createMongoAiQuotaStore({
      ...limits, providerDailyLimit: 3, providerRpmLimit: 20,
    })));
    const rpdUsers = await Promise.all(Array.from({ length: 5 }, (_, index) => makeUser(`quota-rpd-${index}`)));
    const rpdCalls = await Promise.all(Array.from({ length: 5 }, (_, index) => smallRpdStores[index % 2].reserve(
      rpdUsers[index].id, `rpd-quota-${String(index).padStart(5, '0')}`, providerTime, 'free', 1)));
    expect(rpdCalls.filter(item => item.allowed)).toHaveLength(3);
    expect(rpdCalls.filter(item => item.reason === 'provider_rpd_limit')).toHaveLength(2);
    const nextPacificDay = pacificQuotaWindow(providerTime).end;
    expect(nextPacificDay.toISOString()).toBe('2025-01-15T08:00:00.000Z');
    const firstAcceptedRpdUser = rpdUsers[rpdCalls.findIndex(item => item.allowed)];
    const nextProviderDay = await smallRpdStores[0].reserve(firstAcceptedRpdUser.id,
      'rpd-next-provider-day-0001', nextPacificDay, 'free', 1);
    expect(nextProviderDay).toMatchObject({ allowed: true, used: 2, providerUsage: { rpdUsed: 1 } });
    expect(await smallRpdStores[0].reserve(firstAcceptedRpdUser.id, 'rpd-same-utc-user-day-0001', nextPacificDay, 'free', 1))
      .toMatchObject({ allowed: false, used: 2, reason: 'daily_limit' });
    expect(await AiQuota.findOne({ scope: 'global', metric: 'providerRpd', windowStart: pacificQuotaWindow(providerTime).start }).lean())
      .toMatchObject({ used: 3 });
  });

  it('does not consume an AI quota for the existing rule-based guidance service', async () => {
    const before = await AiQuota.countDocuments({ scope: 'user', userId: freeUser._id });
    const result = await getMoneyGuideGuidance(freeUser.id, { tool: 'spendingInsights' }, midday);
    expect(result.mode).toBe('rule_based');
    expect(await AiQuota.countDocuments({ scope: 'user', userId: freeUser._id })).toBe(before);
  });
});
