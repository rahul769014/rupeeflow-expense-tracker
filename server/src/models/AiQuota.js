import mongoose from 'mongoose';

const quotaSampleSchema = new mongoose.Schema({ at: { type: Date, required: true },
  units: { type: Number, required: true, min: 1 } }, { _id: false });

const aiQuotaSchema = new mongoose.Schema({
  scope: { type: String, enum: ['user', 'global', 'providerWindow'], required: true },
  metric: { type: String, enum: ['applicationDaily', 'providerRpd', 'providerRpm', 'providerInputTpm'], default: null },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, immutable: true },
  windowStart: { type: Date, required: true, immutable: true },
  windowEnd: { type: Date, required: true, immutable: true },
  used: { type: Number, required: true, default: 0, min: 0 },
  reservationHashes: { type: [String], default: undefined, select: false },
  samples: { type: [quotaSampleSchema], default: undefined, select: false },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, versionKey: false, collection: 'aiQuotas' });

aiQuotaSchema.index({ scope: 1, userId: 1, windowStart: 1 }, {
  unique: true, partialFilterExpression: { scope: 'user' },
});
aiQuotaSchema.index({ scope: 1, metric: 1, windowStart: 1 }, {
  unique: true, partialFilterExpression: { scope: 'global' },
});
aiQuotaSchema.index({ scope: 1, metric: 1 }, {
  unique: true, partialFilterExpression: { scope: 'providerWindow' },
});
aiQuotaSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.AiQuota || mongoose.model('AiQuota', aiQuotaSchema);
