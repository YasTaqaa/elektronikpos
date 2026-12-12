import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ElektronikPOS — Kasir & Stok Offline-First',
    short_name: 'ElektronikPOS',
    description: 'Aplikasi Point of Sale (POS) dan Manajemen Inventaris Offline-First PWA untuk UMKM Toko Elektronik',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#172554',
    orientation: 'any',
    icons: [
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}