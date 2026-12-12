import { db } from '@/lib/db';
import { apiFetch, ApiError } from '@/services/apiClient';
import { syncProductsFromServer } from '@/services/localRepository';
import { OutboxItem } from '@/types';

const MAX_RETRIES = 5;
const BASE_BACKOFF_MS = 2000; // 2 detik -> 4s -> 8s -> 16s -> 32s

type SyncListener = (isSyncing: boolean) => void;

class SyncEngineService {
  private isSyncing = false;
  private listeners = new Set<SyncListener>();

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.isSyncing);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getIsSyncing(): boolean {
    return this.isSyncing;
  }

  private setSyncingState(state: boolean) {
    this.isSyncing = state;
    this.listeners.forEach((listener) => listener(state));
  }

  /**
   * Menguras seluruh antrean sync_outbox yang siap dikirim (FIFO).
   * Dilengkapi concurrency lock agar tidak pernah berjalan ganda secara paralel.
   */
  public async processOutbox(forceRetryAll = false): Promise<{
    processed: number;
    succeeded: number;
    failed: number;
  }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { processed: 0, succeeded: 0, failed: 0 };
    }

    if (this.isSyncing) {
      return { processed: 0, succeeded: 0, failed: 0 };
    }

    this.setSyncingState(true);
    let processed = 0;
    let succeeded = 0;
    let failed = 0;

    try {
      const now = Date.now();
      const candidates = await db.sync_outbox
        .where('status')
        .anyOf(['pending', 'retry_wait', ...(forceRetryAll ? ['failed'] : [])])
        .sortBy('id');

      const readyJobs = candidates.filter((job) => {
        if (forceRetryAll) return true;
        if (!job.nextRetryAt) return true;
        return new Date(job.nextRetryAt).getTime() <= now;
      });

      for (const job of readyJobs) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          break;
        }
        processed++;
        const ok = await this.syncSingleJob(job);
        if (ok) {
          succeeded++;
        } else {
          failed++;
        }
      }

      // Segarkan proyeksi produk dari server setelah ada transaksi yang sukses tersinkron
      if (succeeded > 0) {
        await syncProductsFromServer();
      }
    } finally {
      this.setSyncingState(false);
    }

    return { processed, succeeded, failed };
  }

  private async syncSingleJob(job: OutboxItem): Promise<boolean> {
    if (!job.id) return false;
    const nowIso = new Date().toISOString();

    await db.sync_outbox.update(job.id, {
      status: 'syncing',
      updatedAt: nowIso,
    });
    await db.sales_local.update(job.entityId, {
      syncStatus: 'syncing',
      updatedAt: nowIso,
    });
    await db.sync_logs.add({
      entityId: job.entityId,
      idempotencyKey: job.idempotencyKey,
      action: 'SYNC_START',
      message: `Mengirim transaksi ke server (Percobaan #${job.retryCount + 1})...`,
      timestamp: nowIso,
    });

    try {
      const responseData = await apiFetch<{
        sale: { id: string };
        idempotentReplay?: boolean;
      }>(job.endpoint, {
        method: job.method,
        extraHeaders: {
          'X-Idempotency-Key': job.idempotencyKey,
        },
        body: JSON.stringify(job.payload),
      });

      const doneIso = new Date().toISOString();
      await db.transaction('rw', [db.sync_outbox, db.sales_local, db.sync_logs], async () => {
        await db.sync_outbox.update(job.id!, {
          status: 'synced',
          lastError: null,
          updatedAt: doneIso,
        });

        await db.sales_local.update(job.entityId, {
          syncStatus: 'synced',
          serverSaleId: responseData?.sale?.id,
          errorMessage: undefined,
          updatedAt: doneIso,
        });

        await db.sync_logs.add({
          entityId: job.entityId,
          idempotencyKey: job.idempotencyKey,
          action: 'SYNC_SUCCESS',
          message: responseData?.idempotentReplay
            ? 'Tersinkronisasi (Idempotent Replay dikonfirmasi server tanpa duplikasi).'
            : 'Berhasil tersinkronisasi ke database pusat.',
          timestamp: doneIso,
        });
      });

      return true;
    } catch (err) {
      const failIso = new Date().toISOString();

      // Kasus Konflik Bisnis / Stok Kurang di Server (HTTP 409)
      if (err instanceof ApiError && err.status === 409) {
        await db.transaction('rw', [db.sync_outbox, db.sales_local, db.sync_logs], async () => {
          await db.sync_outbox.update(job.id!, {
            status: 'conflict',
            lastError: err.message,
            updatedAt: failIso,
          });

          await db.sales_local.update(job.entityId, {
            syncStatus: 'conflict',
            errorMessage: err.message,
            updatedAt: failIso,
          });

          await db.sync_logs.add({
            entityId: job.entityId,
            idempotencyKey: job.idempotencyKey,
            action: 'SYNC_CONFLICT',
            message: `Konflik terdeteksi: ${err.message}`,
            timestamp: failIso,
          });
        });
        return false;
      }

      // Kasus Error Validasi Permanen (HTTP 400 / 404)
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
        await db.transaction('rw', [db.sync_outbox, db.sales_local, db.sync_logs], async () => {
          await db.sync_outbox.update(job.id!, {
            status: 'failed',
            lastError: err.message,
            updatedAt: failIso,
          });

          await db.sales_local.update(job.entityId, {
            syncStatus: 'failed',
            errorMessage: err.message,
            updatedAt: failIso,
          });

          await db.sync_logs.add({
            entityId: job.entityId,
            idempotencyKey: job.idempotencyKey,
            action: 'SYNC_FAILED',
            message: `Gagal permanen (HTTP ${err.status}): ${err.message}`,
            timestamp: failIso,
          });
        });
        return false;
      }

      // Kasus Jaringan Putus / Timeout / Server 5xx -> Terapkan Exponential Backoff
      const nextRetryCount = job.retryCount + 1;
      const errorText =
        err instanceof Error ? err.message : 'Koneksi ke server terputus saat sinkronisasi';

      if (nextRetryCount >= MAX_RETRIES) {
        await db.transaction('rw', [db.sync_outbox, db.sales_local, db.sync_logs], async () => {
          await db.sync_outbox.update(job.id!, {
            status: 'failed',
            retryCount: nextRetryCount,
            lastError: errorText,
            updatedAt: failIso,
          });

          await db.sales_local.update(job.entityId, {
            syncStatus: 'failed',
            errorMessage: `Gagal setelah ${MAX_RETRIES}x percobaan: ${errorText}`,
            updatedAt: failIso,
          });

          await db.sync_logs.add({
            entityId: job.entityId,
            idempotencyKey: job.idempotencyKey,
            action: 'SYNC_FAILED',
            message: `Batas maksimum retry (${MAX_RETRIES}x) tercapai: ${errorText}`,
            timestamp: failIso,
          });
        });
      } else {
        const delayMs = BASE_BACKOFF_MS * Math.pow(2, nextRetryCount - 1);
        const nextRetryDate = new Date(Date.now() + delayMs).toISOString();

        await db.transaction('rw', [db.sync_outbox, db.sales_local, db.sync_logs], async () => {
          await db.sync_outbox.update(job.id!, {
            status: 'retry_wait',
            retryCount: nextRetryCount,
            nextRetryAt: nextRetryDate,
            lastError: errorText,
            updatedAt: failIso,
          });

          await db.sales_local.update(job.entityId, {
            syncStatus: 'retry_wait',
            errorMessage: errorText,
            updatedAt: failIso,
          });

          await db.sync_logs.add({
            entityId: job.entityId,
            idempotencyKey: job.idempotencyKey,
            action: 'SYNC_RETRY',
            message: `Gagal sementara (${errorText}). Jadwal ulang dalam ${delayMs / 1000} detik (Retry #${nextRetryCount}).`,
            timestamp: failIso,
          });
        });
      }

      return false;
    }
  }
}

export const syncEngine = new SyncEngineService();