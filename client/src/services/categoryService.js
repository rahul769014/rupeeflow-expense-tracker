import { apiRequest } from './apiClient.js';

/**
 * Fetches seeded categories (optionally filtered by 'income' | 'expense').
 * @param {'income' | 'expense'} [type]
 */
export async function fetchCategoriesApi(type) {
  const query = type ? `?type=${encodeURIComponent(type)}` : '';
  const response = await apiRequest(`/categories${query}`);
  return response.data.categories;
}
