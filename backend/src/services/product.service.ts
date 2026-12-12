import { MovementType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/appError.js';
import { CreateProductInput, UpdateProductInput } from '../validation/product.schema.js';

export class ProductService {
  async getAllProducts(userId: string) {
    const products = await prisma.product.findMany({
      where: { userId, isActive: true },
      orderBy: { name: 'asc' },
    });

    return products.map((p) => ({
      ...p,
      costPrice: Number(p.costPrice),
      sellPrice: Number(p.sellPrice),
    }));
  }

  async createProduct(userId: string, input: CreateProductInput) {
    const existingSku = await prisma.product.findUnique({
      where: {
        userId_sku: {
          userId,
          sku: input.sku,
        },
      },
    });

    if (existingSku) {
      throw new AppError(`Kode SKU "${input.sku}" sudah digunakan di toko Anda`, 409, 'DUPLICATE_SKU');
    }

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          userId,
          sku: input.sku,
          name: input.name,
          category: input.category,
          costPrice: input.costPrice,
          sellPrice: input.sellPrice,
          stock: input.stock,
          minStock: input.minStock,
        },
      });

      if (input.stock > 0) {
        await tx.inventoryMovement.create({
          data: {
            userId,
            productId: product.id,
            movementType: MovementType.INITIAL_STOCK,
            quantity: input.stock,
            notes: 'Stok awal saat penambahan produk baru',
          },
        });
      }

      return product;
    });

    return {
      ...created,
      costPrice: Number(created.costPrice),
      sellPrice: Number(created.sellPrice),
    };
  }

  async updateProduct(userId: string, id: string, input: UpdateProductInput) {
    const existing = await prisma.product.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new AppError('Produk tidak ditemukan', 404, 'PRODUCT_NOT_FOUND');
    }

    if (input.sku && input.sku !== existing.sku) {
      const duplicateSku = await prisma.product.findUnique({
        where: {
          userId_sku: {
            userId,
            sku: input.sku,
          },
        },
      });
      if (duplicateSku) {
        throw new AppError(`Kode SKU "${input.sku}" sudah digunakan`, 409, 'DUPLICATE_SKU');
      }
    }

    const updated = await prisma.product.update({
      where: { id },
      data: input,
    });

    return {
      ...updated,
      costPrice: Number(updated.costPrice),
      sellPrice: Number(updated.sellPrice),
    };
  }

  async deleteProduct(userId: string, id: string) {
    const existing = await prisma.product.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new AppError('Produk tidak ditemukan', 404, 'PRODUCT_NOT_FOUND');
    }

    await prisma.product.update({
      where: { id },
      data: { isActive: false },
    });

    return { id };
  }
}