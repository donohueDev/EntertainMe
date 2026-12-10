import crypto from 'crypto';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { User } from '@prisma/client';

dotenv.config();

const secret = process.env.JWT_SECRET;
if (!secret) {
  throw new Error('JWT_SECRET is not defined in environment variables');
}
const JWT_SECRET: string = secret;
const SESSION_SECONDS = 7 * 24 * 60 * 60;

export interface SessionPayload {
  userId: number;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
  tv?: number; // token_version; missing on tokens issued before it existed
  exp: number;
}

type SessionUser = Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url' | 'token_version'>;

/** Creates a login token. Pass expiresAt to reissue one without extending it. */
export const createSessionToken = (user: SessionUser, expiresAt?: number): string =>
  jwt.sign(
    {
      userId: user.id,
      username: user.username,
      display_name: user.display_name,
      avatar_url: user.avatar_url,
      tv: user.token_version,
      exp: expiresAt ?? Math.floor(Date.now() / 1000) + SESSION_SECONDS,
    },
    JWT_SECRET,
    { algorithm: 'HS256' }
  );

/** Throws if the token is invalid or expired. */
export const readSessionToken = (token: string): SessionPayload =>
  jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as unknown as SessionPayload;

export const randomToken = (): string => crypto.randomBytes(32).toString('hex');

/** Emailed tokens are stored hashed, so a database leak doesn't expose usable links. */
export const hashToken = (token: string): string => crypto.createHash('sha256').update(token).digest('hex');

export const safeEqual = (a: string, b: string): boolean =>
  crypto.timingSafeEqual(Buffer.from(hashToken(a)), Buffer.from(hashToken(b)));

// After Google sign-in the browser gets a one-time code to swap for its login
// token, which keeps the token itself out of URLs and browser history. Kept in
// memory because the API runs as a single instance.
const CODE_LIFETIME_MS = 60_000;
const codes = new Map<string, { userId: number; expires: number }>();

export const createLoginCode = (userId: number): string => {
  const now = Date.now();
  for (const [key, value] of codes) if (value.expires < now) codes.delete(key);
  const code = randomToken();
  codes.set(hashToken(code), { userId, expires: now + CODE_LIFETIME_MS });
  return code;
};

/** Returns the user ID for a valid code, which then stops working. */
export const redeemLoginCode = (code: string): number | null => {
  const key = hashToken(code);
  const entry = codes.get(key);
  codes.delete(key);
  return entry && entry.expires >= Date.now() ? entry.userId : null;
};
