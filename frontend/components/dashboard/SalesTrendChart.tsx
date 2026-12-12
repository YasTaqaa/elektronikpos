'use client';

import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { TrendingUp, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { db } from '@/lib/db';

interface DailyBucket {
  dateKey: string;
  shortDay: string;
  fullDate: string;
  syncedTotal: number;
  pendingTotal: number;
  totalAmount: number;
  txCount: number;
}

const formatRupiah = (amount: number): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);

const formatCompactRupiah = (amount: number): string => {
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1).replace('.0', '')} jt`;
  if (amount >= 1_000) return `${Math.round(amount / 1_000)} rb`;
  return `${amount}`;
};

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function SalesTrendChart() {
  // weekOffset: 0 = 7 hari terakhir (Minggu Ini), 1 = 7 hari sebelumnya, dst.
  const [weekOffset, setWeekOffset] = useState(0);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const sales = useLiveQuery(() => db.sales_local.toArray(), [], []);

  const { buckets, maxAmount, totalWeekAmount, totalWeekTx, rangeLabel } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Geser titik akhir jendela 7 hari berdasarkan weekOffset
    const endDate = new Date(today);
    endDate.setDate(today.getDate() - weekOffset * 7);

    const startDate = new Date(endDate);
    startDate.setDate(endDate.getDate() - 6);

    const dayFormatter = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
    const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
    });
    const fullDateFormatter = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const bucketMap = new Map<string, DailyBucket>();
    const orderedBuckets: DailyBucket[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(endDate);
      d.setDate(endDate.getDate() - offset);
      const key = toLocalDateKey(d);
      const isToday = weekOffset === 0 && offset === 0;

      const bucket: DailyBucket = {
        dateKey: key,
        shortDay: isToday ? 'Hari Ini' : `${dayFormatter.format(d)} ${d.getDate()}`,
        fullDate: fullDateFormatter.format(d),
        syncedTotal: 0,
        pendingTotal: 0,
        totalAmount: 0,
        txCount: 0,
      };
      bucketMap.set(key, bucket);
      orderedBuckets.push(bucket);
    }

    for (const sale of sales) {
      if (sale.syncStatus === 'conflict' || sale.syncStatus === 'failed') continue;
      const parsedDate = new Date(sale.transactionDate);
      if (Number.isNaN(parsedDate.getTime())) continue;

      const key = toLocalDateKey(parsedDate);
      const target = bucketMap.get(key);
      if (!target) continue;

      const amount = Number(sale.totalAmount) || 0;
      if (sale.syncStatus === 'synced') {
        target.syncedTotal += amount;
      } else {
        target.pendingTotal += amount;
      }
      target.totalAmount += amount;
      target.txCount += 1;
    }

    const peak = orderedBuckets.reduce((max, b) => Math.max(max, b.totalAmount), 0);
    const weekSum = orderedBuckets.reduce((sum, b) => sum + b.totalAmount, 0);
    const weekTx = orderedBuckets.reduce((sum, b) => sum + b.txCount, 0);

    return {
      buckets: orderedBuckets,
      maxAmount: peak > 0 ? peak : 1,
      totalWeekAmount: weekSum,
      totalWeekTx: weekTx,
      rangeLabel: `${shortDateFormatter.format(startDate)} – ${fullDateFormatter.format(endDate)}`,
    };
  }, [sales, weekOffset]);

  const activeBucket =
    buckets.find((b) => b.dateKey === hoveredKey) || buckets[buckets.length - 1];

  const handleShiftWeek = (delta: number) => {
    setHoveredKey(null);
    setWeekOffset((prev) => Math.max(0, prev + delta));
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 md:p-6 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-900">
              <TrendingUp className="h-4 w-4" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">
              Tren Penjualan Harian ({rangeLabel})
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Total periode ini:{' '}
            <span className="font-semibold text-slate-800">{formatRupiah(totalWeekAmount)}</span> (
            {totalWeekTx} transaksi)
          </p>
        </div>

        {/* Kontrol Navigasi Mingguan + Legenda */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => handleShiftWeek(1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-slate-700 hover:bg-white hover:shadow-2xs transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Minggu Sebelumnya
            </button>

            <button
              type="button"
              onClick={() => {
                setHoveredKey(null);
                setWeekOffset(0);
              }}
              disabled={weekOffset === 0}
              className={`px-2.5 py-1.5 rounded-md transition-colors ${
                weekOffset === 0
                  ? 'bg-blue-900 text-white'
                  : 'text-slate-700 hover:bg-white cursor-pointer'
              }`}
            >
              Minggu Ini
            </button>

            <button
              type="button"
              onClick={() => handleShiftWeek(-1)}
              disabled={weekOffset === 0}
              aria-label="Minggu berikutnya"
              className="p-1.5 rounded-md text-slate-700 hover:bg-white disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-900 inline-block" />
              Synced
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
              Pending
            </span>
          </div>
        </div>
      </div>

      {/* Ringkasan Detail Hari Terpilih / Hover */}
      {activeBucket && (
        <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <CalendarDays className="h-3.5 w-3.5 text-blue-800" />
            {activeBucket.fullDate} ({activeBucket.txCount} transaksi)
          </span>
          <div className="flex items-center gap-3">
            <span className="text-slate-600">
              Total: <strong className="text-blue-950">{formatRupiah(activeBucket.totalAmount)}</strong>
            </span>
            {activeBucket.pendingTotal > 0 && (
              <span className="text-amber-700 font-medium">
                (Pending: {formatRupiah(activeBucket.pendingTotal)})
              </span>
            )}
          </div>
        </div>
      )}

      {/* Grafik Batang Vertikal Responsif */}
      <div className="mt-5 grid grid-cols-7 gap-2 sm:gap-4 items-end h-52 pt-6 px-1">
        {buckets.map((bucket) => {
          const syncedPct = Math.round((bucket.syncedTotal / maxAmount) * 100);
          const pendingPct = Math.round((bucket.pendingTotal / maxAmount) * 100);
          const isSelected = activeBucket?.dateKey === bucket.dateKey;

          return (
            <div
              key={bucket.dateKey}
              onMouseEnter={() => setHoveredKey(bucket.dateKey)}
              onClick={() => setHoveredKey(bucket.dateKey)}
              className="flex flex-col items-center h-full justify-end group cursor-pointer"
            >
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 mb-1.5 truncate max-w-full">
                {bucket.totalAmount > 0 ? formatCompactRupiah(bucket.totalAmount) : '0'}
              </span>

              <div
                className={`w-full max-w-11 h-36 rounded-t-lg flex flex-col justify-end overflow-hidden transition-colors p-0.5 ${
                  isSelected ? 'bg-blue-100/70 ring-1 ring-blue-300' : 'bg-slate-100'
                }`}
              >
                {bucket.pendingTotal > 0 && (
                  <div
                    style={{ height: `${Math.max(pendingPct, 6)}%` }}
                    className="w-full bg-amber-400 rounded-t-sm transition-all duration-300"
                  />
                )}
                {bucket.syncedTotal > 0 && (
                  <div
                    style={{ height: `${Math.max(syncedPct, 6)}%` }}
                    className={`w-full bg-blue-900 transition-all duration-300 ${
                      bucket.pendingTotal > 0 ? 'rounded-b-sm' : 'rounded-sm'
                    }`}
                  />
                )}
              </div>

              <span
                className={`mt-2 text-[11px] font-medium truncate max-w-full ${
                  isSelected ? 'text-blue-950 font-bold' : 'text-slate-500'
                }`}
              >
                {bucket.shortDay}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}