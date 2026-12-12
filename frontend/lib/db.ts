import Dexie, { Table } from 'dexie';
import { Product, SaleRecord, SaleItemRecord, OutboxItem, SyncLogEntry } from '@/types';

export interface LocalSaleRow extends Omit<SaleRecord, 'items'> {
  serverSaleId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocalSaleItemRow extends SaleItemRecord {
  id: string;
  saleId: string;
}

export class ElektronikPosDB extends Dexie {
  products_cache!: Table<Product, string>;
  sales_local!: Table<LocalSaleRow, string>;
  sale_items_local!: Table<LocalSaleItemRow, string>;
  sync_outbox!: Table<OutboxItem, number>;
  sync_logs!: Table<SyncLogEntry, number>;

  constructor() {
    super('ElektronikPosDB');

    this.version(1).stores({
      products_cache: 'id, sku, name, category, stock, isActive',
      sales_local: 'clientTransactionId, idempotencyKey, transactionDate, syncStatus, createdAt',
      sale_items_local: 'id, saleId, productId',
      sync_outbox: '++id, entityId, idempotencyKey, status, nextRetryAt, createdAt',
      sync_logs: '++id, entityId, action, timestamp',
    });
  }
}

export const db = new ElektronikPosDB();

export async function clearLocalDatabase(): Promise<void> {
  await db.transaction(
    'rw',
    [db.products_cache, db.sales_local, db.sale_items_local, db.sync_outbox, db.sync_logs],
    async () => {
      await db.products_cache.clear();
      await db.sales_local.clear();
      await db.sale_items_local.clear();
      await db.sync_outbox.clear();
      await db.sync_logs.clear();
    }
  );
}