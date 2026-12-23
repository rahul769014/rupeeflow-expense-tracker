import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      immutable: true,
    },
    razorpayOrderId: {
      type: String,
      required: [true, 'Razorpay order ID is required'],
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: null,
    },
    razorpaySignature: {
      type: String,
      trim: true,
      default: null,
      select: false,
    },
    amount: {
      type: Number,
      required: [true, 'Payment amount in paise is required'],
      min: [1, 'Payment amount must be positive'],
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      uppercase: true,
      trim: true,
    },
    receipt: {
      type: String,
      required: [true, 'Payment receipt is required'],
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ['created', 'pending', 'paid', 'failed', 'cancelled'],
        message: 'Status must be created, pending, paid, failed, or cancelled',
      },
      default: 'created',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    lastReconciledAt: {
      type: Date,
      default: null,
    },
    checkoutClosedAt: {
      type: Date,
      default: null,
    },
    lastAttemptPaymentId: {
      type: String,
      trim: true,
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: ['card', 'netbanking', 'upi', 'wallet', 'emi', null],
      default: null,
    },
    reconciliationVersion: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

paymentSchema.index({ razorpayOrderId: 1 }, { unique: true });
paymentSchema.index({ userId: 1, createdAt: -1 });
// One gateway payment may fulfill only one order.
paymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: 'string' } } });

const Payment = mongoose.model('Payment', paymentSchema);

export default Payment;
