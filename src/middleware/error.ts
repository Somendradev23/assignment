import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(AppError.notFound(`Route not found: ${req.method} ${req.path}`));
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }
  const anyErr = err as { code?: string; message?: string };
  if (anyErr?.code === 'ER_DUP_ENTRY') {
    res.status(409).json({
      error: { code: 'CONFLICT', message: 'Duplicate entry violates a unique constraint' },
    });
    return;
  }
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' },
  });
}
