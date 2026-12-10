import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { SessionPayload, readSessionToken } from '../services/session';

// Extend Express Request type to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        username: string;
        sessionExpires: number;
      }
    }
  }
}

export const authenticateUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    res.status(401).json({ message: 'No token provided' });
    return;
  }

  let session: SessionPayload;
  try {
    session = readSessionToken(token);
  } catch {
    res.status(401).json({ message: 'Invalid token' });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, username: true, token_version: true },
    });
    // The version changes with the password, which ends every older session.
    if (!user || user.token_version !== (session.tv ?? 0)) {
      res.status(401).json({ message: 'Your session has ended. Please log in again.' });
      return;
    }

    req.user = { id: user.id, username: user.username, sessionExpires: session.exp };
    next();
  } catch (error) {
    // A database problem must not look like an invalid login.
    next(error);
  }
};

/**
 * For routes shaped like /:userId/...: only lets the authenticated user act
 * on their own data. Must run after authenticateUser.
 */
export const requireSameUser = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user || Number(req.params.userId) !== req.user.id) {
    res.status(403).json({ message: 'Forbidden' });
    return;
  }
  next();
};
