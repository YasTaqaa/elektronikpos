import { Router, Request, Response } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { ProductController } from '../controllers/product.controller.js';
import { InventoryController } from '../controllers/inventory.controller.js';
import { SaleController } from '../controllers/sale.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { env } from '../config/env.js';

const router = Router();

const authController = new AuthController();
const productController = new ProductController();
const inventoryController = new InventoryController();
const saleController = new SaleController();

// Health Check
router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'ElektronikPOS Backend API berjalan normal',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Autentikasi
router.post('/auth/register', (req, res, next) => authController.register(req, res, next));
router.post('/auth/login', (req, res, next) => authController.login(req, res, next));
router.get('/auth/me', authMiddleware, (req, res, next) => authController.me(req, res, next));

// Manajemen Produk
router.get('/products', authMiddleware, (req, res, next) => productController.getAll(req, res, next));
router.post('/products', authMiddleware, (req, res, next) => productController.create(req, res, next));
router.put('/products/:id', authMiddleware, (req, res, next) => productController.update(req, res, next));
router.delete('/products/:id', authMiddleware, (req, res, next) => productController.remove(req, res, next));

// Manajemen Stok & Riwayat Mutasi
router.post('/inventory/stock-in', authMiddleware, (req, res, next) => inventoryController.stockIn(req, res, next));
router.post('/inventory/adjustment', authMiddleware, (req, res, next) => inventoryController.adjustment(req, res, next));
router.get('/inventory/movements', authMiddleware, (req, res, next) => inventoryController.getMovements(req, res, next));

// Sinkronisasi & Riwayat Penjualan (Idempotent)
router.post('/sales/sync', authMiddleware, (req, res, next) => saleController.sync(req, res, next));
router.get('/sales', authMiddleware, (req, res, next) => saleController.getAll(req, res, next));
router.get('/sales/:id', authMiddleware, (req, res, next) => saleController.getById(req, res, next));

export default router;