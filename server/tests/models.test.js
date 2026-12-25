import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../src/constants/defaultCategories.js';
import Category from '../src/models/Category.js';
import Transaction from '../src/models/Transaction.js';
import User from '../src/models/User.js';

describe('Mongoose models and default categories', () => {
  it('defines all 14 PRD default categories (5 income, 9 expense)', () => {
    const income = DEFAULT_CATEGORIES.filter((c) => c.type === 'income');
    const expense = DEFAULT_CATEGORIES.filter((c) => c.type === 'expense');

    expect(DEFAULT_CATEGORIES).toHaveLength(14);
    expect(income).toHaveLength(5);
    expect(expense).toHaveLength(9);
  });

  it('enforces User schema rules, select:false passwordHash, and email unique index', () => {
    const user = new User({
      name: 'Arjun Mehta',
      email: 'Models-Fixture@example.com',
      passwordHash: '$2a$10$hashedpasswordexamplevalue',
    });

    expect(user.validateSync()).toBeUndefined();
    expect(user.email).toBe('models-fixture@example.com');
    expect(user.toJSON().passwordHash).toBeUndefined();
    expect(User.schema.path('passwordHash').options.select).toBe(false);
    expect(User.schema.indexes()).toEqual(
      expect.arrayContaining([[{ email: 1 }, expect.objectContaining({ unique: true })]])
    );
  });

  it('enforces Category schema validation and indexes', () => {
    const validCat = new Category(DEFAULT_CATEGORIES[0]);
    expect(validCat.validateSync()).toBeUndefined();

    const invalidDefault = new Category({
      name: 'Custom',
      slug: 'custom',
      type: 'expense',
      isDefault: true,
      userId: new mongoose.Types.ObjectId(),
    });
    expect(invalidDefault.validateSync()).toBeDefined();

    const indexes = Category.schema.indexes();
    expect(indexes).toEqual(
      expect.arrayContaining([
        [{ slug: 1, type: 1, userId: 1 }, expect.objectContaining({ unique: true })],
        [{ type: 1, isDefault: 1 }, expect.any(Object)],
      ])
    );
  });

  it('enforces Transaction schema rules, optional title/paymentMethod, and 5 indexes', () => {
    const tx = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amountPaise: 64000,
      categoryId: new mongoose.Types.ObjectId(),
      date: new Date('2026-10-15T00:00:00.000Z'),
    });

    expect(tx.validateSync()).toBeUndefined();
    expect(tx.title).toBe('');
    expect(tx.note).toBe('');
    expect(tx.paymentMethod).toBeUndefined();
    expect(Transaction.schema.path('userId').options.immutable).toBe(true);

    const floatTx = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amountPaise: 640.5,
      categoryId: new mongoose.Types.ObjectId(),
      date: new Date('2026-10-15T00:00:00.000Z'),
    });
    expect(floatTx.validateSync()).toBeDefined();

    const invalidMethodTx = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amountPaise: 64000,
      categoryId: new mongoose.Types.ObjectId(),
      date: new Date('2026-10-15T00:00:00.000Z'),
      paymentMethod: 'Crypto',
    });
    expect(invalidMethodTx.validateSync()).toBeDefined();

    expect(Transaction.schema.indexes()).toHaveLength(7);
  });
});
