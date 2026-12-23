import { z } from 'zod';

export const nameSchema = z
  .string({ error: (issue) => issue.input === undefined ? 'Name is required' : undefined })
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(80, 'Name must not exceed 80 characters');

export const emailSchema = z
  .string({ error: (issue) => issue.input === undefined ? 'Email is required' : undefined })
  .trim()
  .toLowerCase()
  .max(254, 'Email must not exceed 254 characters')
  .email('Please provide a valid email address');

export const strongPasswordSchema = z
  .string({ error: (issue) => issue.input === undefined ? 'Password is required' : undefined })
  .min(8, 'Password must be at least 8 characters')
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') <= 72,
    'Password must not exceed 72 UTF-8 bytes'
  )
  .refine((val) => /[A-Za-z]/.test(val), 'Password must contain at least one letter')
  .refine((val) => /\d/.test(val), 'Password must contain at least one number');

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string({ error: (issue) => issue.input === undefined ? 'Please confirm your password' : undefined }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: (issue) => issue.input === undefined ? 'Password is required' : undefined }).min(1, 'Password is required'),
});
