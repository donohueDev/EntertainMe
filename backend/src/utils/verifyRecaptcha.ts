import dotenv from 'dotenv';
import { http, parseResponse } from '../lib/http';
import { turnstileSchema } from '../validation/external';

dotenv.config();

// Cloudflare's public test secret: always passes, and pairs with the test site
// key the frontend uses in development.
const TURNSTILE_TEST_SECRET = '1x0000000000000000000000000000000AA';

// Only an explicit NODE_ENV=development (or test) skips the real captcha, so a
// deployment that forgets to set NODE_ENV never accepts test tokens.
const useTestSecret = ['development', 'test'].includes(process.env.NODE_ENV ?? '');

const TURNSTILE_SECRET_KEY = useTestSecret
  ? TURNSTILE_TEST_SECRET
  : process.env.TURNSTILE_SECRET_KEY;

if (!TURNSTILE_SECRET_KEY) {
  throw new Error('TURNSTILE_SECRET_KEY is not defined in environment variables');
}

export const verifyTurnstile = async (token: string): Promise<boolean> => {
  if (!token) return false;

  try {
    const { data } = await http.post(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      new URLSearchParams({ secret: TURNSTILE_SECRET_KEY!, response: token })
    );
    const result = parseResponse(turnstileSchema, data, 'Turnstile');

    if (!result.success) {
      console.warn('Turnstile verification failed:', result['error-codes']);
    }
    return result.success;
  } catch (error) {
    console.error('Error verifying Turnstile:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
};
