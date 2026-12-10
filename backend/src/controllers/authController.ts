import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { http, parseResponse } from '../lib/http';
import { googleTokenSchema, googleUserSchema } from '../validation/external';
import {
  createLoginCode,
  createSessionToken,
  hashToken,
  randomToken,
  redeemLoginCode,
  safeEqual,
} from '../services/session';
import { verifyTurnstile } from '../utils/verifyRecaptcha';
import { sendEmail } from '../utils/sendEmail';
import { createVerificationEmailTemplate, createPasswordResetEmailTemplate } from '../utils/emailTemplates';
import prisma from '../lib/prisma';

dotenv.config();

// Request bodies on the POST routes are validated by zod schemas in
// routes/auth.ts (validation/schemas.ts) before these handlers run.

// Base URL for the links in emails. Never fall back to localhost in production:
// it would send every user a dead link.
const FRONTEND_URL = (
  process.env.FRONTEND_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://www.entertainme.pro' : 'http://localhost:3000')
).replace(/\/+$/, '');

interface RegisterRequest {
  email: string;
  username: string;
  password: string;
  recaptchaToken: string;
}

interface LoginRequest {
  username: string;
  password: string;
  recaptchaToken: string;
}

interface VerifyEmailRequest {
  token: string;
}

const SALT_ROUNDS = 10;

// Compared against when no account matches, so a login takes just as long
// whether or not the account exists.
const DUMMY_HASH = bcrypt.hash(randomToken(), SALT_ROUNDS);

const VERIFICATION_LIFETIME_MS = 24 * 60 * 60 * 1000;
const RESET_LIFETIME_MS = 60 * 60 * 1000;

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'unknown error');

const isProduction = process.env.NODE_ENV === 'production';

// Ties a Google sign-in to the browser that started it
const STATE_COOKIE = isProduction ? '__Host-oauth_state' : 'oauth_state';
const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax' as const,
  path: '/',
};

const googleRedirectUri = () =>
  (isProduction ? process.env.GOOGLE_REDIRECT_URI_PROD : process.env.GOOGLE_REDIRECT_URI_DEV) ?? '';

const readCookie = (req: Request, name: string): string | undefined =>
  req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);

/** A free username based on an email address: 3-30 letters and numbers. */
const pickUsername = async (email: string): Promise<string> => {
  const base = email.split('@')[0].replace(/[^a-zA-Z0-9]/g, '').slice(0, 24).padEnd(3, '0');
  for (let i = 0; ; i++) {
    const username = i ? `${base}${i}` : base;
    if (!(await prisma.user.findUnique({ where: { username } }))) return username;
  }
};

/** Issues and emails a new verification link. */
const sendVerification = async (user: { id: number; username: string; email: string }): Promise<boolean> => {
  const token = randomToken();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      verification_token: hashToken(token),
      verification_token_expires: new Date(Date.now() + VERIFICATION_LIFETIME_MS),
    },
  });
  return sendEmail({ to: user.email, ...createVerificationEmailTemplate(user.username, token, FRONTEND_URL) });
};

/** Issues and emails a password reset link. */
const sendPasswordReset = async (user: { id: number; username: string; email: string }): Promise<boolean> => {
  const token = randomToken();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      reset_token: hashToken(token),
      reset_token_expires: new Date(Date.now() + RESET_LIFETIME_MS),
    },
  });
  return sendEmail({ to: user.email, ...createPasswordResetEmailTemplate(user.username, token, FRONTEND_URL) });
};

/**
 * Finishes work after the response is sent. Otherwise the response time (or a
 * failed email) would reveal which email addresses have accounts.
 */
const inBackground = (label: string, work: Promise<unknown>) => {
  work.catch((error) => console.error(`${label} failed:`, errorMessage(error)));
};

export const authController = {
  register: async (req: Request<object, {}, RegisterRequest>, res: Response) => {
    const { email, username, password, recaptchaToken } = req.body;

    try {
      // Verify reCAPTCHA token
      const isValid = await verifyTurnstile(recaptchaToken);
      if (!isValid) {
        return res.status(400).json({ message: 'Failed to verify you are human. Please try again.' });
      }

      // Check if username or email already exists
      const existingUser = await prisma.user.findFirst({
        where: {
          OR: [
            { username: username },
            { email: email }
          ]
        }
      });

      if (existingUser) {
        if (existingUser.username === username) {
          return res.status(400).json({ message: 'Username already taken. Please choose a different username.' });
        }
        if (existingUser.email === email) {
          return res.status(400).json({ message: 'Email already registered. Please use a different email.' });
        }
      }

      const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

      const newUser = await prisma.user.create({
        data: { email, username, password: hashedPassword, email_verified: false },
      });

      const emailSent = await sendVerification(newUser);

      // The account exists either way, so a failed email is still a 201.
      return res.status(201).json({
        message: emailSent
          ? 'Registration successful! Please check your email to verify your account.'
          : "Your account was created, but we couldn't send the verification email. Please use the resend button to try again.",
        emailSent,
        userId: newUser.id,
      });

    } catch (error) {
      console.error('Registration failed:', error);
      return res.status(500).json({ message: 'Internal server error during registration' });
    }
  },

  verifyEmail: async (req: Request<object, {}, VerifyEmailRequest>, res: Response) => {
    const { token } = req.body;

    try {
      // Find user with matching verification token
      const user = await prisma.user.findFirst({
        where: {
          verification_token: hashToken(token),
          verification_token_expires: {
            gte: new Date() // Token hasn't expired
          }
        }
      });

      if (!user) {
        return res.status(400).json({ message: 'Invalid or expired verification token' });
      }

      // Update user to mark email as verified
      await prisma.user.update({
        where: { id: user.id },
        data: {
          email_verified: true,
          verification_token: null,
          verification_token_expires: null
        }
      });

      return res.status(200).json({ message: 'Email verified successfully' });
    } catch (error) {
      console.error('Error verifying email:', error);
      return res.status(500).json({ message: 'Server error verifying email' });
    }
  },

  resendVerification: async (req: Request, res: Response) => {
    const { email } = req.body;

    try {
      const user = await prisma.user.findUnique({ where: { email } });

      // Same answer whether or not the account exists or needs verifying
      res.status(200).json({ message: 'Verification email sent if account exists' });

      if (user && !user.email_verified) {
        inBackground('Resending verification', sendVerification(user));
      }
    } catch (error) {
      console.error('Error resending verification:', errorMessage(error));
      if (!res.headersSent) res.status(500).json({ message: 'Server error sending verification email' });
    }
  },

  login: async (req: Request<object, {}, LoginRequest>, res: Response) => {
    const { username, password, recaptchaToken } = req.body;

    try {
      // Verify reCAPTCHA token
      const isValid = await verifyTurnstile(recaptchaToken);
      if (!isValid) {
        return res.status(400).json({ message: 'Failed to verify you are human. Please try again.' });
      }

      // Find user by username
      const user = await prisma.user.findFirst({
        where: {
          OR: [
            { username: username },
            { email: username.toLowerCase() } // Allow login with email too
          ]
        }
      });

      const isValidPassword = await bcrypt.compare(password, user?.password || (await DUMMY_HASH));
      if (!user || !isValidPassword) {
        return res.status(401).json({ message: 'Invalid username or password' });
      }

      // Check if email is verified
      if (!user.email_verified) {
        return res.status(403).json({ 
          message: 'Please verify your email before logging in',
          requiresVerification: true,
          user: {
            email: user.email // Include email in response for verification flow
          }
        });
      }

      // Update login stats
      await prisma.user.update({
        where: { id: user.id },
        data: {
          last_login: new Date(),
          last_activity: new Date(),
          login_count: {
            increment: 1
          }
        }
      });

      const token = createSessionToken(user);

      return res.status(200).json({
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          display_name: user.display_name,
          avatar_url: user.avatar_url,
          preferences: user.preferences,
        }
      });
    } catch (error) {
      console.error('Login error:', error);
      return res.status(500).json({ message: 'Server error during login' });
    }
  },

  getCurrentUser: async (req: Request, res: Response) => {
    // The authenticateUser middleware will have already verified the token
    // and attached the user to req.user
    return res.json({ 
      userId: req.user?.id, 
      username: req.user?.username 
    });
  },

  checkVerificationStatus: async (req: Request, res: Response) => {
    const { email } = req.query;

    if (typeof email !== 'string' || !email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    try {
      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase() }
      });

      // Return false if user doesn't exist (to prevent email enumeration)
      if (!user) {
        return res.status(200).json({ isVerified: false });
      }

      return res.status(200).json({ isVerified: user.email_verified });
    } catch (error) {
      console.error('Error checking verification status:', error);
      return res.status(500).json({ message: 'Server error checking verification status' });
    }
  },
  changePassword: async (req: Request, res: Response) => {
    // Get userId from req.user (set by authenticateUser middleware)
    const userId = req.user?.id;
    const { currentPassword, newPassword } = req.body;

    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    try {
      // Find user by ID
      const user = await prisma.user.findUnique({
        where: { id: userId }
      });

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Check current password
      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Current password is incorrect.' });
      }

      // Raising token_version logs out every other session
      const updated = await prisma.user.update({
        where: { id: userId },
        data: {
          password: await bcrypt.hash(newPassword, SALT_ROUNDS),
          token_version: { increment: 1 },
          reset_token: null,
          reset_token_expires: null,
        },
      });

      // A new token keeps this session logged in
      return res.status(200).json({ message: 'Password changed successfully.', token: createSessionToken(updated) });
    } catch (error) {
      console.error('Error changing password:', error);
      return res.status(500).json({ message: 'Server error changing password' });
    }
  },
  forgotPassword: async (req: Request, res: Response) => {
    const { email, recaptchaToken } = req.body;

    try {
      // Verify reCAPTCHA token
      const isValid = await verifyTurnstile(recaptchaToken);
      if (!isValid) {
        return res.status(400).json({ message: 'Failed to verify you are human. Please try again.' });
      }
      const user = await prisma.user.findUnique({ where: { email } });

      // Same answer whether or not the account exists
      res.status(200).json({ message: 'If an account with that email exists, a password reset link has been sent.' });

      if (user) {
        inBackground('Sending password reset', sendPasswordReset(user));
      }
    } catch (error) {
      console.error('Error sending password reset email:', errorMessage(error));
      if (!res.headersSent) res.status(500).json({ message: 'Server error sending password reset email' });
    }
  },

  verifyPasswordReset: async (req: Request, res: Response) => {
    const { token, newPassword, recaptchaToken } = req.body;

    try {
      // Verify reCAPTCHA token
      const isValid = await verifyTurnstile(recaptchaToken);
      if (!isValid) {
        return res.status(400).json({ message: 'Failed to verify you are human. Please try again.' });
      }

      // Find user with matching reset token that hasn't expired
      const user = await prisma.user.findFirst({
        where: {
          reset_token: hashToken(token),
          reset_token_expires: {
            gte: new Date() // Token hasn't expired
          }
        }
      });

      if (!user) {
        return res.status(400).json({ message: 'Invalid or expired reset token. Please request a new password reset link.' });
      }

      // Raising token_version logs out every existing session
      await prisma.user.update({
        where: { id: user.id },
        data: {
          password: await bcrypt.hash(newPassword, SALT_ROUNDS),
          token_version: { increment: 1 },
          reset_token: null,
          reset_token_expires: null,
        },
      });

      return res.status(200).json({ message: 'Password reset successful' });
    } catch (error) {
      console.error('Error verifying password reset:', error);
      return res.status(500).json({ message: 'Server error verifying password reset' });
    }
  },

  // Step 1: send the browser to Google
  googleAuth: async (req: Request, res: Response) => {
    const { nonce } = req.query;
    if (typeof nonce !== 'string' || !/^[a-f0-9]{32,64}$/.test(nonce)) {
      return res.redirect(`${FRONTEND_URL}/auth/login?error=google`);
    }

    const state = randomToken();
    res.cookie(STATE_COOKIE, `${state}.${nonce}`, { ...STATE_COOKIE_OPTIONS, maxAge: 10 * 60 * 1000 });

    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      redirect_uri: googleRedirectUri(),
      response_type: 'code',
      scope: 'email profile',
      state,
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  },

  // Step 2: Google sends the browser back here
  googleAuthCallback: async (req: Request, res: Response) => {
    const { code, state } = req.query;
    const [expectedState, nonce] = readCookie(req, STATE_COOKIE)?.split('.') ?? [];
    res.clearCookie(STATE_COOKIE, STATE_COOKIE_OPTIONS);

    try {
      if (typeof code !== 'string' || typeof state !== 'string' || !expectedState || !safeEqual(state, expectedState)) {
        throw new Error('missing code or state mismatch');
      }

      const tokenResponse = await http.post('https://oauth2.googleapis.com/token', {
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: googleRedirectUri(),
        grant_type: 'authorization_code',
      });
      const { access_token } = parseResponse(googleTokenSchema, tokenResponse.data, 'Google');

      const userInfoResponse = await http.get('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      const googleUser = parseResponse(googleUserSchema, userInfoResponse.data, 'Google');
      if (!googleUser.verified_email) {
        throw new Error('Google email is not verified');
      }

      let user = await prisma.user.findUnique({ where: { email: googleUser.email } });

      if (!user) {
        user = await prisma.user.create({
          data: {
            email: googleUser.email,
            username: await pickUsername(googleUser.email),
            password: '', // no password login until they set one by email
            email_verified: true,
            authType: 'GOOGLE',
            avatar_url: googleUser.picture ?? null,
          },
        });
      } else if (!user.email_verified) {
        // Someone registered this address without proving they own it, so their
        // password must not work now that the real owner has signed in.
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            email_verified: true,
            password: '',
            authType: 'GOOGLE',
            token_version: { increment: 1 },
            verification_token: null,
            verification_token_expires: null,
            reset_token: null,
            reset_token_expires: null,
          },
        });
      }

      // In the fragment (#), so neither value reaches server logs
      const result = new URLSearchParams({ code: createLoginCode(user.id), nonce: nonce ?? '' });
      return res.redirect(`${FRONTEND_URL}/auth/oauth-callback#${result}`);
    } catch (error) {
      console.error('Google sign-in failed:', errorMessage(error));
      return res.redirect(`${FRONTEND_URL}/auth/login?error=google`);
    }
  },

  // Step 3: the frontend swaps its one-time code for a login token
  googleExchange: async (req: Request, res: Response) => {
    try {
      const userId = redeemLoginCode(req.body.code);
      const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
      if (!user) {
        return res.status(400).json({ message: 'Sign-in expired. Please try again.' });
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { last_login: new Date(), last_activity: new Date(), login_count: { increment: 1 } },
      });
      return res.status(200).json({ token: createSessionToken(user) });
    } catch (error) {
      console.error('Google code exchange failed:', errorMessage(error));
      return res.status(500).json({ message: 'Server error during sign-in' });
    }
  },
};
