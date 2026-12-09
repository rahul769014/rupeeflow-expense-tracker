import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { connectDB, disconnectDB } from '../config/db.js';
import { DEFAULT_CATEGORIES } from '../constants/defaultCategories.js';
import Category from '../models/Category.js';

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
    const summary = await seedDefaultCategories();
    console.log(
      `Category seed complete: ${summary.upsertedCount} inserted, ${summary.matchedCount} matched, ${summary.totalDefaultCount} total defaults.`
    );
  } catch (err) {
    console.error('Category seed failed:', err.message);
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
