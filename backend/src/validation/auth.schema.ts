import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Format email tidak valid').trim().toLowerCase(),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

export const registerSchema = z.object({
  name: z.string().min(2, 'Nama toko/kasir minimal 2 karakter').max(100).trim(),
  email: z.string().email('Format email tidak valid').trim().toLowerCase(),
  password: z.string().min(6, 'Password minimal 6 karakter').max(100),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;