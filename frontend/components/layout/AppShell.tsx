'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  ReceiptText,
  LogOut,
  RefreshCw,
  Store,
  Clock,
} from 'lucide-react';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useAutoSync } from '@/hooks/useAutoSync';
import { NetworkIndicator } from '@/components/status/StatusBadges';
import { clearAuthSession, getAuthToken, getStoredUser } from '@/services/apiClient';
import { db, clearLocalDatabase } from '@/lib/db';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/pos', label: 'Kasir POS', icon: ShoppingCart },
  { href: '/products', label: 'Produk', icon: Package },
  { href: '/inventory', label: 'Stok', icon: Boxes },
  { href: '/sales', label: 'Riwayat', icon: ReceiptText },
];

const emptySubscribe = () => () => {};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isOnline = useNetworkStatus();
  const { isSyncing, triggerManualSync } = useAutoSync();

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const pendingCount = useLiveQuery(
    () => db.sync_outbox.where('status').anyOf(['pending', 'syncing', 'retry_wait']).count(),
    [],
    0
  );

  useEffect(() => {
    if (!mounted) return;
    const token = getAuthToken();
    if (!token && pathname !== '/login') {
      router.replace('/login');
    }

    const handleAuthExpired = () => {
      router.replace('/login');
    };

    window.addEventListener('auth:expired', handleAuthExpired);
    return () => {
      window.removeEventListener('auth:expired', handleAuthExpired);
    };
  }, [mounted, pathname, router]);

  const handleLogout = async () => {
    await clearLocalDatabase();
    clearAuthSession();
    router.replace('/login');
  };

  if (pathname === '/login') {
    return <>{children}</>;
  }

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Memuat ElektronikPOS...
      </div>
    );
  }

  const token = getAuthToken();
  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Mengalihkan ke halaman login...
      </div>
    );
  }

  const user = getStoredUser();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-blue-950 text-white shadow-lg z-30">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-blue-900">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Store className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight">ElektronikPOS</h1>
            <p className="text-xs text-blue-300">Offline-First Kasir UMKM</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'text-blue-200 hover:bg-blue-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-5 w-5" />
                  {item.label}
                </span>
                {item.href === '/sales' && pendingCount > 0 && (
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-400 text-blue-950">
                    {pendingCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-blue-900">
          <div className="mb-3 px-2">
            <p className="text-xs text-blue-300">Masuk sebagai</p>
            <p className="text-sm font-semibold truncate">{user?.name || 'Pemilik Toko'}</p>
            <p className="text-xs text-blue-400 truncate">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-900 hover:bg-red-700 text-sm font-medium text-blue-100 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Konten Utama */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen pb-16 md:pb-0">
        {/* Top Bar Status */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 md:px-8 py-3.5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2 md:hidden">
            <Store className="h-5 w-5 text-blue-900" />
            <span className="font-bold text-blue-950">ElektronikPOS</span>
          </div>

          <div className="hidden md:block">
            <h2 className="text-sm font-semibold text-slate-600">
              {NAV_ITEMS.find((n) => n.href === pathname)?.label || 'ElektronikPOS'}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <NetworkIndicator isOnline={isOnline} />

            {pendingCount > 0 && (
              <Link
                href="/sales"
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 border border-amber-300"
              >
                <Clock className="h-3.5 w-3.5" />
                {pendingCount} Pending
              </Link>
            )}

            <button
              onClick={() => triggerManualSync(true)}
              disabled={!isOnline || isSyncing}
              title={isOnline ? 'Sinkronkan antrean sekarang' : 'Tidak dapat sinkron saat offline'}
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-900 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 px-3 py-1 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Menyinkronkan...' : 'Sync Sekarang'}</span>
            </button>
          </div>
        </header>

        {/* Isi Halaman */}
        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Bottom Navigation Bar untuk Android / Mobile */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-blue-950 text-white border-t border-blue-900 flex justify-around py-2 z-30">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${
                isActive ? 'text-white font-bold' : 'text-blue-300'
              }`}
            >
              <Icon className={`h-5 w-5 ${isActive ? 'text-blue-400' : ''}`} />
              {item.label}
              {item.href === '/sales' && pendingCount > 0 && (
                <span className="absolute -top-0.5 right-0.5 px-1.5 text-[10px] font-bold rounded-full bg-amber-400 text-blue-950">
                  {pendingCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}