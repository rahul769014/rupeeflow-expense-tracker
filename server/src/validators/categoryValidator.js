import { z } from 'zod';

export const listCategoriesQuerySchema = z.object({
  type: z
    .enum(['income', 'expense'], {
      error: 'Category type must be income or expense',
    })
    .optional(),
});
