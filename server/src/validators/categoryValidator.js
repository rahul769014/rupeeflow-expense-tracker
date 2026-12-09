import { z } from 'zod';

export const listCategoriesQuerySchema = z.object({
  type: z
    .enum(['income', 'expense'], {
      errorMap: () => ({ message: 'Category type must be income or expense' }),
    })
    .optional(),
});
