import mongoose from 'mongoose';

const MAX_AMOUNT_PAISE = 100000000000;

const budgetSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    immutable: true,
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: true,
  },
  periodStart: {
    type: Date,
    required: true,
    validate: {
      validator(value) {
        return value instanceof Date && !Number.isNaN(value.getTime()) &&
          value.getUTCDate() === 1 && value.getUTCHours() === 0 &&
          value.getUTCMinutes() === 0 && value.getUTCSeconds() === 0 &&
          value.getUTCMilliseconds() === 0;
      },
      message: 'Budget period must start at UTC month boundary',
    },
  },
  limitPaise: {
    type: Number,
    required: true,
    min: 1,
    max: MAX_AMOUNT_PAISE,
    validate: {
      validator(value) {
        return Number.isSafeInteger(value) && value >= 1 && value <= MAX_AMOUNT_PAISE;
      },
      message: 'Budget limit must be a positive safe integer in paise',
    },
  },
}, { timestamps: true, versionKey: false });

budgetSchema.index({ userId: 1, periodStart: 1, categoryId: 1 }, { unique: true });

const Budget = mongoose.model('Budget', budgetSchema);

export default Budget;
