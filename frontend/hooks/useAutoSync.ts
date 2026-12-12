'use client';

import { useEffect, useSyncExternalStore, useCallback } from 'react';
import { syncEngine } from '@/services/syncEngine';
import { getAuthToken } from '@/services/apiClient';

function subscribeSyncing(callback: () => void) {
  return syncEngine.subscribe(() => callback());
}

function getSyncingSnapshot() {
  return syncEngine.getIsSyncing();
}

function getServerSyncingSnapshot() {
  return false;
}

export function useAutoSync() {
  const isSyncing = useSyncExternalStore(
    subscribeSyncing,
    getSyncingSnapshot,
    getServerSyncingSnapshot
  );

  const triggerManualSync = useCallback(async (forceRetryAll = false) => {
    if (!getAuthToken()) return;
    await syncEngine.processOutbox(forceRetryAll);
  }, []);

  useEffect(() => {
    const runSyncIfAuthenticated = () => {
      if (getAuthToken() && navigator.onLine) {
        syncEngine.processOutbox(false);
      }
    };

    // 1. Jalankan saat aplikasi pertama dimuat dalam kondisi online
    runSyncIfAuthenticated();

    // 2. Jalankan otomatis begitu perangkat kembali online
    window.addEventListener('online', runSyncIfAuthenticated);

    // 3. Jalankan saat pengguna kembali ke tab aplikasi
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runSyncIfAuthenticated();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // 4. Worker periodik setiap 10 detik untuk memproses antrean retry_wait
    const intervalId = window.setInterval(runSyncIfAuthenticated, 10000);

    return () => {
      window.removeEventListener('online', runSyncIfAuthenticated);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, []);

  return { isSyncing, triggerManualSync };
}