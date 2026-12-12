'use client';

import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, Plus, Minus, Trash2, ShoppingCart, CheckCircle2, Printer, X } from 'lucide-react';
import { db } from '@/lib/db';
import { syncProductsFromServer, createOfflineSaleAtomic } from '@/services/localRepository';
import { Product, CartItem, SaleRecord } from '@/types';
import { formatRupiah, formatDateTime } from '@/lib/format';
import { SyncStatusBadge } from '@/components/status/StatusBadges';

export default function PosPage() {
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [receiptSale, setReceiptSale] = useState<SaleRecord | null>(null);

  // Baca katalog produk secara live dari IndexedDB (products_cache)
  const products = useLiveQuery(() => db.products_cache.orderBy('name').toArray(), [], []);

  // Segarkan cache produk dari server saat halaman dibuka (otomatis fallback ke cache jika offline)
  useEffect(() => {
    syncProductsFromServer();
  }, []);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      alert('Stok lokal produk ini habis!');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        if (existing.quantity + 1 > product.stock) {
          alert(`Stok maksimal tersedia hanya ${product.stock} unit.`);
          return prev;
        }
        return prev.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
                subtotal: (item.quantity + 1) * item.unitPrice,
              }
            : item
        );
      }

      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unitPrice: product.sellPrice,
          quantity: 1,
          subtotal: product.sellPrice,
          maxStock: product.stock,
        },
      ];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.maxStock) {
            alert(`Stok maksimal tersedia ${item.maxStock} unit.`);
            return item;
          }
          return {
            ...item,
            quantity: nextQty,
            subtotal: nextQty * item.unitPrice,
          };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const totalAmount = cart.reduce((sum, item) => sum + item.subtotal, 0);

  const handleCheckout = async () => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);

    try {
      const savedSale = await createOfflineSaleAtomic({
        cart,
        paymentMethod,
      });

      setReceiptSale(savedSale);
      setCart([]);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal menyimpan transaksi lokal');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProducts = products.filter(
    (p) =>
      p.isActive &&
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Kiri: Daftar Produk dari IndexedDB */}
      <div className="lg:col-span-2 space-y-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk elektronik berdasarkan nama atau SKU..."
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredProducts.map((product) => (
            <button
              key={product.id}
              onClick={() => addToCart(product)}
              disabled={product.stock <= 0}
              className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-blue-600 hover:shadow-sm disabled:opacity-50 transition-all flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                  <span className="font-mono">{product.sku}</span>
                  <span
                    className={`font-semibold ${
                      product.stock <= product.minStock ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    Stok: {product.stock}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-sm line-clamp-2">{product.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{product.category}</p>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                <span className="font-bold text-blue-950">{formatRupiah(product.sellPrice)}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                  <Plus className="h-3.5 w-3.5" /> Tambah
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Kanan: Keranjang Belanja */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between h-fit sticky top-20">
        <div>
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 mb-4">
            <ShoppingCart className="h-5 w-5 text-blue-900" />
            <h2 className="font-bold text-blue-950">Keranjang Transaksi</h2>
          </div>

          {cart.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Belum ada produk dipilih. Klik kartu produk di samping untuk menambahkan.
            </div>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div
                  key={item.productId}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatRupiah(item.unitPrice)} × {item.quantity}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateQuantity(item.productId, -1)}
                      className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="text-xs font-bold w-6 text-center">{item.quantity}</span>
                    <button
                      onClick={() => updateQuantity(item.productId, 1)}
                      className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => updateQuantity(item.productId, -item.quantity)}
                      className="p-1 text-red-600 hover:bg-red-50 rounded ml-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-200 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Metode Pembayaran
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="CASH">Tunai (CASH)</option>
              <option value="QRIS">QRIS</option>
              <option value="TRANSFER">Transfer Bank</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-base font-bold text-blue-950">
            <span>Total Bayar</span>
            <span className="text-xl">{formatRupiah(totalAmount)}</span>
          </div>

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || submitting}
            className="w-full py-3 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 text-white font-bold text-sm transition-colors cursor-pointer"
          >
            {submitting ? 'Menyimpan ke Lokal...' : 'Simpan & Selesaikan Transaksi'}
          </button>
        </div>
      </div>

      {/* Modal Struk Penjualan */}
      {receiptSale && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-2 text-emerald-700 font-bold">
                <CheckCircle2 className="h-5 w-5" />
                <span>Transaksi Tersimpan Lokal</span>
              </div>
              <button onClick={() => setReceiptSale(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
              <h3 className="font-bold text-slate-900">TOKO ELEKTRONIKPOS</h3>
              <p className="text-xs text-slate-500">{formatDateTime(receiptSale.transactionDate)}</p>
              <p className="text-[11px] font-mono text-slate-400 mt-1">
                TX ID: {receiptSale.clientTransactionId.slice(0, 8)}...
              </p>
              <div className="mt-2 flex justify-center">
                <SyncStatusBadge status={receiptSale.syncStatus} />
              </div>
            </div>

            <div className="space-y-2 text-xs border-b border-dashed border-slate-300 pb-3 mb-3">
              {receiptSale.items.map((item, idx) => (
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
              <span>TOTAL ({receiptSale.paymentMethod})</span>
              <span>{formatRupiah(receiptSale.totalAmount)}</span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" />
                Cetak Struk
              </button>
              <button
                onClick={() => setReceiptSale(null)}
                className="flex-1 py-2 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}