export type SyncItemStatus =
  | 'pending'
  | 'syncing'
  | 'retry_wait'
  | 'synced'
  | 'failed'
  | 'conflict';

export type MovementType =
  | 'INITIAL_STOCK'
  | 'STOCK_IN'
  | 'SALE'
  | 'ADJUSTMENT'
  | 'RETURN';

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  maxStock: number;
}

export interface SaleItemRecord {
  id?: string;
  saleId?: string;
  productId: string;
  productNameSnapshot: string;
  unitPriceSnapshot: number;
  quantity: number;
  subtotal: number;
}

export interface SaleRecord {
  id: string;
  clientTransactionId: string;
  idempotencyKey: string;
  totalAmount: number;
  paymentMethod: string;
  transactionDate: string;
  syncStatus: SyncItemStatus;
  errorMessage?: string;
  items: SaleItemRecord[];
}

export interface InventoryMovementRecord {
  id: string;
  productId: string;
  movementType: MovementType;
  quantity: number;
  referenceId?: string | null;
  notes: string;
  createdAt: string;
  product?: {
    id: string;
    sku: string;
    name: string;
  };
}

export interface OutboxItem {
  id?: number;
  entityType: 'SALE';
  entityId: string; // clientTransactionId
  idempotencyKey: string;
  endpoint: string;
  method: 'POST';
  payload: {
    clientTransactionId: string;
    idempotencyKey: string;
    transactionDate: string;
    paymentMethod: string;
    items: Array<{
      productId: string;
      quantity: number;
      unitPrice: number;
    }>;
  };
  status: SyncItemStatus;
  retryCount: number;
  nextRetryAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SyncLogEntry {
  id?: number;
  entityId: string;
  idempotencyKey: string;
  action: 'ENQUEUED' | 'SYNC_START' | 'SYNC_SUCCESS' | 'SYNC_RETRY' | 'SYNC_FAILED' | 'SYNC_CONFLICT';
  message: string;
  timestamp: string;
}