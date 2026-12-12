import { test, expect, APIRequestContext } from '@playwright/test';
import { randomUUID } from 'crypto';

const API_URL = 'http://localhost:4000/api';

async function createTestTenant(request: APIRequestContext) {
  const uniqueSuffix = randomUUID().slice(0, 8);
  const email = `e2e-${uniqueSuffix}@elektronikpos.test`;
  const password = 'TestPassword123!';

  const regRes = await request.post(`${API_URL}/auth/register`, {
    data: {
      name: `Toko Uji E2E ${uniqueSuffix}`,
      email,
      password,
    },
  });
  expect(regRes.status()).toBe(201);
  const regJson = await regRes.json();
  const token: string = regJson.data.token;

  const prodRes = await request.post(`${API_URL}/products`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      sku: `SKU-${uniqueSuffix}`,
      name: `Kabel HDMI Uji ${uniqueSuffix}`,
      category: 'Kabel & Konektor',
      costPrice: 30000,
      sellPrice: 55000,
      stock: 10,
      minStock: 2,
    },
  });
  expect(prodRes.status()).toBe(201);
  const product = (await prodRes.json()).data;

  return { email, password, token, product };
}

test.describe('ElektronikPOS — Pengujian Ketahanan Offline-First & Idempotency', () => {
  test('Skenario 1 & 2: Transaksi Offline -> Persistensi Refresh -> Auto-Sync & Akurasi Stok Server', async ({
    page,
    context,
    request,
  }) => {
    const { email, password, token, product } = await createTestTenant(request);
    const initialServerStock: number = product.stock;

    // 1. Login via UI menggunakan akun tenant baru
    await page.goto('/login');
    await page.getByPlaceholder('kasir@toko.com').fill(email);
    await page.getByPlaceholder('Minimal 6 karakter').fill(password);
    await page.getByRole('button', { name: /Masuk ke Aplikasi/i }).click();
    await expect(page).toHaveURL('/');

    // 2. Buka halaman Kasir POS agar katalog ter-cache ke IndexedDB
    await page.goto('/pos');
    await expect(page.getByText(product.name)).toBeVisible();

    // 3. Putus koneksi jaringan (Simulasi Mode Offline)
    await context.setOffline(true);
    await expect(page.getByText('Mode Offline')).toBeVisible();

    // 4. Tambahkan 2 unit produk ke keranjang & selesaikan transaksi saat Offline
    const productCard = page.locator('button', { hasText: product.sku });
    await productCard.click();
    await productCard.click();
    await page.getByRole('button', { name: /Simpan & Selesaikan Transaksi/i }).click();

    await expect(page.getByText('Transaksi Tersimpan Lokal')).toBeVisible();
    await page.getByRole('button', { name: 'Selesai', exact: true }).click();

    // 5. Cek halaman Riwayat saat masih Offline -> status harus Pending
    await page.goto('/sales');
    await expect(page.locator('tbody').getByText('Pending').first()).toBeVisible();

    // 6. Pulihkan koneksi jaringan (Simulasi Online kembali)
    await context.setOffline(false);
    await expect(page.getByText('Online')).toBeVisible();

    const syncBtn = page.getByRole('button', { name: /Sync Sekarang/i }).first();
    if (await syncBtn.isEnabled()) {
      await syncBtn.click();
    }
    await expect(page.locator('tbody').getByText('Synced').first()).toBeVisible({
      timeout: 10000,
    });

    // 7. Verifikasi stok akhir di database PostgreSQL berkurang tepat 2 unit
    const prodAfterRes = await request.get(`${API_URL}/products`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const prodAfterList = (await prodAfterRes.json()).data;
    const updatedProduct = prodAfterList.find((p: { id: string }) => p.id === product.id);
    expect(updatedProduct.stock).toBe(initialServerStock - 2);
  });

  test('Skenario 3: Fault Injection DROP_AFTER_COMMIT & Idempotency Replay Tanpa Duplikasi', async ({
    request,
  }) => {
    const { token, product } = await createTestTenant(request);
    const stockBefore: number = product.stock;

    const clientTransactionId = randomUUID();
    const idempotencyKey = randomUUID();
    const payload = {
      clientTransactionId,
      idempotencyKey,
      transactionDate: new Date().toISOString(),
      paymentMethod: 'QRIS',
      items: [
        {
          productId: product.id,
          quantity: 1,
          unitPrice: product.sellPrice,
        },
      ],
    };

    const droppedRes = await request.post(`${API_URL}/sales/sync`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Idempotency-Key': idempotencyKey,
        'X-Fault-Mode': 'DROP_AFTER_COMMIT',
      },
      data: payload,
    });
    expect(droppedRes.status()).toBe(503);

    for (let attempt = 1; attempt <= 2; attempt++) {
      const retryRes = await request.post(`${API_URL}/sales/sync`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': idempotencyKey,
        },
        data: payload,
      });
      expect(retryRes.status()).toBe(200);
      const retryJson = await retryRes.json();
      expect(retryJson.data.idempotentReplay).toBe(true);
    }

    const prodAfterRes = await request.get(`${API_URL}/products`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const productAfter = (await prodAfterRes.json()).data.find(
      (p: { id: string }) => p.id === product.id
    );
    expect(productAfter.stock).toBe(stockBefore - 1);
  });

  test('Skenario 4: Deteksi Konflik Stok (HTTP 409) & Pencegahan Stok Negatif', async ({
    request,
  }) => {
    const { token, product } = await createTestTenant(request);
    const sharedIdempotencyKey = randomUUID();

    const conflictRes = await request.post(`${API_URL}/sales/sync`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Idempotency-Key': sharedIdempotencyKey,
      },
      data: {
        clientTransactionId: randomUUID(),
        idempotencyKey: sharedIdempotencyKey,
        transactionDate: new Date().toISOString(),
        paymentMethod: 'CASH',
        items: [
          {
            productId: product.id,
            quantity: 99999,
            unitPrice: product.sellPrice,
          },
        ],
      },
    });

    expect(conflictRes.status()).toBe(409);
    const conflictJson = await conflictRes.json();
    expect(conflictJson.code).toBe('INSUFFICIENT_STOCK');
  });
});