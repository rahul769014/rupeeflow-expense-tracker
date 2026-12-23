import mongoose from 'mongoose';
import { MAX_AMOUNT_PAISE } from '../utils/money.js';

const contributionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  goalId: { type: mongoose.Schema.Types.ObjectId, ref: 'SavingsGoal', required: true, immutable: true },
  slot: { type: Number, required: true, min: 0, max: 499, immutable: true },
  amountPaise: {
    type: Number, required: true, min: 1, max: MAX_AMOUNT_PAISE,
    validate: { validator: Number.isSafeInteger, message: 'Contribution must be a safe integer in paise' },
  },
  contributionDate: {
    type: Date, required: true,
    validate: { validator: value => value instanceof Date && !Number.isNaN(value.getTime()) &&
      value.getUTCHours() === 0 && value.getUTCMinutes() === 0 && value.getUTCSeconds() === 0 && value.getUTCMilliseconds() === 0,
    message: 'Contribution date must be a UTC calendar date' },
  },
  note: { type: String, trim: true, maxlength: 160, default: undefined },
  idempotencyKey: { type: String, required: true, immutable: true, maxlength: 64 },
  idempotencyPayloadHash: { type: String, required: true, immutable: true, match: /^[a-f0-9]{64}$/ },
  revision: { type: Number, required: true, default: 0, min: 0 },
}, { timestamps: true, versionKey: false, collection: 'savingsGoalContributions' });

contributionSchema.index({ userId: 1, goalId: 1, slot: 1 }, { unique: true });
contributionSchema.index({ userId: 1, goalId: 1, idempotencyKey: 1 }, { unique: true });
contributionSchema.index({ userId: 1, goalId: 1, _id: -1 });

export default mongoose.models.SavingsGoalContribution || mongoose.model('SavingsGoalContribution', contributionSchema);
