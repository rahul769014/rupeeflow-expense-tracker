import Category from '../models/Category.js';

/**
 * Serializes a Category document into a clean API DTO.
 * @param {import('mongoose').Document & { _id: any, name: string, slug: string, type: string, isDefault: boolean }} category
 */
export function toCategoryDto(category) {
  return {
    id: String(category._id),
    name: category.name,
    slug: category.slug,
    type: category.type,
    isDefault: Boolean(category.isDefault),
  };
}

/**
 * Lists seeded default categories (and future user-owned categories) scoped cleanly.
 * In MVP, only default system categories (isDefault: true, userId: null) exist.
 * @param {string} userId
 * @param {{ type?: 'income' | 'expense' }} [filters]
 */
export async function listCategories(userId, filters = {}) {
  const query = {
    $or: [{ isDefault: true, userId: null }, { userId }],
  };

  if (filters.type) {
    query.type = filters.type;
  }

  const categories = await Category.find(query).sort({ type: 1, name: 1 });
  return categories.map(toCategoryDto);
}
