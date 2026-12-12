import { Request, Response, NextFunction } from 'express';
import { ProductService } from '../services/product.service.js';
import { createProductSchema, updateProductSchema } from '../validation/product.schema.js';
import { sendSuccess } from '../utils/appError.js';

const productService = new ProductService();

export class ProductController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const products = await productService.getAllProducts(req.user!.userId);
      return sendSuccess(res, products, 'Daftar produk berhasil diambil');
    } catch (error) {
      return next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = createProductSchema.parse(req.body);
      const product = await productService.createProduct(req.user!.userId, validated);
      return sendSuccess(res, product, 'Produk berhasil ditambahkan', 201);
    } catch (error) {
      return next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const validated = updateProductSchema.parse(req.body);
      const product = await productService.updateProduct(req.user!.userId, id, validated);
      return sendSuccess(res, product, 'Produk berhasil diperbarui');
    } catch (error) {
      return next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      await productService.deleteProduct(req.user!.userId, id);
      return sendSuccess(res, null, 'Produk berhasil dihapus');
    } catch (error) {
      return next(error);
    }
  }
}