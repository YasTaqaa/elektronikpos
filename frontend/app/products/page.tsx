'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Search, Pencil, Trash2, X, Package } from 'lucide-react';
import { db } from '@/lib/db';
import { apiFetch, ApiError } from '@/services/apiClient';
import { syncProductsFromServer } from '@/services/localRepository';
import { Product } from '@/types';
import { formatRupiah } from '@/lib/format';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export default function ProductsPage() {
  const isOnline = useNetworkStatus();
  const products = useLiveQuery(() => db.products_cache.orderBy('name').toArray(), [], []);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    category: 'Kabel & Konektor',
    costPrice: 0,
    sellPrice: 0,
    stock: 0,
    minStock: 5,
  });

  const refreshProducts = useCallback(async () => {
    await syncProductsFromServer();
  }, []);

  useEffect(() => {
    syncProductsFromServer();
  }, []);

  const categories = ['ALL', ...Array.from(new Set(products.map((p) => p.category)))];

  const filteredProducts = products.filter((p) => {
    const matchCategory = selectedCategory === 'ALL' || p.category === selectedCategory;
    const matchSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase());
    return matchCategory && matchSearch;
  });

  const openCreateModal = () => {
    if (!isOnline) {
      alert('Penambahan produk baru ke master server membutuhkan koneksi internet.');
      return;
    }
    setEditingProduct(null);
    setFormError(null);
    setFormData({
      sku: `ELK-${String(products.length + 1).padStart(3, '0')}`,
      name: '',
      category: 'Kabel & Konektor',
      costPrice: 0,
      sellPrice: 0,
      stock: 10,
      minStock: 5,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    if (!isOnline) {
      alert('Perubahan master produk membutuhkan koneksi internet.');
      return;
    }
    setEditingProduct(product);
    setFormError(null);
    setFormData({
      sku: product.sku,
      name: product.name,
      category: product.category,
      costPrice: product.costPrice,
      sellPrice: product.sellPrice,
      stock: product.stock,
      minStock: product.minStock,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);

    try {
      if (editingProduct) {
        await apiFetch(`/products/${editingProduct.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            sku: formData.sku,
            name: formData.name,
            category: formData.category,
            costPrice: Number(formData.costPrice),
            sellPrice: Number(formData.sellPrice),
            minStock: Number(formData.minStock),
          }),
        });
      } else {
        await apiFetch('/products', {
          method: 'POST',
          body: JSON.stringify({
            ...formData,
            costPrice: Number(formData.costPrice),
            sellPrice: Number(formData.sellPrice),
            stock: Number(formData.stock),
            minStock: Number(formData.minStock),
          }),
        });
      }
      setIsModalOpen(false);
      await refreshProducts();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan produk');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (!isOnline) {
      alert('Penghapusan produk membutuhkan koneksi internet.');
      return;
    }
    if (!confirm(`Hapus produk "${product.name}"?`)) return;
    try {
      await apiFetch(`/products/${product.id}`, { method: 'DELETE' });
      await refreshProducts();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Gagal menghapus produk');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-blue-950">Manajemen Produk</h1>
          <p className="text-sm text-slate-500">
            Kelola katalog barang elektronik (tersimpan di cache lokal untuk akses offline).
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold shadow-xs cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tambah Produk
        </button>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama produk atau kode SKU..."
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-600"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'ALL' ? 'Semua Kategori' : cat}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
        {filteredProducts.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            <Package className="h-10 w-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium">Tidak ada produk yang ditemukan di cache lokal.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3.5 px-4">SKU</th>
                <th className="py-3.5 px-4">Nama Produk</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4 text-right">Harga Modal</th>
                <th className="py-3.5 px-4 text-right">Harga Jual</th>
                <th className="py-3.5 px-4 text-center">Stok Lokal</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredProducts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{p.sku}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{p.name}</td>
                  <td className="py-3.5 px-4 text-slate-600">{p.category}</td>
                  <td className="py-3.5 px-4 text-right text-slate-500">{formatRupiah(p.costPrice)}</td>
                  <td className="py-3.5 px-4 text-right font-semibold text-blue-950">
                    {formatRupiah(p.sellPrice)}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        p.stock <= p.minStock
                          ? 'bg-red-100 text-red-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {p.stock}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-2">
                    <button
                      onClick={() => openEditModal(p)}
                      className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                      title="Edit Produk"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(p)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                      title="Hapus Produk"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h2 className="font-bold text-lg text-blue-950">
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kode SKU</label>
                  <input
                    type="text"
                    required
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kategori</label>
                  <input
                    type="text"
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Produk</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Harga Modal (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formData.costPrice}
                    onChange={(e) => setFormData({ ...formData, costPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Harga Jual (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formData.sellPrice}
                    onChange={(e) => setFormData({ ...formData, sellPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {!editingProduct && (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Stok Awal</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={formData.stock}
                      onChange={(e) => setFormData({ ...formData, stock: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
                <div className={editingProduct ? 'col-span-2' : ''}>
                  <label className="block font-medium text-slate-700 mb-1">Stok Minimum</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formData.minStock}
                    onChange={(e) => setFormData({ ...formData, minStock: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-blue-900 text-white font-semibold hover:bg-blue-800"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}