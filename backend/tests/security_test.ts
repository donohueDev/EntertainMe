import request from 'supertest';
import bcrypt from 'bcrypt';
import prisma from '../src/lib/prisma';
import { http } from '../src/lib/http';
import app from './test_server';
import profileRouter from '../src/routes/profile';
import { createLoginCode, createSessionToken, hashToken, redeemLoginCode } from '../src/services/session';
import { profileUpdateSchema } from '../src/validation/schemas';

jest.mock('../src/utils/sendEmail', () => ({ sendEmail: jest.fn().mockResolvedValue(true) }));
jest.mock('../src/utils/verifyRecaptcha', () => ({ verifyTurnstile: jest.fn().mockResolvedValue(true) }));
jest.mock('../src/services/aggregates', () => ({}));

app.use('/api/profile', profileRouter);

const EMAIL = 'sectest@example.com';
const PASSWORD = 'OldPassword1!';
const clean = () => prisma.user.deleteMany({ where: { email: EMAIL } });
const createUser = async (data = {}) =>
  prisma.user.create({
    data: { email: EMAIL, username: 'sectest', password: await bcrypt.hash(PASSWORD, 4), email_verified: true, ...data },
  });
const me = (token: string) => request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

beforeEach(clean);
afterAll(async () => {
  await clean();
  await prisma.$disconnect();
});

describe('sessions', () => {
  it('a password change ends other sessions but not the current one', async () => {
    const token = createSessionToken(await createUser());
    expect((await me(token)).status).toBe(200);

    const res = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD, newPassword: 'NewPassword1!' });
    expect(res.status).toBe(200);
    expect((await me(token)).status).toBe(401);
    expect((await me(res.body.token)).status).toBe(200);
  });

  it('a password reset ends every session, and its link works once', async () => {
    const user = await createUser({ reset_token: hashToken('abc'), reset_token_expires: new Date(Date.now() + 60000) });
    const token = createSessionToken(user);
    const reset = () =>
      request(app)
        .post('/api/auth/verify-password-reset')
        .send({ token: 'abc', newPassword: 'NewPassword1!', recaptchaToken: 'x' });
    expect((await reset()).status).toBe(200);
    expect((await reset()).status).toBe(400);
    expect((await me(token)).status).toBe(401);
  });

  it('a leaked token hash cannot be used as a token', async () => {
    const hash = hashToken('abc');
    await createUser({ reset_token: hash, reset_token_expires: new Date(Date.now() + 60000) });
    const res = await request(app)
      .post('/api/auth/verify-password-reset')
      .send({ token: hash, newPassword: 'NewPassword1!', recaptchaToken: 'x' });
    expect(res.status).toBe(400);
  });
});

describe('Google sign-in', () => {
  const NONCE = 'a'.repeat(32);
  const start = async () => {
    const res = await request(app).get(`/api/auth/google-auth?nonce=${NONCE}`);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toContain('HttpOnly');
    return { cookie: cookie.split(';')[0], state: new URL(res.headers.location).searchParams.get('state')! };
  };
  const mockGoogle = (verified = true) => {
    jest.spyOn(http, 'post').mockResolvedValue({ data: { access_token: 'x' } });
    jest.spyOn(http, 'get').mockResolvedValue({ data: { email: EMAIL, verified_email: verified } });
  };
  const callback = (state: string, cookie = '') =>
    request(app).get(`/api/auth/google/callback?code=x&state=${state}`).set('Cookie', cookie);

  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('rejects a callback from a browser that did not start it', async () => {
    mockGoogle();
    const { state } = await start();
    const other = await start();
    for (const cookie of ['', other.cookie]) {
      expect((await callback(state, cookie)).headers.location).toContain('/auth/login?error=google');
    }
    expect(await prisma.user.count({ where: { email: EMAIL } })).toBe(0);
  });

  it('rejects unverified Google emails', async () => {
    mockGoogle(false);
    const { state, cookie } = await start();
    expect((await callback(state, cookie)).headers.location).toContain('error=google');
  });

  it('signs in with a one-time code and locks out a squatter who registered the email first', async () => {
    const squatter = createSessionToken(await createUser({ email_verified: false }));
    mockGoogle();
    const { state, cookie } = await start();
    const { location } = (await callback(state, cookie)).headers;
    const params = new URLSearchParams(location.split('#')[1]);
    expect(location).not.toContain('token');
    expect(params.get('nonce')).toBe(NONCE);

    const exchange = () => request(app).post('/api/auth/google/exchange').send({ code: params.get('code') });
    const res = await exchange();
    expect((await me(res.body.token)).status).toBe(200);
    expect((await exchange()).status).toBe(400);
    expect((await me(squatter)).status).toBe(401);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: EMAIL, password: PASSWORD, recaptchaToken: 'x' });
    expect(login.status).toBe(401);
  });

  it('expires codes', () => {
    const code = createLoginCode(1);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    expect(redeemLoginCode(code)).toBeNull();
  });
});

describe('profile updates', () => {
  it('rejects unsafe links and drops unknown fields', () => {
    expect(profileUpdateSchema.safeParse({ website: 'javascript:alert(1)' }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ avatar_url: 'data:text/html,x' }).success).toBe(false);
    expect(profileUpdateSchema.parse({ website: '', email_verified: true, preferences: {} })).toEqual({ website: null });
  });

  it('saves without extending the session', async () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    const token = createSessionToken(await createUser(), exp);
    const res = await request(app).patch('/api/profile').set('Authorization', `Bearer ${token}`).send({ bio: 'hi' });
    expect(res.status).toBe(200);
    expect(res.body.token_version).toBeUndefined();
    expect(JSON.parse(Buffer.from(res.body.token.split('.')[1], 'base64url').toString()).exp).toBe(exp);
  });
});

it('external API errors never contain the request secrets', async () => {
  const error = await http.get('http://127.0.0.1:1/x', { params: { key: 'SECRET' } }).catch((e) => e);
  expect(JSON.stringify(error) + error.message + error.stack).not.toContain('SECRET');
});
