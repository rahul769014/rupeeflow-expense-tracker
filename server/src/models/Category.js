import mongoose from 'mongoose';

const SLUG_REGEX = /^[a-z0-9-]+$/;

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: [1, 'Category name must be at least 1 character'],
      maxlength: [50, 'Category name must not exceed 50 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      trim: true,
      lowercase: true,
      maxlength: [60, 'Category slug must not exceed 60 characters'],
      match: [SLUG_REGEX, 'Category slug must contain lowercase letters, numbers, and hyphens only'],
    },
    type: {
      type: String,
      required: [true, 'Category type is required'],
      enum: {
        values: ['income', 'expense'],
        message: 'Category type must be either income or expense',
      },
    },
    isDefault: {
      type: Boolean,
      required: true,
      default: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      validate: {
        validator(value) {
          if (this.isDefault && value !== null) {
            return false;
          }
          return true;
        },
        message: 'Default system categories must have userId set to null',
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

categorySchema.index({ slug: 1, type: 1, userId: 1 }, { unique: true });
categorySchema.index({ type: 1, isDefault: 1 });

const Category = mongoose.model('Category', categorySchema);

export default Category;
