import mongoose from 'mongoose';

const MAX_AMOUNT_PAISE = 100000000000;

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      immutable: true,
    },
    type: {
      type: String,
      required: [true, 'Transaction type is required'],
      enum: {
        values: ['income', 'expense'],
        message: 'Transaction type must be either income or expense',
      },
    },
    title: {
      type: String,
      trim: true,
      maxlength: [120, 'Title must not exceed 120 characters'],
      default: '',
    },
    amountPaise: {
      type: Number,
      required: [true, 'Amount in paise is required'],
      min: [1, 'Amount must be at least 1 paisa'],
      max: [MAX_AMOUNT_PAISE, 'Amount exceeds maximum allowed limit'],
      validate: {
        validator(value) {
          return (
            Number.isInteger(value) &&
            Number.isSafeInteger(value) &&
            value >= 1 &&
            value <= MAX_AMOUNT_PAISE
          );
        },
        message: 'amountPaise must be a positive safe integer within allowed limits',
      },
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category reference is required'],
    },
    date: {
      type: Date,
      required: [true, 'Transaction date is required'],
      validate: {
        validator(value) {
          return value instanceof Date && !Number.isNaN(value.getTime());
        },
        message: 'Transaction date must be a valid date',
      },
    },
    paymentMethod: {
      type: String,
      enum: {
        values: ['Cash', 'Digital / UPI'],
        message: 'Payment method must be Cash or Digital / UPI',
      },
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, 'Note must not exceed 500 characters'],
      default: '',
    },
    deletedAt: { type: Date, default: null },
    revision: { type: Number, default: 0, min: 0 },
    correctionHistory: [{
      _id: false,
      at: { type: Date, required: true },
      before: { type: mongoose.Schema.Types.Mixed, required: true },
      after: { type: mongoose.Schema.Types.Mixed, required: true },
    }],
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

transactionSchema.index({ userId: 1, date: -1, _id: -1 });
transactionSchema.index({ userId: 1, type: 1, date: -1 });
transactionSchema.index({ userId: 1, categoryId: 1, date: -1 });
transactionSchema.index(
  { userId: 1, paymentMethod: 1, date: -1 },
  { partialFilterExpression: { paymentMethod: { $exists: true } } }
);
transactionSchema.index(
  { userId: 1, amountPaise: -1, _id: -1 },
  { partialFilterExpression: { deletedAt: null } }
);
transactionSchema.index({ userId: 1, deletedAt: -1 });
transactionSchema.index({ deletedAt: 1 }, { sparse: true });

const Transaction = mongoose.model('Transaction', transactionSchema);

export default Transaction;
