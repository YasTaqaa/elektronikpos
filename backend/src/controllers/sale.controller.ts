import { Request, Response, NextFunction } from 'express';
import { SaleService } from '../services/sale.service.js';
import { syncSaleSchema } from '../validation/sale.schema.js';
import { AppError, sendSuccess } from '../utils/appError.js';

const saleService = new SaleService();

export class SaleController {
  async sync(req: Request, res: Response, next: NextFunction) {
    try {
      const headerKey = req.header('X-Idempotency-Key');
      if (!headerKey) {
        throw new AppError(
          'Header X-Idempotency-Key wajib disertakan pada permintaan sinkronisasi',
          400,
          'MISSING_IDEMPOTENCY_KEY'
        );
      }

      const validated = syncSaleSchema.parse(req.body);
      const userId = req.user!.userId;

      const result = await saleService.syncSale(userId, headerKey.trim(), validated);
      const message = result.data.idempotentReplay
        ? 'Transaksi sudah tersinkron sebelumnya (Idempotent Replay)'
        : 'Transaksi penjualan berhasil disinkronkan';

      return sendSuccess(res, result.data, message, result.statusCode);
    } catch (error) {
      return next(error);
    }
  }

  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const sales = await saleService.getAllSales(req.user!.userId);
      return sendSuccess(res, sales, 'Daftar transaksi penjualan berhasil diambil');
    } catch (error) {
      return next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const sale = await saleService.getSaleById(req.user!.userId, id);
      return sendSuccess(res, sale, 'Detail transaksi penjualan berhasil diambil');
    } catch (error) {
      return next(error);
    }
  }
}