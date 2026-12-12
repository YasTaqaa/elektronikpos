'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Store, Lock, Mail, User, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { apiFetch, ApiError, setAuthSession } from '@/services/apiClient';
import { syncProductsFromServer } from '@/services/localRepository';
import { clearLocalDatabase } from '@/lib/db';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (targetMode: 'LOGIN' | 'REGISTER') => {
    setMode(targetMode);
    setError(null);
    setShowPassword(false);
    setName('');
    setEmail('');
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const endpoint = mode === 'LOGIN' ? '/auth/login' : '/auth/register';
      const bodyPayload =
        mode === 'LOGIN'
          ? { email, password }
          : { name, email, password };

      const result = await apiFetch<{
        token: string;
        user: { id: string; name: string; email: string };
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(bodyPayload),
      });

      await clearLocalDatabase();
      setAuthSession(result.token, result.user);
      await syncProductsFromServer();
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Tidak dapat terhubung ke server. Pastikan koneksi internet aktif saat login/register.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-blue-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden">
        <div className="bg-blue-900 px-6 py-7 text-center text-white">
          <div className="inline-flex bg-blue-700 p-3 rounded-xl mb-3">
            <Store className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">ElektronikPOS</h1>
          <p className="text-sm text-blue-200 mt-1">
            Sistem Kasir & Inventaris Offline-First UMKM
          </p>
        </div>

        {/* Switch Tab Login / Register */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-sm font-semibold">
          <button
            type="button"
            onClick={() => switchMode('LOGIN')}
            className={`py-3 text-center transition-colors cursor-pointer ${
              mode === 'LOGIN'
                ? 'bg-white text-blue-950 border-b-2 border-blue-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Masuk Akun
          </button>
          <button
            type="button"
            onClick={() => switchMode('REGISTER')}
            className={`py-3 text-center transition-colors cursor-pointer ${
              mode === 'REGISTER'
                ? 'bg-white text-blue-950 border-b-2 border-blue-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Daftar Akun Baru
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'REGISTER' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
                Nama Kasir / Pemilik Toko
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-none"
                  placeholder="Contoh: Toko Maju Elektronik"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
              Email Akun
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-none"
                placeholder="kasir@toko.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-11 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-none"
                placeholder="Minimal 6 karakter"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 disabled:bg-blue-400 text-white font-semibold text-sm transition-colors shadow-sm cursor-pointer"
          >
            {loading
              ? 'Memproses...'
              : mode === 'LOGIN'
              ? 'Masuk ke Aplikasi'
              : 'Daftar & Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
}