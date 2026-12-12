import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';

/**
 * Middleware Fault Injection untuk keperluan pengujian ketahanan (resilience testing).
 * Hanya aktif saat NODE_ENV !== 'production'.
 * Mendukung header:
 * - X-Fault-Delay-Ms: menunda pemrosesan (ms)
 * - X-Fault-Mode: '500' (simulasi server error sebelum proses) | 'DROP_AFTER_COMMIT' (simulasi putus respons setelah transaksi tersimpan)
 */
export async function faultInjectionMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (env.NODE_ENV === 'production') {
    return next();
  }

  const delayHeader = req.header('X-Fault-Delay-Ms');
  if (delayHeader) {
    const delayMs = Math.min(Math.max(Number(delayHeader) || 0, 0), 15000);
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  const faultMode = req.header('X-Fault-Mode');

  if (faultMode === '500') {
    return res.status(500).json({
      success: false,
      code: 'SIMULATED_SERVER_ERROR',
      message: 'Simulasi gangguan server (HTTP 500) oleh Fault Injection Middleware',
    });
  }

  if (faultMode === 'DROP_AFTER_COMMIT') {
    // Biarkan controller & database memproses transaksi sampai selesai,
    // tetapi intercept pengiriman respons agar klien menerima HTTP 503 (simulasi koneksi terputus sebelum ACK diterima klien)
    const originalJson = res.json.bind(res);
    res.json = ((_body: unknown) => {
      res.status(503);
      return originalJson({
        success: false,
        code: 'SIMULATED_CONNECTION_DROP_AFTER_COMMIT',
        message: 'Simulasi koneksi terputus setelah transaksi di-commit di server',
      });
    }) as typeof res.json;
  }

  return next();
}