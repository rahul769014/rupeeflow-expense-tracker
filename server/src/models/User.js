import mongoose from 'mongoose';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const photoSchema = new mongoose.Schema({
  publicId: { type: String, required: true },
  version: { type: Number, required: true },
  revision: { type: String, required: true },
}, { _id: false });
const cleanupSchema = new mongoose.Schema({
  publicId: { type: String, required: true },
  notBefore: { type: Date, required: true },
}, { _id: false });

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name must not exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      maxlength: [254, 'Email must not exceed 254 characters'],
      match: [EMAIL_REGEX, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    sessionVersion: { type: Number, default: 0, min: 0 },
    isDemoSession: { type: Boolean, default: false },
    demoExpiresAt: { type: Date, default: null },
    moneyGuideConversationCount: { type: Number, default: 0, min: 0, select: false },
    moneyGuideConversationBytes: { type: Number, default: 0, min: 0, select: false },
    profilePhoto: { type: photoSchema, default: null },
    photoCleanup: { type: [cleanupSchema], default: [], select: false },
    isPro: {
      type: Boolean,
      default: false,
    },
    proUpgradedAt: {
      type: Date,
      default: null,
    },
    proExpiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.profilePhoto;
        delete ret.photoCleanup;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.profilePhoto;
        delete ret.photoCleanup;
        return ret;
      },
    },
  }
);

userSchema.index({ email: 1 }, { unique: true });

const User = mongoose.model('User', userSchema);

export default User;
