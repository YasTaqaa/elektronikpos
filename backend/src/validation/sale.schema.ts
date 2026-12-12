import { z } from 'zod';

export const syncSaleItemSchema = z.object({
  productId: z.string().uuid('ID produk tidak valid'),
  quantity: z.coerce.number().int('Kuantitas harus bilangan bulat').positive('Kuantitas minimal 1'),
  unitPrice: z.coerce.number().min(0, 'Harga satuan tidak boleh negatif'),
});

export const syncSaleSchema = z.object({
  clientTransactionId: z.string().uuid('clientTransactionId harus berupa UUID valid'),
  idempotencyKey: z.string().uuid('idempotencyKey harus berupa UUID valid'),
  transactionDate: z.string().datetime({ message: 'Format tanggal transaksi harus ISO-8601' }),
  paymentMethod: z.string().min(2).max(30).trim().toUpperCase().default('CASH'),
  items: z.array(syncSaleItemSchema).min(1, 'Transaksi harus memiliki minimal 1 item produk'),
});

export type SyncSaleInput = z.infer<typeof syncSaleSchema>;