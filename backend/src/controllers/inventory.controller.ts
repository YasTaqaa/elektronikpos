import { Request, Response, NextFunction } from 'express';
import { InventoryService } from '../services/inventory.service.js';
import { stockInSchema, stockAdjustmentSchema } from '../validation/inventory.schema.js';
import { sendSuccess } from '../utils/appError.js';

const inventoryService = new InventoryService();

export class InventoryController {
  async stockIn(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = stockInSchema.parse(req.body);
      const result = await inventoryService.stockIn(req.user!.userId, validated);
      return sendSuccess(res, result, 'Stok masuk berhasil dicatat', 201);
    } catch (error) {
      return next(error);
    }
  }

  async adjustment(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = stockAdjustmentSchema.parse(req.body);
      const result = await inventoryService.adjustment(req.user!.userId, validated);
      return sendSuccess(res, result, 'Penyesuaian stok berhasil dicatat', 201);
    } catch (error) {
      return next(error);
    }
  }

  async getMovements(req: Request, res: Response, next: NextFunction) {
    try {
      const movements = await inventoryService.getMovements(req.user!.userId);
      return sendSuccess(res, movements, 'Riwayat pergerakan stok berhasil diambil');
    } catch (error) {
      return next(error);
    }
  }
}