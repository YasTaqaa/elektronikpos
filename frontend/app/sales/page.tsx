'use client';

import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ReceiptText,
  Eye,
  X,
  Printer,
  RefreshCw,
  ScrollText,
  Calendar,
} from 'lucide-react';
import { db } from '@/lib/db';
import { getAllLocalSalesWithItems } from '@/services/localRepository';
import { useAutoSync } from '@/hooks/useAutoSync';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { SaleRecord } from '@/types';
import { formatRupiah, formatDateTime } from '@/lib/format';
import { SyncStatusBadge } from '@/components/status/StatusBadges';

type DateRangePreset = 'ALL' | 'TODAY' | 'YESTERDAY' | 'LAST_7_DAYS' | 'PREV_7_DAYS';

const DATE_PRESET_OPTIONS: Array<{ value: DateRangePreset; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'TODAY', label: 'Hari Ini' },
  { value: 'YESTERDAY', label: 'Kemarin' },
  { value: 'LAST_7_DAYS', label: '7 Hari Terakhir' },
  { value: 'PREV_7_DAYS', label: 'Minggu Lalu' },
];

function matchesDatePreset(transactionDateIso: string, preset: DateRangePreset): boolean {
  if (preset === 'ALL') return true;

  const txDate = new Date(transactionDateIso);
  if (Number.isNaN(txDate.getTime())) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfToday.getDate() + 1);

  if (preset === 'TODAY') {
    return txDate >= startOfToday && txDate < startOfTomorrow;
  }

  if (preset === 'YESTERDAY') {
    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfToday.getDate() - 1);
    return txDate >= startOfYesterday && txDate < startOfToday;
  }

  if (preset === 'LAST_7_DAYS') {
    const startOfLast7 = new Date(startOfToday);
    startOfLast7.setDate(startOfToday.getDate() - 6);
    return txDate >= startOfLast7 && txDate < startOfTomorrow;
  }

  // PREV_7_DAYS: H-13 s.d. H-7 (7 hari sebelum periode 7 hari terakhir)
  const startOfLast7 = new Date(startOfToday);
  startOfLast7.setDate(startOfToday.getDate() - 6);
  const startOfPrev7 = new Date(startOfToday);
  startOfPrev7.setDate(startOfToday.getDate() - 13);
  return txDate >= startOfPrev7 && txDate < startOfLast7;
}

export default function SalesHistoryPage() {
  const isOnline = useNetworkStatus();
  const { isSyncing, triggerManualSync } = useAutoSync();

  const sales = useLiveQuery(() => getAllLocalSalesWithItems(), [], []);
  const syncLogs = useLiveQuery(
    () => db.sync_logs.orderBy('id').reverse().limit(30).toArray(),
    [],
    []
  );

  const [datePreset, setDatePreset] = useState<DateRangePreset>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);

  const dateFilteredSales = useMemo(
    () => sales.filter((s) => matchesDatePreset(s.transactionDate, datePreset)),
    [sales, datePreset]
  );

  const filteredSales = useMemo(
    () =>
      dateFilteredSales.filter((s) =>
        statusFilter === 'ALL' ? true : s.syncStatus === statusFilter
      ),
    [dateFilteredSales, statusFilter]
  );

  const periodSummary = useMemo(() => {
    let validRevenue = 0;
    let validCount = 0;
    let totalUnits = 0;

    for (const sale of filteredSales) {
      if (sale.syncStatus === 'conflict' || sale.syncStatus === 'failed') continue;
      validRevenue += Number(sale.totalAmount) || 0;
      validCount += 1;
      totalUnits += sale.items.reduce((sum, item) => sum + item.quantity, 0);
    }

    return { validRevenue, validCount, totalUnits };
  }, [filteredSales]);

  const activePresetLabel =
    DATE_PRESET_OPTIONS.find((opt) => opt.value === datePreset)?.label || 'Semua';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-blue-950">Riwayat Transaksi & Sinkronisasi</h1>
          <p className="text-sm text-slate-500">
            Pantau status antrean outbox transaksi lokal ke server PostgreSQL.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => triggerManualSync(true)}
            disabled={!isOnline || isSyncing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Menyinkronkan...' : 'Sync Sekarang'}
          </button>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua Status ({dateFilteredSales.length})</option>
            <option value="pending">Pending</option>
            <option value="retry_wait">Retry Wait</option>
            <option value="synced">Synced</option>
            <option value="conflict">Conflict</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      {/* Bar Filter Rentang Waktu & Ringkasan Omzet Periode */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mr-1.5">
            <Calendar className="h-3.5 w-3.5 text-blue-900" />
            Periode:
          </span>
          {DATE_PRESET_OPTIONS.map((opt) => {
            const isActive = datePreset === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDatePreset(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2">
          <span className="text-slate-500">
            Ringkasan (<strong className="text-slate-700">{activePresetLabel}</strong>):
          </span>
          <span className="font-bold text-blue-950">
            {formatRupiah(periodSummary.validRevenue)}
          </span>
          <span className="text-slate-400">•</span>
          <span className="font-semibold text-slate-700">
            {periodSummary.validCount} transaksi ({periodSummary.totalUnits} unit)
          </span>
        </div>
      </div>

      {/* Tabel Riwayat Transaksi */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
        {filteredSales.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            <ReceiptText className="h-10 w-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium">
              Tidak ada transaksi pada filter periode & status yang dipilih.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3.5 px-4">Waktu Transaksi</th>
                <th className="py-3.5 px-4">Client TX ID</th>
                <th className="py-3.5 px-4">Item</th>
                <th className="py-3.5 px-4">Metode</th>
                <th className="py-3.5 px-4 text-right">Total</th>
                <th className="py-3.5 px-4 text-center">Status Sync</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSales.map((sale) => (
                <tr key={sale.clientTransactionId} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTime(sale.transactionDate)}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-500">
                    {sale.clientTransactionId.slice(0, 8)}...
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    {sale.items.length} jenis barang (
                    {sale.items.reduce((sum, i) => sum + i.quantity, 0)} unit)
                  </td>
                  <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">
                    {sale.paymentMethod}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold text-blue-950">
                    {formatRupiah(sale.totalAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <SyncStatusBadge status={sale.syncStatus} />
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-1">
                    {(sale.syncStatus === 'failed' || sale.syncStatus === 'retry_wait') && (
                      <button
                        onClick={() => triggerManualSync(true)}
                        disabled={!isOnline || isSyncing}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 hover:bg-amber-200 cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                    <button
                      onClick={() => setSelectedSale(sale)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Struk
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Log Audit Sinkronisasi Lokal */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-blue-900" />
          <h2 className="font-bold text-slate-800">Log Aktivitas Sinkronisasi (`sync_logs`)</h2>
        </div>

        {syncLogs.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Belum ada aktivitas sinkronisasi tercatat.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
            {syncLogs.map((log) => (
              <div key={log.id} className="px-6 py-3 flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono font-bold text-blue-900 mr-2">[{log.action}]</span>
                  <span className="text-slate-700">{log.message}</span>
                  <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                    TX: {log.entityId.slice(0, 8)}... • Key: {log.idempotencyKey.slice(0, 8)}...
                  </p>
                </div>
                <span className="text-slate-400 whitespace-nowrap">
                  {formatDateTime(log.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Detail Struk */}
      {selectedSale && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h2 className="font-bold text-blue-950">Detail Transaksi Lokal</h2>
              <button onClick={() => setSelectedSale(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1 text-xs text-slate-600 border-b border-dashed border-slate-300 pb-3 mb-3">
              <p>
                <span className="font-semibold">Waktu:</span> {formatDateTime(selectedSale.transactionDate)}
              </p>
              <p className="font-mono">
                <span className="font-sans font-semibold">Client TX ID:</span> {selectedSale.clientTransactionId}
              </p>
              <p className="font-mono">
                <span className="font-sans font-semibold">Idempotency Key:</span> {selectedSale.idempotencyKey}
              </p>
              <div className="pt-1">
                <SyncStatusBadge status={selectedSale.syncStatus} />
              </div>
              {selectedSale.errorMessage && (
                <p className="text-red-600 font-medium mt-1">Catatan Error: {selectedSale.errorMessage}</p>
              )}
            </div>

            <div className="space-y-2 text-xs border-b border-dashed border-slate-300 pb-3 mb-3">
              {selectedSale.items.map((item, idx) => (
                <div key={idx} className="flex justify-between">
                  <div>
                    <p className="font-semibold text-slate-800">{item.productNameSnapshot}</p>
                    <p className="text-slate-500">
                      {item.quantity} × {formatRupiah(item.unitPriceSnapshot)}
                    </p>
                  </div>
                  <span className="font-semibold">{formatRupiah(item.subtotal)}</span>
                </div>
              ))}
            </div>

            <div className="flex justify-between font-bold text-sm text-blue-950 mb-4">
              <span>TOTAL ({selectedSale.paymentMethod})</span>
              <span>{formatRupiah(selectedSale.totalAmount)}</span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" />
                Cetak
              </button>
              <button
                onClick={() => setSelectedSale(null)}
                className="flex-1 py-2 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}