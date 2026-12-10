import { Request, Response, NextFunction } from 'express';
import { ZodType } from 'zod';

/**
 * Validates req.body against a zod schema and replaces it with the parsed
 * result. Rejecting non-matching shapes here also blocks Prisma operator
 * injection (e.g. sending `{ "token": { "not": "x" } }` instead of a string).
 */
export const validateBody =
  (schema: ZodType) => (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        message: result.error.issues[0]?.message ?? 'Invalid input',
        errors: result.error.issues.map(({ path, message }) => ({ path, message })),
      });
      return;
    }
    req.body = result.data;
    next();
  };
