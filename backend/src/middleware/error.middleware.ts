import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/appError.js';

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  // 1. Error validasi input dari Zod (kompatibel Zod v3 & v4)
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Data input tidak valid',
      errors: err.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  // 2. Custom AppError dari logika bisnis
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code || 'APP_ERROR',
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  // 3. Error Constraint / Record Prisma (cek properti code P2002 / P2025)
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const prismaErr = err as { code?: string };
    if (prismaErr.code === 'P2002') {
      return res.status(409).json({
        success: false,
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: 'Data sudah terdaftar (duplikasi nilai unik pada database)',
      });
    }
    if (prismaErr.code === 'P2025') {
      return res.status(404).json({
        success: false,
        code: 'RECORD_NOT_FOUND',
        message: 'Data tidak ditemukan di database',
      });
    }
  }

  // 4. Error tidak terduga lainnya
  console.error('❌ [UNHANDLED ERROR]:', err);
  return res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Terjadi kesalahan internal pada server',
  });
}