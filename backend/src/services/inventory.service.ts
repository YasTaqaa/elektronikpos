import { MovementType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/appError.js';
import { StockInInput, StockAdjustmentInput } from '../validation/inventory.schema.js';

export class InventoryService {
  async stockIn(userId: string, input: StockInInput) {
    return prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: input.productId, userId, isActive: true },
      });

      if (!product) {
        throw new AppError('Produk tidak ditemukan', 404, 'PRODUCT_NOT_FOUND');
      }

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { stock: { increment: input.quantity } },
      });

      const movement = await tx.inventoryMovement.create({
        data: {
          userId,
          productId: product.id,
          movementType: MovementType.STOCK_IN,
          quantity: input.quantity,
          notes: input.notes,
        },
      });

      return { product: updated, movement };
    });
  }

  async adjustment(userId: string, input: StockAdjustmentInput) {
    return prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: input.productId, userId, isActive: true },
      });

      if (!product) {
        throw new AppError('Produk tidak ditemukan', 404, 'PRODUCT_NOT_FOUND');
      }

      const delta = input.newStock - product.stock;

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { stock: input.newStock },
      });

      const movement = await tx.inventoryMovement.create({
        data: {
          userId,
          productId: product.id,
          movementType: MovementType.ADJUSTMENT,
          quantity: delta,
          notes: input.notes,
        },
      });

      return { product: updated, movement };
    });
  }

  async getMovements(userId: string, limit = 100) {
    return prisma.inventoryMovement.findMany({
      where: { userId },
      include: {
        product: {
          select: { id: true, sku: true, name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}