import crypto from 'node:crypto';
import mongoose from 'mongoose';
import SavingsGoal from '../models/SavingsGoal.js';
import SavingsGoalContribution from '../models/SavingsGoalContribution.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { assertSafePaise, paiseToRupeeString } from '../utils/money.js';

export const SAVINGS_GOAL_LIMITS = Object.freeze({ goalsPerUser: 20, contributionsPerGoal: 500, defaultPageSize: 20, maxHistoryPageSize: 50 });
const SLOT_CONFLICT = 11000;
const goalOwner = (userId, goalId) => ({ userId: new mongoose.Types.ObjectId(userId), _id: goalId });
const contributionOwner = (userId, goalId) => ({
  userId: new mongoose.Types.ObjectId(userId),
  goalId: goalId instanceof mongoose.Types.ObjectId ? goalId : new mongoose.Types.ObjectId(goalId),
});

async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    return result;
  } catch (error) {
    if (error?.code === 20 || error?.codeName === 'IllegalOperation') {
      throw new AppError('Savings goals require MongoDB transactions', HTTP_STATUS.SERVICE_UNAVAILABLE);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

function failDuplicate(error) {
  if (error?.code === SLOT_CONFLICT) return true;
  throw error;
}

function goalProgress(goal, contributedPaise = 0) {
  const targetPaise = assertSafePaise(goal.targetPaise);
  contributedPaise = assertSafePaise(contributedPaise);
  const remainingPaise = targetPaise - contributedPaise;
  const progressHundredths = Number((BigInt(contributedPaise) * 10000n + BigInt(targetPaise) / 2n) / BigInt(targetPaise));
  return {
    id: String(goal._id), title: goal.title,
    targetPaise, targetAmount: paiseToRupeeString(targetPaise),
    contributedPaise, contributedAmount: paiseToRupeeString(contributedPaise),
    remainingPaise, remainingAmount: paiseToRupeeString(Math.max(0, remainingPaise)),
    overTargetPaise: Math.max(0, -remainingPaise),
    progressPercent: Math.min(100, progressHundredths / 100),
    completed: contributedPaise >= targetPaise,
    revision: goal.revision,
    targetDate: goal.targetDate ? goal.targetDate.toISOString().slice(0, 10) : null,
    createdAt: goal.createdAt, updatedAt: goal.updatedAt,
  };
}

function contributionDto(row) {
  return {
    id: String(row._id), amountPaise: assertSafePaise(row.amountPaise),
    amount: paiseToRupeeString(row.amountPaise), contributionDate: row.contributionDate.toISOString().slice(0, 10),
    note: row.note || null, revision: row.revision, createdAt: row.createdAt, updatedAt: row.updatedAt,
  };
}

async function progressForGoals(goals) {
  if (!goals.length) return [];
  const ids = goals.map(goal => goal._id);
  const rows = await SavingsGoalContribution.aggregate([
    { $match: { userId: goals[0].userId, goalId: { $in: ids } } },
    { $group: { _id: '$goalId', contributedPaise: { $sum: '$amountPaise' } } },
  ]).option({ maxTimeMS: 10000 });
  const totals = new Map(rows.map(row => [String(row._id), assertSafePaise(row.contributedPaise)]));
  return goals.map(goal => goalProgress(goal, totals.get(String(goal._id)) || 0));
}

async function getOwnedGoal(userId, goalId, session = null) {
  const query = SavingsGoal.findOne(goalOwner(userId, goalId));
  if (session) query.session(session);
  const goal = await query.lean();
  if (!goal) throw new AppError('Savings goal not found', HTTP_STATUS.NOT_FOUND);
  return goal;
}

async function getGoalProgress(userId, goalId) {
  const goal = await getOwnedGoal(userId, goalId);
  const rows = await SavingsGoalContribution.aggregate([
    { $match: { ...contributionOwner(userId, goalId) } },
    { $group: { _id: null, contributedPaise: { $sum: '$amountPaise' } } },
  ]).option({ maxTimeMS: 10000 });
  return goalProgress(goal, rows.length ? assertSafePaise(rows[0].contributedPaise) : 0);
}

function normalizedContributionInput(input) {
  return {
    amountPaise: input.amountPaise,
    contributionDate: input.contributionDate || new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())),
    note: input.note || undefined,
  };
}

function sameContribution(row, input) {
  return row.idempotencyPayloadHash === idempotencyPayloadHash(input);
}

function idempotencyPayloadHash(input) {
  return crypto.createHash('sha256').update(JSON.stringify({
    amountPaise: input.amountPaise,
    contributionDate: input.contributionDate.toISOString().slice(0, 10),
    note: input.note || '',
  })).digest('hex');
}

async function getIdempotentContribution(userId, goalId, key, input) {
  const row = await SavingsGoalContribution.findOne({ ...contributionOwner(userId, goalId), idempotencyKey: key }).lean();
  if (!row) return null;
  if (!sameContribution(row, input)) throw new AppError('Idempotency key was already used with different contribution details', HTTP_STATUS.CONFLICT);
  return row;
}

export async function listSavingsGoals(userId, { before, limit = SAVINGS_GOAL_LIMITS.defaultPageSize }) {
  const filter = { userId: new mongoose.Types.ObjectId(userId) };
  if (before) filter._id = { $lt: before };
  const rows = await SavingsGoal.find(filter).sort({ _id: -1 }).limit(limit + 1).lean();
  const hasMore = rows.length > limit;
  const items = await progressForGoals(rows.slice(0, limit));
  return { items, nextCursor: hasMore ? String(rows[limit - 1]._id) : null };
}

export async function createSavingsGoal(userId, input) {
  const owner = new mongoose.Types.ObjectId(userId);
  for (let attempt = 0; attempt < SAVINGS_GOAL_LIMITS.goalsPerUser * 5; attempt += 1) {
    const existing = await SavingsGoal.find({ userId: owner }).select('slot').lean();
    const used = new Set(existing.map(row => row.slot));
    const slot = Array.from({ length: SAVINGS_GOAL_LIMITS.goalsPerUser }, (_, index) => index).find(value => !used.has(value));
    if (slot === undefined) throw new AppError('You have reached the maximum of 20 savings goals', HTTP_STATUS.CONFLICT);
    try {
      const [created] = await SavingsGoal.create([{ ...input, userId: owner, slot }]);
      return goalProgress(created.toObject());
    } catch (error) {
      if (!failDuplicate(error)) throw error;
    }
  }
  throw new AppError('Could not reserve a goal slot. Please try again.', HTTP_STATUS.CONFLICT);
}

export async function updateSavingsGoal(userId, goalId, input) {
  const updates = {};
  if (input.title !== undefined) updates.title = input.title;
  if (input.targetPaise !== undefined) updates.targetPaise = input.targetPaise;
  if (input.targetDate !== undefined) updates.targetDate = input.targetDate;
  const goal = await SavingsGoal.findOneAndUpdate({ ...goalOwner(userId, goalId), revision: input.revision },
    { $set: updates, $inc: { revision: 1 } },
    { returnDocument: 'after', runValidators: true }).lean();
  if (!goal) {
    const exists = await SavingsGoal.exists(goalOwner(userId, goalId));
    throw new AppError(exists ? 'This savings goal changed. Refresh and try again.' : 'Savings goal not found',
      exists ? HTTP_STATUS.CONFLICT : HTTP_STATUS.NOT_FOUND);
  }
  return getGoalProgress(userId, goalId);
}

export async function deleteSavingsGoal(userId, goalId, revision) {
  return withTransaction(async session => {
    const goal = await SavingsGoal.findOneAndDelete({ ...goalOwner(userId, goalId), revision }, { session });
    if (!goal) {
      const exists = await SavingsGoal.exists(goalOwner(userId, goalId)).session(session);
      throw new AppError(exists ? 'This savings goal changed. Refresh and try again.' : 'Savings goal not found',
        exists ? HTTP_STATUS.CONFLICT : HTTP_STATUS.NOT_FOUND);
    }
    const removed = await SavingsGoalContribution.deleteMany(contributionOwner(userId, goalId), { session });
    return { id: String(goal._id), deleted: true, deletedContributions: removed.deletedCount };
  });
}

export async function listSavingsContributions(userId, goalId, { before, limit = SAVINGS_GOAL_LIMITS.defaultPageSize }) {
  await getOwnedGoal(userId, goalId);
  const filter = contributionOwner(userId, goalId);
  if (before) filter._id = { $lt: before };
  const rows = await SavingsGoalContribution.find(filter).sort({ _id: -1 }).limit(limit + 1).lean();
  const hasMore = rows.length > limit;
  return {
    items: rows.slice(0, limit).map(contributionDto),
    nextCursor: hasMore ? String(rows[limit - 1]._id) : null,
  };
}

export async function createSavingsContribution(userId, goalId, input, idempotencyKey) {
  const normalized = normalizedContributionInput(input);
  if (normalized.contributionDate.getTime() > new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())).getTime()) {
    throw new AppError('Contribution date cannot be in the future', HTTP_STATUS.BAD_REQUEST);
  }
  const replay = await getIdempotentContribution(userId, goalId, idempotencyKey, normalized);
  if (replay) return { contribution: contributionDto(replay), goal: await getGoalProgress(userId, goalId), replayed: true };

  let created;
  try {
    created = await withTransaction(async session => {
      const lockedGoal = await SavingsGoal.findOneAndUpdate(goalOwner(userId, goalId),
        { $inc: { revision: 1 } }, { returnDocument: 'after', session }).select('+idempotencyKeys').lean();
      if (!lockedGoal) throw new AppError('Savings goal not found', HTTP_STATUS.NOT_FOUND);
      const existing = await SavingsGoalContribution.findOne({ ...contributionOwner(userId, goalId), idempotencyKey })
        .session(session).lean();
      if (existing) {
        if (!sameContribution(existing, normalized)) {
          throw new AppError('Idempotency key was already used with different contribution details', HTTP_STATUS.CONFLICT);
        }
        return { row: existing, replayed: true };
      }
      if (lockedGoal.idempotencyKeys.includes(idempotencyKey)) {
        throw new AppError('This idempotency key was already used for a removed contribution', HTTP_STATUS.CONFLICT);
      }
      if (lockedGoal.idempotencyKeys.length >= SAVINGS_GOAL_LIMITS.contributionsPerGoal) {
        throw new AppError('This goal has reached the 500 contribution limit', HTTP_STATUS.CONFLICT);
      }
      const usedRows = await SavingsGoalContribution.find(contributionOwner(userId, goalId)).select('slot').session(session).lean();
      const used = new Set(usedRows.map(row => row.slot));
      const slot = Array.from({ length: SAVINGS_GOAL_LIMITS.contributionsPerGoal }, (_, index) => index).find(value => !used.has(value));
      if (slot === undefined) throw new AppError('This goal has reached the 500 contribution limit', HTTP_STATUS.CONFLICT);
      const [row] = await SavingsGoalContribution.create([{
        ...normalized, userId, goalId, slot, idempotencyKey,
        idempotencyPayloadHash: idempotencyPayloadHash(normalized), revision: 0,
      }], { session });
      await SavingsGoal.updateOne({ ...goalOwner(userId, goalId), revision: lockedGoal.revision },
        { $addToSet: { idempotencyKeys: idempotencyKey } }, { session });
      return { row: row.toObject(), replayed: false };
    });
  } catch (error) {
    if (error?.code !== SLOT_CONFLICT) throw error;
    const row = await getIdempotentContribution(userId, goalId, idempotencyKey, normalized);
    if (!row) throw new AppError('Contribution changed concurrently. Please try again.', HTTP_STATUS.CONFLICT);
    created = { row, replayed: true };
  }
  return { contribution: contributionDto(created.row), goal: await getGoalProgress(userId, goalId), replayed: created.replayed };
}

async function lockGoal(userId, goalId, session) {
  const goal = await SavingsGoal.findOneAndUpdate(goalOwner(userId, goalId),
    { $inc: { revision: 1 } }, { returnDocument: 'after', session }).lean();
  if (!goal) throw new AppError('Savings goal not found', HTTP_STATUS.NOT_FOUND);
  return goal;
}

export async function updateSavingsContribution(userId, goalId, contributionId, input) {
  const updated = await withTransaction(async session => {
    await lockGoal(userId, goalId, session);
    const filter = { ...contributionOwner(userId, goalId), _id: contributionId };
    const current = await SavingsGoalContribution.findOne(filter).session(session).lean();
    if (!current) throw new AppError('Savings contribution not found', HTTP_STATUS.NOT_FOUND);
    const updates = {};
    if (input.amountPaise !== undefined) updates.amountPaise = input.amountPaise;
    if (input.contributionDate !== undefined) updates.contributionDate = input.contributionDate;
    const unset = {};
    if (input.note !== undefined) {
      if (input.note) updates.note = input.note;
      else unset.note = 1;
    }
    if ((updates.contributionDate || current.contributionDate) > new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()))) {
      throw new AppError('Contribution date cannot be in the future', HTTP_STATUS.BAD_REQUEST);
    }
    const row = await SavingsGoalContribution.findOneAndUpdate({ ...filter, revision: input.revision },
      { $set: updates, ...(Object.keys(unset).length ? { $unset: unset } : {}), $inc: { revision: 1 } },
      { returnDocument: 'after', runValidators: true, session }).lean();
    if (!row) throw new AppError('This contribution changed. Refresh and try again.', HTTP_STATUS.CONFLICT);
    return row;
  });
  return { contribution: contributionDto(updated), goal: await getGoalProgress(userId, goalId) };
}

export async function deleteSavingsContribution(userId, goalId, contributionId, revision) {
  await withTransaction(async session => {
    await lockGoal(userId, goalId, session);
    const filter = { ...contributionOwner(userId, goalId), _id: contributionId };
    const exists = await SavingsGoalContribution.findOne(filter).select('_id').session(session).lean();
    if (!exists) throw new AppError('Savings contribution not found', HTTP_STATUS.NOT_FOUND);
    const removed = await SavingsGoalContribution.findOneAndDelete({ ...filter, revision }, { session });
    if (!removed) throw new AppError('This contribution changed. Refresh and try again.', HTTP_STATUS.CONFLICT);
  });
  return { goal: await getGoalProgress(userId, goalId) };
}
