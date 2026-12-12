# ElektronikPOS — Offline-First PWA Kasir & Manajemen Stok UMKM

Prototype aplikasi web Point of Sale (POS) dan manajemen inventaris berbasis **Offline-First Progressive Web App (PWA)** untuk penelitian skripsi.

## Arsitektur & Teknologi
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Dexie.js (IndexedDB), Workbox PWA
- **Backend:** Node.js, Express.js, TypeScript, REST API
- **Database:** PostgreSQL + Prisma ORM
- **Testing:** Playwright (Desktop & Android Emulation)

## Akun Demo Pengujian Lokal
- **Email:** `admin@elektronikpos.local`
- **Password:** `Admin123!`
*(Password disimpan di database dalam bentuk hash bcrypt)*

## Menjalankan Proyek Secara Lokal
1. **Backend:** `cd backend && npm run dev` (Berjalan di `http://localhost:4000`)
2. **Frontend:** `cd frontend && npm run dev` (Berjalan di `http://localhost:3000`)