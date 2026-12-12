import crypto from 'crypto';
import { SyncSaleInput } from '../validation/sale.schema.js';

/**
 * Menghasilkan hash SHA-256 deterministik dari muatan transaksi penjualan
 * untuk mendeteksi jika idempotencyKey yang sama digunakan ulang dengan payload berbeda.
 */
export function computeSalePayloadHash(input: SyncSaleInput): string {
  const normalizedItems = [...input.items]
    .map((item) => ({
      productId: item.productId,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

  const canonicalObject = {
    clientTransactionId: input.clientTransactionId,
    paymentMethod: input.paymentMethod.toUpperCase(),
    transactionDate: new Date(input.transactionDate).toISOString(),
    items: normalizedItems,
  };

  return crypto
    .createHash('sha256')
    .update(JSON.stringify(canonicalObject))
    .digest('hex');
}