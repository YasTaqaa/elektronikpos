'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { ArrowDownToLine, SlidersHorizontal, History } from 'lucide-react';
import { apiFetch, ApiError } from '@/services/apiClient';
import { Product, InventoryMovementRecord } from '@/types';
import { formatDateTime } from '@/lib/format';

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<'STOCK_IN' | 'ADJUSTMENT'>('STOCK_IN');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantityValue, setQuantityValue] = useState(1);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const refreshInventory = useCallback(async () => {
    setLoading(true);
    try {
      const [prodData, movData] = await Promise.all([
        apiFetch<Product[]>('/products'),
        apiFetch<InventoryMovementRecord[]>('/inventory/movements'),
      ]);
      setProducts(prodData);
      setMovements(movData);
      setSelectedProductId((prev) => prev || (prodData[0]?.id ?? ''));
    } catch (error) {
      console.error('Gagal memuat inventaris:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<Product[]>('/products'),
      apiFetch<InventoryMovementRecord[]>('/inventory/movements'),
    ])
      .then(([prodData, movData]) => {
        if (!active) return;
        setProducts(prodData);
        setMovements(movData);
        setSelectedProductId((prev) => prev || (prodData[0]?.id ?? ''));
      })
      .catch((error) => {
        console.error('Gagal memuat inventaris:', error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) return;
    setSubmitting(true);

    try {
      if (mode === 'STOCK_IN') {
        await apiFetch('/inventory/stock-in', {
          method: 'POST',
          body: JSON.stringify({
            productId: selectedProductId,
            quantity: Number(quantityValue),
            notes,
          }),
        });
      } else {
        await apiFetch('/inventory/adjustment', {
          method: 'POST',
          body: JSON.stringify({
            productId: selectedProductId,
            newStock: Number(quantityValue),
            notes,
          }),
        });
      }

      setNotes('');
      setQuantityValue(1);
      await refreshInventory();
      alert('Perubahan stok berhasil dicatat!');
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Gagal memperbarui stok');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-blue-950">Manajemen Stok & Audit Mutasi</h1>
        <p className="text-sm text-slate-500">
          Catat stok masuk dari supplier atau lakukan penyesuaian stok opname dengan jejak audit.
        </p>
      </div>

      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex gap-2 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('STOCK_IN');
              setQuantityValue(1);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
              mode === 'STOCK_IN'
                ? 'bg-blue-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ArrowDownToLine className="h-4 w-4" />
            Stok Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('ADJUSTMENT');
              setQuantityValue(selectedProduct?.stock ?? 0);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
              mode === 'ADJUSTMENT'
                ? 'bg-blue-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Penyesuaian Stok (Opname)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Produk</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.sku}] {p.name} (Stok: {p.stock})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {mode === 'STOCK_IN' ? 'Jumlah Tambah (+)' : 'Stok Fisik Baru'}
            </label>
            <input
              type="number"
              min={mode === 'STOCK_IN' ? 1 : 0}
              required
              value={quantityValue}
              onChange={(e) => setQuantityValue(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Alasan / Referensi
            </label>
            <input
              type="text"
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                mode === 'STOCK_IN'
                  ? 'Contoh: Restock supplier nota #102'
                  : 'Contoh: Stok opname bulanan / barang rusak'
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedProductId}
            className="w-full py-2 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
          >
            {submitting ? 'Memproses...' : 'Simpan Mutasi Stok'}
          </button>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <History className="h-5 w-5 text-blue-900" />
          <h2 className="font-bold text-slate-800">Riwayat Pergerakan Stok (`inventory_movements`)</h2>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Memuat riwayat stok...</div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-center">Perubahan</th>
                  <th className="py-3 px-4">Referensi</th>
                  <th className="py-3 px-4">Catatan / Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {m.product?.name || m.productId}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-900 text-xs font-semibold">
                        {m.movementType}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-center font-bold ${
                        m.quantity > 0 ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">
                      {m.referenceId || '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}