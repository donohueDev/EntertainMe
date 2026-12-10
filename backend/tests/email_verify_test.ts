import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import app from './test_server';
import { sendEmail } from '../src/utils/sendEmail';
// Jest types are available globally in test environment

// Mock sendEmail utility
jest.mock('../src/utils/sendEmail', () => ({
  sendEmail: jest.fn().mockResolvedValue(true)
}));

// Mock verifyTurnstile utility to always return true in tests
jest.mock('../src/utils/verifyRecaptcha', () => ({
  verifyTurnstile: jest.fn().mockResolvedValue(true)
}));

const prisma = new PrismaClient();

// Only the emailed copy of a token is usable; the database stores a hash.
const emailedToken = () => (sendEmail as jest.Mock).mock.calls.at(-1)[0].text.match(/token=([a-f0-9]+)/)[1];

describe('Email Verification Tests', () => {
  let testUser = {
    email: 'test@example.com',
    username: 'testuser',
    password: 'TestPassword123!',
    recaptchaToken: 'valid-token' // Mock token
  };

  // Clean up test data before and after tests
  beforeAll(async () => {
    await prisma.user.deleteMany({
      where: {
        OR: [
          { email: testUser.email },
          { username: testUser.username },
          { email: 'newtest@example.com' }
        ]
      }
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: {
        OR: [
          { email: testUser.email },
          { username: testUser.username },
          { email: 'newtest@example.com' }
        ]
      }
    });
    await prisma.$disconnect();
  });

  describe('Registration with Email Verification', () => {
    it('should create unverified user and send verification email', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send(testUser);

      expect(response.status).toBe(201);
      expect(response.body.message).toContain('check your email');
      expect(sendEmail).toHaveBeenCalled();

      // Verify user exists and is unverified
      const user = await prisma.user.findUnique({
        where: { email: testUser.email }
      });
      expect(user).toBeTruthy();
      expect(user?.email_verified).toBe(false);
      expect(user?.verification_token).toBeTruthy();
    });

    it('should not allow login before email verification', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          username: testUser.username,
          password: testUser.password,
          recaptchaToken: 'valid-token'
        });

      expect(response.status).toBe(403);
      expect(response.body.requiresVerification).toBe(true);
    });
  });

  describe('Email Verification Process', () => {
    let verificationToken: string;

    beforeAll(async () => {
      verificationToken = emailedToken();
    });

    it('should verify email with valid token', async () => {
      const response = await request(app)
        .post('/api/auth/verify-email')
        .send({ token: verificationToken });

      expect(response.status).toBe(200);
      expect(response.body.message).toContain('verified successfully');

      // Verify user is now verified
      const user = await prisma.user.findUnique({
        where: { email: testUser.email }
      });
      expect(user?.email_verified).toBe(true);
      expect(user?.verification_token).toBeNull();
    });

    it('should reject invalid verification token', async () => {
      const response = await request(app)
        .post('/api/auth/verify-email')
        .send({ token: 'invalid-token' });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid or expired verification token');
    });

    it('should allow login after email verification', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          username: testUser.username,
          password: testUser.password,
          recaptchaToken: 'valid-token'
        });

      expect(response.status).toBe(200);
      expect(response.body.token).toBeTruthy();
      expect(response.body.user.username).toBe(testUser.username);
    });
  });

  describe('Resend Verification', () => {
    let newTestUser = {
      email: 'newtest@example.com',
      username: 'newtestuser',
      password: 'TestPassword123!',
      recaptchaToken: 'valid-token'
    };

    beforeAll(async () => {
      // Create a new unverified user
      await request(app)
        .post('/api/auth/register')
        .send(newTestUser);
      
      // Clear the mock calls from registration
      (sendEmail as jest.Mock).mockClear();
    });

    it('should resend verification email', async () => {
      const response = await request(app)
        .post('/api/auth/resend-verification')
        .send({ email: newTestUser.email });

      expect(response.status).toBe(200);
      expect(response.body.message).toContain('sent if account exists');
      await new Promise((resolve) => setTimeout(resolve, 1000)); // sent after the response
      expect(sendEmail).toHaveBeenCalled();

      // Verify new token was generated
      const user = await prisma.user.findUnique({
        where: { email: newTestUser.email }
      });
      expect(user?.verification_token).toBeTruthy();
    });

    it('should not reveal whether an account exists', async () => {
      const ask = async (path: string, email: string) => {
        const { status, body } = await request(app).post(path).send({ email, recaptchaToken: 'valid-token' });
        return { status, body };
      };
      for (const path of ['/api/auth/resend-verification', '/api/auth/forgot-password']) {
        expect(await ask(path, newTestUser.email)).toEqual(await ask(path, 'nobody-here@example.com'));
      }
    });

    it('should still create the account when the email fails', async () => {
      await prisma.user.deleteMany({ where: { email: newTestUser.email } });
      (sendEmail as jest.Mock).mockResolvedValueOnce(false);
      const response = await request(app)
        .post('/api/auth/register')
        .send(newTestUser);

      expect(response.status).toBe(201);
      expect(response.body.emailSent).toBe(false);
    });

    it('should not resend verification for verified email', async () => {
      // First verify the email
      const user = await prisma.user.findUnique({
        where: { email: newTestUser.email }
      });
      await prisma.user.update({
        where: { id: user!.id },
        data: { email_verified: true }
      });

      await new Promise((resolve) => setTimeout(resolve, 500)); // let earlier emails finish
      (sendEmail as jest.Mock).mockClear();
      const response = await request(app)
        .post('/api/auth/resend-verification')
        .send({ email: newTestUser.email });

      expect(response.status).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(sendEmail).not.toHaveBeenCalled();
    });
  });
});