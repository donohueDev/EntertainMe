import { Request } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const MINUTE = 60 * 1000;

/**
 * The visitor's address. Render sits behind Cloudflare, which sets this header
 * itself, so visitors can't fake it. X-Forwarded-For can be faked.
 */
const clientIp = (req: Request): string => {
  const cloudflareIp = process.env.NODE_ENV === 'production' ? req.get('cf-connecting-ip') : undefined;
  return ipKeyGenerator(cloudflareIp ?? req.ip ?? 'unknown');
};

const limiter = (limit: number, windowMs: number, key: (req: Request) => string = clientIp) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator: key,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many requests. Please wait a while and try again.' },
    skip: () => process.env.NODE_ENV === 'test',
  });

/** Every request. Roomy enough for browsing and search-as-you-type. */
export const globalLimit = limiter(300, 5 * MINUTE);

/** Logins, password changes, token checks: slows down guessing. */
export const authLimit = limiter(20, 15 * MINUTE);

export const registerLimit = limiter(10, 60 * MINUTE);

/** Anything that sends email: per visitor, and per recipient. */
export const emailLimits = [
  limiter(10, 60 * MINUTE),
  limiter(4, 60 * MINUTE, (req) => `${req.path}:${String(req.body.email).toLowerCase()}`),
];
