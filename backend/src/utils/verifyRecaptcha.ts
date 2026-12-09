import axios from 'axios';
import dotenv from 'dotenv';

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

interface TurnstileResponse {
  success: boolean;
  challenge_ts?: string;
  hostname?: string;
  "error-codes"?: string[];
}

export const verifyTurnstile = async (token: string): Promise<boolean> => {
  try {
    if (!token) {
      console.warn('No Turnstile token provided');
      return false;
    }

    const response = await axios.post<TurnstileResponse>(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      new URLSearchParams({
        secret: TURNSTILE_SECRET_KEY!,
        response: token,
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    if (!response.data.success) {
      console.warn('Turnstile verification failed:', response.data["error-codes"]);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error verifying Turnstile:', error);
    return false;
  }
};
