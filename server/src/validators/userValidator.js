import { z } from 'zod';
import { nameSchema, strongPasswordSchema } from './authValidator.js';

export const updateProfileSchema = z.object({
  name: nameSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: (issue) => issue.input === undefined ? 'Current password is required' : undefined })
      .min(1, 'Current password is required'),
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string({ error: (issue) => issue.input === undefined ? 'Please confirm your new password' : undefined }),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from current password',
    path: ['newPassword'],
  });
