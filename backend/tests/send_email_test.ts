import axios from 'axios';
import { sendEmail } from '../src/utils/sendEmail';

jest.mock('axios');
const post = axios.post as jest.Mock;
const message = { to: 'user@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' };
const originalEnv = process.env;

describe('sendEmail', () => {
  beforeEach(() => {
    process.env = { ...originalEnv, RESEND_API_KEY: 'test-key', EMAIL_FROM: 'App <app@example.com>' };
    post.mockReset();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it('posts the message to Resend', async () => {
    post.mockResolvedValue({ data: { id: 'abc' } });
    expect(await sendEmail(message)).toBe(true);
    const [url, body, config] = post.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(body).toEqual({ from: 'App <app@example.com>', ...message });
    expect(config.headers.Authorization).toBe('Bearer test-key');
  });

  it('returns false on failure without logging the API key', async () => {
    post.mockRejectedValue({
      message: 'failed',
      config: { headers: { Authorization: 'Bearer test-key' } },
      response: { status: 403, data: { message: 'domain is not verified' } },
    });
    expect(await sendEmail(message)).toBe(false);
    expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toContain('test-key');
  });

  it('prints the message when unconfigured in development, but fails elsewhere', async () => {
    delete process.env.RESEND_API_KEY;
    process.env.NODE_ENV = 'development';
    expect(await sendEmail(message)).toBe(true);
    process.env.NODE_ENV = 'production';
    expect(await sendEmail(message)).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });
});
