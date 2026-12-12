'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ShoppingCart,
  Package,
  AlertTriangle,
  Clock,
  CheckCircle2,
  TrendingUp,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { db } from '@/lib/db';
import { syncProductsFromServer } from '@/services/localRepository';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { SalesTrendChart } from '@/components/dashboard/SalesTrendChart';

const formatRupiah = (amount: number): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);

export default function DashboardPage() {
  const isOnline = useNetworkStatus();
  const [refreshing, setRefreshing] = useState(false);

  const products = useLiveQuery(
    () => db.products_cache.filter((p) => p.isActive).toArray(),
    [],
    []
  );

  const sales = useLiveQuery(
    () => db.sales_local.orderBy('transactionDate').reverse().toArray(),
    [],
    []
  );

  const pendingOutboxCount = useLiveQuery(
    () =>
      db.sync_outbox
        .where('status')
        .anyOf(['pending', 'syncing', 'retry_wait'])
        .count(),
    [],
    0
  );

  useEffect(() => {
    if (!isOnline) return;
    let active = true;

    const initialHydrate = async () => {
      try {
        await syncProductsFromServer();
      } catch {
        // Tetap tampilkan data lokal IndexedDB jika server belum merespons
      }
    };

    if (active) {
      void initialHydrate();
    }

    return () => {
      active = false;
    };
  }, [isOnline]);

  const handleRefreshData = async () => {
    if (!isOnline || refreshing) return;
    setRefreshing(true);
    try {
      await syncProductsFromServer();
    } finally {
      setRefreshing(false);
    }
  };

  const stats = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let todayRevenue = 0;
    let todayTxCount = 0;
    let syncedCount = 0;

    for (const sale of sales) {
      if (sale.syncStatus === 'conflict' || sale.syncStatus === 'failed') {
        continue;
      }
      if (sale.syncStatus === 'synced') {
        syncedCount += 1;
      }
      const txDate = new Date(sale.transactionDate);
      if (txDate >= todayStart) {
        todayRevenue += Number(sale.totalAmount) || 0;
        todayTxCount += 1;
      }
    }

    const lowStockProducts = products.filter((p) => p.stock <= p.minStock);

    return {
      todayRevenue,
      todayTxCount,
      syncedCount,
      totalProducts: products.length,
      lowStockProducts,
    };
  }, [products, sales]);

  const recentSales = sales.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header & Aksi Cepat */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Dashboard Operasional Toko
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Ringkasan omzet, inventaris, dan status sinkronisasi transaksi kasir.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefreshData}
            disabled={!isOnline || refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Muat Ulang Data
          </button>

          <Link
            href="/pos"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-xs font-semibold text-white shadow-xs transition-colors"
          >
            <ShoppingCart className="h-4 w-4" />
            Buka Kasir POS
          </Link>
        </div>
      </div>

      {/* Kartu Ringkasan KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">
              Omzet Hari Ini
            </span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-900">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-3">
            {formatRupiah(stats.todayRevenue)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Dari {stats.todayTxCount} transaksi hari ini
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">
              Total Produk Aktif
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Package className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-3">
            {stats.totalProducts} Item
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Tersimpan di cache lokal & server
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">
              Antrean Pending
            </span>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-3">
            {pendingOutboxCount} Transaksi
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {pendingOutboxCount > 0
              ? 'Menunggu koneksi untuk auto-sync'
              : 'Semua transaksi sudah tersinkron'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">
              Stok Menipis
            </span>
            <div className="p-2 rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-3">
            {stats.lowStockProducts.length} Produk
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Stok berada di bawah batas minimum
          </p>
        </div>
      </div>

      {/* Grafik Tren Penjualan Harian (7 Hari Terakhir — Offline-First) */}
      <SalesTrendChart />

      {/* Grid Bawah: Transaksi Terbaru & Peringatan Stok Menipis */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 5 Transaksi Terbaru */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              Transaksi Penjualan Terbaru
            </h3>
            <Link
              href="/sales"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 hover:underline"
            >
              Lihat Semua
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentSales.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada transaksi tercatat. Mulai transaksi pertama melalui halaman{' '}
              <Link href="/pos" className="text-blue-900 font-semibold underline">
                Kasir POS
              </Link>
              .
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentSales.map((sale) => (
                <div
                  key={sale.clientTransactionId}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-slate-800 truncate">
                      {sale.clientTransactionId}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {new Date(sale.transactionDate).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {sale.paymentMethod}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-slate-900">
                      {formatRupiah(Number(sale.totalAmount))}
                    </span>
                    {sale.syncStatus === 'synced' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        Synced
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        <Clock className="h-3 w-3" />
                        Pending
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Daftar Produk Stok Menipis */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              Peringatan Stok Menipis
            </h3>
            <Link
              href="/inventory"
              className="text-xs font-semibold text-blue-900 hover:underline"
            >
              Kelola Stok
            </Link>
          </div>

          {stats.lowStockProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Seluruh stok produk masih dalam batas aman.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.lowStockProducts.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">
                      {item.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {item.sku}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md font-bold bg-red-50 text-red-700 border border-red-200 shrink-0">
                    Sisa {item.stock}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}