import { MovementType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/appError.js';
import { computeSalePayloadHash } from '../utils/hash.js';
import { SyncSaleInput } from '../validation/sale.schema.js';

export class SaleService {
  async syncSale(userId: string, headerIdempotencyKey: string, input: SyncSaleInput) {
    if (headerIdempotencyKey !== input.idempotencyKey) {
      throw new AppError(
        'Header X-Idempotency-Key tidak cocok dengan idempotencyKey di payload',
        400,
        'IDEMPOTENCY_KEY_MISMATCH'
      );
    }

    const payloadHash = computeSalePayloadHash(input);

    const existingRecord = await prisma.idempotencyRecord.findUnique({
      where: {
        userId_idempotencyKey: {
          userId,
          idempotencyKey: headerIdempotencyKey,
        },
      },
    });

    if (existingRecord) {
      if (existingRecord.payloadHash !== payloadHash) {
        throw new AppError(
          'Idempotency key sudah digunakan sebelumnya dengan muatan transaksi yang berbeda',
          409,
          'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH'
        );
      }

      const cachedBody = existingRecord.responseBody as Record<string, unknown>;
      return {
        statusCode: 200,
        data: {
          ...cachedBody,
          idempotentReplay: true,
        },
      };
    }

    try {
      const createdResult = await prisma.$transaction(async (tx) => {
        const qtyPerProduct = new Map<string, { quantity: number; unitPrice: number }>();
        for (const item of input.items) {
          const current = qtyPerProduct.get(item.productId);
          if (current) {
            current.quantity += item.quantity;
          } else {
            qtyPerProduct.set(item.productId, {
              quantity: item.quantity,
              unitPrice: item.unitPrice,
            });
          }
        }

        const productIds = Array.from(qtyPerProduct.keys());
        const dbProducts = await tx.product.findMany({
          where: { id: { in: productIds }, userId },
        });

        const productMap = new Map(dbProducts.map((p) => [p.id, p]));

        for (const [productId, requested] of qtyPerProduct.entries()) {
          const product = productMap.get(productId);
          if (!product || !product.isActive) {
            throw new AppError(
              `Produk dengan ID ${productId} tidak ditemukan atau nonaktif di server`,
              404,
              'PRODUCT_NOT_FOUND'
            );
          }

          if (product.stock < requested.quantity) {
            throw new AppError(
              `Stok server tidak mencukupi untuk "${product.name}" (Tersedia: ${product.stock}, Diminta: ${requested.quantity})`,
              409,
              'INSUFFICIENT_STOCK',
              {
                productId: product.id,
                sku: product.sku,
                productName: product.name,
                availableStock: product.stock,
                requestedQuantity: requested.quantity,
              }
            );
          }
        }

        let totalAmount = 0;
        const saleItemsToCreate: Array<{
          productId: string;
          productNameSnapshot: string;
          unitPriceSnapshot: number;
          quantity: number;
          subtotal: number;
        }> = [];

        for (const item of input.items) {
          const product = productMap.get(item.productId)!;
          const unitPrice = Number(item.unitPrice);
          const subtotal = unitPrice * item.quantity;
          totalAmount += subtotal;

          saleItemsToCreate.push({
            productId: product.id,
            productNameSnapshot: product.name,
            unitPriceSnapshot: unitPrice,
            quantity: item.quantity,
            subtotal,
          });
        }

        const sale = await tx.sale.create({
          data: {
            userId,
            clientTransactionId: input.clientTransactionId,
            idempotencyKey: headerIdempotencyKey,
            totalAmount,
            paymentMethod: input.paymentMethod,
            transactionDate: new Date(input.transactionDate),
            items: {
              create: saleItemsToCreate,
            },
          },
          include: {
            items: true,
          },
        });

        for (const [productId, requested] of qtyPerProduct.entries()) {
          const updated = await tx.product.updateMany({
            where: {
              id: productId,
              userId,
              stock: { gte: requested.quantity },
            },
            data: {
              stock: { decrement: requested.quantity },
            },
          });

          if (updated.count === 0) {
            const latestProd = await tx.product.findUnique({ where: { id: productId } });
            throw new AppError(
              `Konflik stok bersamaan pada "${latestProd?.name || productId}"`,
              409,
              'INSUFFICIENT_STOCK'
            );
          }

          await tx.inventoryMovement.create({
            data: {
              userId,
              productId,
              movementType: MovementType.SALE,
              quantity: -requested.quantity,
              referenceId: sale.id,
              notes: `Penjualan POS (Client TX: ${input.clientTransactionId})`,
            },
          });
        }

        const formattedResponse = {
          sale: {
            id: sale.id,
            clientTransactionId: sale.clientTransactionId,
            idempotencyKey: sale.idempotencyKey,
            totalAmount: Number(sale.totalAmount),
            paymentMethod: sale.paymentMethod,
            transactionDate: sale.transactionDate.toISOString(),
            createdAt: sale.createdAt.toISOString(),
            items: sale.items.map((si) => ({
              id: si.id,
              productId: si.productId,
              productNameSnapshot: si.productNameSnapshot,
              unitPriceSnapshot: Number(si.unitPriceSnapshot),
              quantity: si.quantity,
              subtotal: Number(si.subtotal),
            })),
          },
          idempotentReplay: false,
        };

        await tx.idempotencyRecord.create({
          data: {
            userId,
            idempotencyKey: headerIdempotencyKey,
            payloadHash,
            responseStatus: 201,
            responseBody: formattedResponse,
          },
        });

        return formattedResponse;
      });

      return {
        statusCode: 201,
        data: createdResult,
      };
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error) {
        const prismaErr = error as { code?: string };
        if (prismaErr.code === 'P2002') {
          const concurrentRecord = await prisma.idempotencyRecord.findUnique({
            where: {
              userId_idempotencyKey: {
                userId,
                idempotencyKey: headerIdempotencyKey,
              },
            },
          });

          if (concurrentRecord && concurrentRecord.payloadHash === payloadHash) {
            const cachedBody = concurrentRecord.responseBody as Record<string, unknown>;
            return {
              statusCode: 200,
              data: {
                ...cachedBody,
                idempotentReplay: true,
              },
            };
          }
        }
      }
      throw error;
    }
  }

  async getAllSales(userId: string, limit = 100) {
    const sales = await prisma.sale.findMany({
      where: { userId },
      include: {
        items: true,
      },
      orderBy: { transactionDate: 'desc' },
      take: limit,
    });

    return sales.map((s) => ({
      id: s.id,
      clientTransactionId: s.clientTransactionId,
      idempotencyKey: s.idempotencyKey,
      totalAmount: Number(s.totalAmount),
      paymentMethod: s.paymentMethod,
      transactionDate: s.transactionDate.toISOString(),
      createdAt: s.createdAt.toISOString(),
      items: s.items.map((i) => ({
        id: i.id,
        productId: i.productId,
        productNameSnapshot: i.productNameSnapshot,
        unitPriceSnapshot: Number(i.unitPriceSnapshot),
        quantity: i.quantity,
        subtotal: Number(i.subtotal),
      })),
    }));
  }

  async getSaleById(userId: string, id: string) {
    const sale = await prisma.sale.findFirst({
      where: { id, userId },
      include: { items: true },
    });

    if (!sale) {
      throw new AppError('Transaksi penjualan tidak ditemukan', 404, 'SALE_NOT_FOUND');
    }

    return {
      id: sale.id,
      clientTransactionId: sale.clientTransactionId,
      idempotencyKey: sale.idempotencyKey,
      totalAmount: Number(sale.totalAmount),
      paymentMethod: sale.paymentMethod,
      transactionDate: sale.transactionDate.toISOString(),
      createdAt: sale.createdAt.toISOString(),
      items: sale.items.map((i) => ({
        id: i.id,
        productId: i.productId,
        productNameSnapshot: i.productNameSnapshot,
        unitPriceSnapshot: Number(i.unitPriceSnapshot),
        quantity: i.quantity,
        subtotal: Number(i.subtotal),
      })),
    };
  }
}