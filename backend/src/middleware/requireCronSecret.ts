import { Request, Response, NextFunction } from 'express';
import { safeEqual } from '../services/session';

const NODE_ENV = process.env.NODE_ENV ?? 'development';

/**
 * Protects maintenance endpoints (data imports, top-50 refresh) with the
 * CRON_SECRET bearer token. Outside production it lets requests through so
 * the home page's "load data" button keeps working for local seeding.
 */
export const requireCronSecret = (req: Request, res: Response, next: NextFunction): void => {
  if (NODE_ENV !== 'production') {
    next();
    return;
  }

  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.authorization ?? '', `Bearer ${secret}`)) {
    console.warn(`Unauthorized maintenance request: ${req.method} ${req.originalUrl}`);
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  next();
};
