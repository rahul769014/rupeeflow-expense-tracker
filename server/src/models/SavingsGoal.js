import mongoose from 'mongoose';
import { MAX_AMOUNT_PAISE } from '../utils/money.js';

const goalSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  slot: { type: Number, required: true, min: 0, max: 19, immutable: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
  targetPaise: {
    type: Number, required: true, min: 1, max: MAX_AMOUNT_PAISE,
    validate: { validator: Number.isSafeInteger, message: 'Target must be a safe integer in paise' },
  },
  targetDate: {
    type: Date, default: null,
    validate: { validator: value => value === null || (value instanceof Date && !Number.isNaN(value.getTime()) &&
      value.getUTCHours() === 0 && value.getUTCMinutes() === 0 && value.getUTCSeconds() === 0 && value.getUTCMilliseconds() === 0),
    message: 'Target date must be a UTC calendar date' },
  },
  revision: { type: Number, default: 0, min: 0 },
  idempotencyKeys: { type: [String], default: [], select: false,
    validate: { validator: value => value.length <= 500, message: 'Savings goal contribution limit reached' } },
}, { timestamps: true, versionKey: false, collection: 'savingsGoals' });

goalSchema.index({ userId: 1, slot: 1 }, { unique: true });
goalSchema.index({ userId: 1, _id: -1 });

export default mongoose.models.SavingsGoal || mongoose.model('SavingsGoal', goalSchema);
