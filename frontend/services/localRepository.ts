import { v4 as uuidv4 } from 'uuid';
import { db, LocalSaleRow, LocalSaleItemRow } from '@/lib/db';
import { apiFetch } from '@/services/apiClient';
import { CartItem, Product, SaleRecord, OutboxItem } from '@/types';

/**
 * Mengambil produk terbaru dari server (jika online) dan menyimpannya ke IndexedDB.
 * Jika offline atau jaringan gagal, otomatis mengembalikan data dari products_cache lokal.
 */
export async function syncProductsFromServer(): Promise<Product[]> {
  try {
    const remoteProducts = await apiFetch<Product[]>('/products');

    // Pertahankan stok lokal yang belum tersinkron (pending outbox) agar tidak tertimpa sebelum sync selesai
    const pendingOutbox = await db.sync_outbox
      .where('status')
      .anyOf(['pending', 'syncing', 'retry_wait'])
      .toArray();

    const reservedQtyMap = new Map<string, number>();
    for (const job of pendingOutbox) {
      for (const item of job.payload.items) {
        reservedQtyMap.set(
          item.productId,
          (reservedQtyMap.get(item.productId) || 0) + item.quantity
        );
      }
    }

    const adjustedProducts = remoteProducts.map((prod) => {
      const reserved = reservedQtyMap.get(prod.id) || 0;
      return {
        ...prod,
        stock: Math.max(0, prod.stock - reserved),
      };
    });

    await db.transaction('rw', db.products_cache, async () => {
      await db.products_cache.clear();
      await db.products_cache.bulkPut(adjustedProducts);
    });

    return adjustedProducts;
  } catch {
    return db.products_cache.orderBy('name').toArray();
  }
}

/**
 * Menyimpan transaksi penjualan secara ATOMIK ke IndexedDB:
 * 1. Validasi stok lokal di products_cache
 * 2. Simpan header ke sales_local
 * 3. Simpan detail item ke sale_items_local
 * 4. Kurangi stok lokal di products_cache
 * 5. Tambahkan antrean ke sync_outbox + catat sync_logs
 */
export async function createOfflineSaleAtomic(params: {
  cart: CartItem[];
  paymentMethod: string;
}): Promise<SaleRecord> {
  const { cart, paymentMethod } = params;

  if (cart.length === 0) {
    throw new Error('Keranjang belanja masih kosong');
  }

  const clientTransactionId = uuidv4();
  const idempotencyKey = uuidv4();
  const nowIso = new Date().toISOString();

  const totalAmount = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  return db.transaction(
    'rw',
    [db.products_cache, db.sales_local, db.sale_items_local, db.sync_outbox, db.sync_logs],
    async () => {
      // 1. Validasi ketersediaan stok lokal untuk seluruh item
      for (const item of cart) {
        const localProduct = await db.products_cache.get(item.productId);
        if (!localProduct) {
          throw new Error(`Produk "${item.name}" tidak ditemukan di cache lokal.`);
        }
        if (localProduct.stock < item.quantity) {
          throw new Error(
            `Stok lokal "${localProduct.name}" tidak mencukupi (tersedia: ${localProduct.stock}, diminta: ${item.quantity}).`
          );
        }
      }

      // 2. Kurangi stok lokal di products_cache
      for (const item of cart) {
        const localProduct = (await db.products_cache.get(item.productId))!;
        await db.products_cache.update(item.productId, {
          stock: localProduct.stock - item.quantity,
          updatedAt: nowIso,
        });
      }

      // 3. Simpan header transaksi ke sales_local
      const saleRow: LocalSaleRow = {
        id: clientTransactionId,
        clientTransactionId,
        idempotencyKey,
        totalAmount,
        paymentMethod,
        transactionDate: nowIso,
        syncStatus: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.sales_local.add(saleRow);

      // 4. Simpan item transaksi ke sale_items_local
      const saleItemRows: LocalSaleItemRow[] = cart.map((item) => ({
        id: uuidv4(),
        saleId: clientTransactionId,
        productId: item.productId,
        productNameSnapshot: item.name,
        unitPriceSnapshot: item.unitPrice,
        quantity: item.quantity,
        subtotal: item.unitPrice * item.quantity,
      }));
      await db.sale_items_local.bulkAdd(saleItemRows);

      // 5. Tambahkan ke antrean sync_outbox (Outbox Pattern)
      const outboxEntry: OutboxItem = {
        entityType: 'SALE',
        entityId: clientTransactionId,
        idempotencyKey,
        endpoint: '/sales/sync',
        method: 'POST',
        payload: {
          clientTransactionId,
          idempotencyKey,
          transactionDate: nowIso,
          paymentMethod,
          items: cart.map((c) => ({
            productId: c.productId,
            quantity: c.quantity,
            unitPrice: c.unitPrice,
          })),
        },
        status: 'pending',
        retryCount: 0,
        nextRetryAt: null,
        lastError: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.sync_outbox.add(outboxEntry);

      // 6. Catat log audit sinkronisasi lokal
      await db.sync_logs.add({
        entityId: clientTransactionId,
        idempotencyKey,
        action: 'ENQUEUED',
        message: `Transaksi lokal tersimpan (${cart.length} item, Total: Rp ${totalAmount.toLocaleString('id-ID')}) dan masuk antrean outbox.`,
        timestamp: nowIso,
      });

      return {
        ...saleRow,
        items: saleItemRows,
      };
    }
  );
}

/**
 * Mengambil seluruh daftar penjualan lokal beserta rincian itemnya, diurutkan dari terbaru.
 */
export async function getAllLocalSalesWithItems(): Promise<SaleRecord[]> {
  const sales = await db.sales_local.orderBy('transactionDate').reverse().toArray();
  const allItems = await db.sale_items_local.toArray();

  const itemsBySaleId = new Map<string, LocalSaleItemRow[]>();
  for (const item of allItems) {
    const list = itemsBySaleId.get(item.saleId) || [];
    list.push(item);
    itemsBySaleId.set(item.saleId, list);
  }

  return sales.map((s) => ({
    ...s,
    items: itemsBySaleId.get(s.clientTransactionId) || [],
  }));
}