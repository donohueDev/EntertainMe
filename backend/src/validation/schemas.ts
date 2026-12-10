import { z } from 'zod';

// Rules mirror the frontend (RegisterPage + utils/isValidPassword.js).
const username = z
  .string()
  .regex(/^[a-zA-Z0-9]{3,30}$/, 'Username must be 3-30 letters or numbers');

const password = z
  .string()
  .min(6, 'Password must be at least 6 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[a-zA-Z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number')
  .regex(/[!@$%]/, 'Password must contain one of ! @ $ %');

const email = z.string().trim().email('Invalid email address').max(254).transform((e) => e.toLowerCase());
const token = z.string().min(1).max(256);
const recaptchaToken = z.string().min(1, 'Captcha token is required').max(4096);

export const registerSchema = z.object({ email, username, password, recaptchaToken });

export const loginSchema = z.object({
  // Accepts a username or an email, so only basic string checks here.
  username: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
  recaptchaToken,
});

export const verifyEmailSchema = z.object({ token });
export const emailOnlySchema = z.object({ email });
export const forgotPasswordSchema = z.object({ email, recaptchaToken });
export const verifyPasswordResetSchema = z.object({ token, newPassword: password, recaptchaToken });

export const googleExchangeSchema = z.object({ code: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid code') });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
});

// Ratings: MUI <Rating> with precision 0.5 and max 5; 0/null means "no rating".
const rating = z
  .number()
  .min(0)
  .max(5)
  .refine((n) => Number.isInteger(n * 2), 'Rating must be in steps of 0.5')
  .nullable()
  .optional();

// The review box can submit without choosing a status; store that as null.
const status = z
  .string()
  .trim()
  .max(30)
  .regex(/^[a-zA-Z -]*$/, 'Invalid status')
  .nullable()
  .optional()
  .transform((s) => (s ? s : null));

// Optional written review. Omitted leaves any saved review untouched; blank or
// null clears it. The limit mirrors MAX_REVIEW_LENGTH in frontend/src/config.js.
const review = z
  .string()
  .trim()
  .max(5000, 'Review must be at most 5000 characters')
  .nullable()
  .optional()
  .transform((s) => (s === '' ? null : s));

const blankToNull = (value: string | null | undefined) => (value === '' ? null : value);

// Web links only: rejects javascript: and data: URLs.
const webUrl = z
  .union([z.literal(''), z.string().trim().max(500).regex(/^https?:\/\/[^\s<>"']+$/i, 'Must be a link starting with http:// or https://')])
  .nullable()
  .optional()
  .transform(blankToNull);

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be at most ${max} characters`).nullable().optional().transform(blankToNull);

// Fields not listed here are dropped, so a request can't set anything else.
export const profileUpdateSchema = z.object({
  display_name: optionalText(50, 'Display name'),
  avatar_url: webUrl,
  bio: optionalText(500, 'Bio'),
  location: optionalText(100, 'Location'),
  website: webUrl,
});

const contentId = z.number().int().positive();

export const gameRatingSchema = z.object({ gameId: contentId, rating, status, review });
export const animeRatingSchema = z.object({ animeId: contentId, rating, status, review });
