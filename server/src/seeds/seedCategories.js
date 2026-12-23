import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { connectDB, disconnectDB } from '../config/db.js';
import { DEFAULT_CATEGORIES } from '../constants/defaultCategories.js';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { rupeesToPaise } from '../utils/money.js';

export const DEMO_USER_CREDENTIALS = Object.freeze({
  name: 'Aarav Sharma',
  email: 'demo@rupeeflow.app',
  password: 'Demo@1234',
});

function buildUtcMonthDate(monthOffset, preferredDay, referenceDate = new Date()) {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth() + monthOffset;
  const monthStart = new Date(Date.UTC(year, month, 1));
  const targetYear = monthStart.getUTCFullYear();
  const targetMonth = monthStart.getUTCMonth();

  const lastDayOfMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const maxAllowedDay = monthOffset === 0 ? referenceDate.getUTCDate() : lastDayOfMonth;
  const safeDay = Math.max(1, Math.min(preferredDay, maxAllowedDay, lastDayOfMonth));

  return new Date(Date.UTC(targetYear, targetMonth, safeDay));
}

export function buildDemoTransactions(categoryMap, userId, referenceDate = new Date()) {
  const entries = [
    // Previous month
    {
      type: 'income',
      slug: 'salary',
      title: 'Monthly Salary',
      amount: '65000.00',
      monthOffset: -1,
      day: 1,
      paymentMethod: 'Digital / UPI',
      note: 'Primary software engineering payroll',
    },
    {
      type: 'income',
      slug: 'freelance',
      title: 'UI Design Retainer',
      amount: '12500.00',
      monthOffset: -1,
      day: 14,
      paymentMethod: 'Digital / UPI',
      note: 'Landing page polish sprint',
    },
    {
      type: 'expense',
      slug: 'housing-rent',
      title: 'Apartment Rent',
      amount: '16500.00',
      monthOffset: -1,
      day: 3,
      paymentMethod: 'Digital / UPI',
      note: 'Monthly house rent',
    },
    {
      type: 'expense',
      slug: 'utilities',
      title: 'Electricity & Fiber Internet',
      amount: '2450.00',
      monthOffset: -1,
      day: 8,
      paymentMethod: 'Digital / UPI',
      note: 'BESCOM + ACT Fibernet',
    },
    {
      type: 'expense',
      slug: 'food-and-dining',
      title: 'Swiggy & Weekly Groceries',
      amount: '3890.50',
      monthOffset: -1,
      day: 11,
      paymentMethod: 'Digital / UPI',
      note: 'Fresh produce and dinner orders',
    },
    {
      type: 'expense',
      slug: 'transportation',
      title: 'Metro Card & Cab Rides',
      amount: '1620.00',
      monthOffset: -1,
      day: 16,
      paymentMethod: 'Cash',
      note: 'Daily office commute',
    },
    {
      type: 'expense',
      slug: 'entertainment',
      title: 'Movie Night & Streaming',
      amount: '1299.00',
      monthOffset: -1,
      day: 21,
      paymentMethod: 'Digital / UPI',
      note: 'Weekend cinema + OTT renewal',
    },

    // Current month
    {
      type: 'income',
      slug: 'salary',
      title: 'Monthly Salary',
      amount: '68000.00',
      monthOffset: 0,
      day: 1,
      paymentMethod: 'Digital / UPI',
      note: 'Monthly payroll deposit',
    },
    {
      type: 'income',
      slug: 'freelance',
      title: 'Frontend Consulting',
      amount: '15000.00',
      monthOffset: 0,
      day: 5,
      paymentMethod: 'Digital / UPI',
      note: 'Dashboard performance audit',
    },
    {
      type: 'income',
      slug: 'investment',
      title: 'Index Fund Dividend',
      amount: '2450.00',
      monthOffset: 0,
      day: 4,
      paymentMethod: 'Digital / UPI',
      note: 'Quarterly mutual fund payout',
    },
    {
      type: 'expense',
      slug: 'housing-rent',
      title: 'Apartment Rent',
      amount: '16500.00',
      monthOffset: 0,
      day: 2,
      paymentMethod: 'Digital / UPI',
      note: 'Monthly house rent',
    },
    {
      type: 'expense',
      slug: 'utilities',
      title: 'Electricity & Wi-Fi Bill',
      amount: '2680.00',
      monthOffset: 0,
      day: 6,
      paymentMethod: 'Digital / UPI',
      note: 'Power + broadband invoice',
    },
    {
      type: 'expense',
      slug: 'food-and-dining',
      title: 'Fresh Produce & Dining',
      amount: '2840.50',
      monthOffset: 0,
      day: 7,
      paymentMethod: 'Digital / UPI',
      note: 'Supermarket groceries and lunch',
    },
    {
      type: 'expense',
      slug: 'transportation',
      title: 'Metro Pass & Auto Fare',
      amount: '1450.00',
      monthOffset: 0,
      day: 8,
      paymentMethod: 'Cash',
      note: 'Local transit recharge',
    },
    {
      type: 'expense',
      slug: 'entertainment',
      title: 'Weekend Concert & Cinema',
      amount: '1890.00',
      monthOffset: 0,
      day: 8,
      paymentMethod: 'Digital / UPI',
      note: 'Live show tickets',
    },
  ];

  return entries.map((entry) => {
    const category = categoryMap.get(`${entry.type}:${entry.slug}`);
    if (!category) {
      throw new Error(`Missing default category ${entry.type}:${entry.slug} for demo seed`);
    }

    return {
      userId,
      type: entry.type,
      title: entry.title,
      amountPaise: rupeesToPaise(entry.amount),
      categoryId: category._id,
      date: buildUtcMonthDate(entry.monthOffset, entry.day, referenceDate),
      paymentMethod: entry.paymentMethod,
      note: entry.note,
    };
  });
}

/**
 * Idempotently ensures default categories and the portfolio demo user exist.
 * When resetExistingTransactions is true, wipes and re-seeds ONLY demo@rupeeflow.app's transactions.
 * Never modifies or deletes data for any other user account.
 * @param {{ resetExistingTransactions?: boolean }} [options]
 * @returns {Promise<{ userCreated: boolean, transactionsInserted: number, totalDemoTransactions: number }>}
 */
export async function resetDemoAccount({ resetExistingTransactions = true } = {}) {
  await seedDefaultCategories();

  const normalizedEmail = DEMO_USER_CREDENTIALS.email.toLowerCase();
  let demoUser = await User.findOne({ email: normalizedEmail });
  let userCreated = false;

  if (!demoUser) {
    const passwordHash = await bcrypt.hash(DEMO_USER_CREDENTIALS.password, 10);
    demoUser = await User.create({
      name: DEMO_USER_CREDENTIALS.name,
      email: normalizedEmail,
      passwordHash,
    });
    userCreated = true;
  }

  let existingTxCount = await Transaction.countDocuments({ userId: demoUser._id });
  let transactionsInserted = 0;

  if (resetExistingTransactions && existingTxCount > 0) {
    await Transaction.deleteMany({ userId: demoUser._id });
    existingTxCount = 0;
  }

  if (existingTxCount === 0) {
    const defaultCategories = await Category.find({ isDefault: true, userId: null }).lean();
    const categoryMap = new Map(
      defaultCategories.map((cat) => [`${cat.type}:${cat.slug}`, cat])
    );

    const demoDocs = buildDemoTransactions(categoryMap, demoUser._id);
    const inserted = await Transaction.insertMany(demoDocs, { ordered: true });
    transactionsInserted = inserted.length;
  }

  const totalDemoTransactions = await Transaction.countDocuments({ userId: demoUser._id });

  return {
    userCreated,
    transactionsInserted,
    totalDemoTransactions,
  };
}

/**
 * Idempotently seeds the portfolio demo user and sample transactions without wiping existing demo data.
 * @returns {Promise<{ userCreated: boolean, transactionsInserted: number, totalDemoTransactions: number }>}
 */
export async function seedDemoAccount() {
  return resetDemoAccount({ resetExistingTransactions: false });
}

/**
 * Idempotently seeds the 14 default PRD categories into MongoDB.
 * Safe to run multiple times without creating duplicate documents.
 * @returns {Promise<{ upsertedCount: number, matchedCount: number, totalDefaultCount: number }>}
 */
export async function seedDefaultCategories() {
  const operations = DEFAULT_CATEGORIES.map((category) => ({
    updateOne: {
      filter: {
        slug: category.slug,
        type: category.type,
        userId: null,
      },
      update: {
        $set: {
          name: category.name,
          slug: category.slug,
          type: category.type,
          isDefault: true,
          userId: null,
        },
      },
      upsert: true,
    },
  }));

  const result = await Category.bulkWrite(operations, { ordered: true });
  const totalDefaultCount = await Category.countDocuments({ isDefault: true, userId: null });

  return {
    upsertedCount: result.upsertedCount || 0,
    matchedCount: result.matchedCount || 0,
    totalDefaultCount,
  };
}

async function runSeedCli() {
  try {
    await connectDB();
    const categorySummary = await seedDefaultCategories();
    const demoSummary = await seedDemoAccount();
    console.log(
      `Category seed complete: ${categorySummary.upsertedCount} inserted, ${categorySummary.matchedCount} matched, ${categorySummary.totalDefaultCount} total defaults.`
    );
    console.log(
      `Demo account seed complete: userCreated=${demoSummary.userCreated}, transactionsInserted=${demoSummary.transactionsInserted}, totalDemoTransactions=${demoSummary.totalDemoTransactions}.`
    );
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runSeedCli();
}
