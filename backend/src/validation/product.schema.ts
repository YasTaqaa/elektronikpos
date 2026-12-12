import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z.string().min(2, 'SKU minimal 2 karakter').max(50).trim().toUpperCase(),
  name: z.string().min(2, 'Nama produk minimal 2 karakter').max(150).trim(),
  category: z.string().min(2, 'Kategori minimal 2 karakter').max(80).trim(),
  costPrice: z.coerce.number().min(0, 'Harga modal tidak boleh negatif'),
  sellPrice: z.coerce.number().min(0, 'Harga jual tidak boleh negatif'),
  stock: z.coerce.number().int('Stok harus bilangan bulat').min(0, 'Stok awal minimal 0').default(0),
  minStock: z.coerce.number().int('Stok minimum harus bilangan bulat').min(0).default(5),
});

export const updateProductSchema = z.object({
  sku: z.string().min(2).max(50).trim().toUpperCase().optional(),
  name: z.string().min(2).max(150).trim().optional(),
  category: z.string().min(2).max(80).trim().optional(),
  costPrice: z.coerce.number().min(0).optional(),
  sellPrice: z.coerce.number().min(0).optional(),
  minStock: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;