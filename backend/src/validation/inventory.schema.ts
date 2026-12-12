import { z } from 'zod';

export const stockInSchema = z.object({
  productId: z.string().uuid('ID produk tidak valid'),
  quantity: z.coerce.number().int('Jumlah harus bilangan bulat').positive('Jumlah stok masuk harus lebih dari 0'),
  referenceId: z.string().max(100).trim().optional(),
  notes: z.string().min(3, 'Alasan/catatan minimal 3 karakter').max(255).trim(),
});

export const stockAdjustmentSchema = z.object({
  productId: z.string().uuid('ID produk tidak valid'),
  newStock: z.coerce.number().int('Stok baru harus bilangan bulat').min(0, 'Stok tidak boleh negatif'),
  referenceId: z.string().max(100).trim().optional(),
  notes: z.string().min(3, 'Alasan penyesuaian stok wajib diisi (minimal 3 karakter)').max(255).trim(),
});

export type StockInInput = z.infer<typeof stockInSchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;