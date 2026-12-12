import { PrismaClient, MovementType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Memulai proses seeding database ElektronikPOS...');

  // 1. Buat akun pemilik/admin demo dengan password ter-hash
  const demoEmail = 'admin@elektronikpos.local';
  const rawPassword = 'Admin123!';
  const passwordHash = await bcrypt.hash(rawPassword, 10);

  const adminUser = await prisma.user.upsert({
    where: { email: demoEmail },
    update: {
      name: 'Pemilik Toko Elektronik',
      passwordHash,
    },
    create: {
      name: 'Pemilik Toko Elektronik',
      email: demoEmail,
      passwordHash,
    },
  });

  console.log(`✅ Akun demo siap: ${adminUser.email} (Password: ${rawPassword})`);

  // 2. Daftar 10 produk elektronik awal toko
  const initialProducts = [
    {
      sku: 'ELK-001',
      name: 'Kabel HDMI 2.0 High Speed 2M',
      category: 'Kabel & Konektor',
      costPrice: 22000,
      sellPrice: 35000,
      stock: 25,
      minStock: 5,
    },
    {
      sku: 'ELK-002',
      name: 'Mouse Wireless Silent Click 2.4GHz',
      category: 'Aksesoris Komputer',
      costPrice: 45000,
      sellPrice: 75000,
      stock: 18,
      minStock: 5,
    },
    {
      sku: 'ELK-003',
      name: 'Keyboard Office USB Wired',
      category: 'Aksesoris Komputer',
      costPrice: 55000,
      sellPrice: 85000,
      stock: 15,
      minStock: 4,
    },
    {
      sku: 'ELK-004',
      name: 'Flashdisk USB 3.0 32GB',
      category: 'Penyimpanan',
      costPrice: 48000,
      sellPrice: 70000,
      stock: 30,
      minStock: 6,
    },
    {
      sku: 'ELK-005',
      name: 'Charger HP Fast Charging 20W Type-C',
      category: 'Charger & Daya',
      costPrice: 50000,
      sellPrice: 85000,
      stock: 20,
      minStock: 5,
    },
    {
      sku: 'ELK-006',
      name: 'Headset Gaming Stereo Mic 3.5mm',
      category: 'Audio',
      costPrice: 65000,
      sellPrice: 110000,
      stock: 12,
      minStock: 3,
    },
    {
      sku: 'ELK-007',
      name: 'Kabel USB Type-C Braided 1.5M',
      category: 'Kabel & Konektor',
      costPrice: 15000,
      sellPrice: 28000,
      stock: 40,
      minStock: 10,
    },
    {
      sku: 'ELK-008',
      name: 'Speaker Bluetooth Portable Bass',
      category: 'Audio',
      costPrice: 95000,
      sellPrice: 150000,
      stock: 8,
      minStock: 3,
    },
    {
      sku: 'ELK-009',
      name: 'Adaptor Universal Multi Voltase 12V',
      category: 'Charger & Daya',
      costPrice: 35000,
      sellPrice: 60000,
      stock: 14,
      minStock: 4,
    },
    {
      sku: 'ELK-010',
      name: 'Stop Kontak 4 Lubang + Saklar 3M',
      category: 'Kelistrikan',
      costPrice: 32000,
      sellPrice: 55000,
      stock: 22,
      minStock: 5,
    },
  ];

  for (const item of initialProducts) {
    const existing = await prisma.product.findUnique({
      where: { sku: item.sku },
    });

    if (!existing) {
      await prisma.$transaction(async (tx) => {
        const createdProduct = await tx.product.create({
          data: item,
        });

        await tx.inventoryMovement.create({
          data: {
            productId: createdProduct.id,
            movementType: MovementType.INITIAL_STOCK,
            quantity: item.stock,
            referenceId: 'SEED-INIT',
            notes: 'Stok awal inisialisasi katalog toko',
          },
        });
      });
      console.log(`   + Produk ditambahkan: [${item.sku}] ${item.name} (Stok: ${item.stock})`);
    } else {
      console.log(`   • Produk sudah ada (dilewati): [${item.sku}] ${item.name}`);
    }
  }

  console.log('🎉 Seeding database selesai!');
}

main()
  .catch((e) => {
    console.error('❌ Terjadi kesalahan saat seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });