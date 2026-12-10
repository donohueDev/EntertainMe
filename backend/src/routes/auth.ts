import express from 'express';
import { authController } from '../controllers/authController';
import { authenticateUser } from '../middleware/auth';
import { authLimit, emailLimits, registerLimit } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  emailOnlySchema,
  forgotPasswordSchema,
  verifyPasswordResetSchema,
  changePasswordSchema,
  googleExchangeSchema,
} from '../validation/schemas';

const router = express.Router();

// Public post routes
router.post('/register', registerLimit, validateBody(registerSchema), authController.register);
router.post('/login', authLimit, validateBody(loginSchema), authController.login);
router.post('/verify-email', authLimit, validateBody(verifyEmailSchema), authController.verifyEmail);
router.post('/resend-verification', validateBody(emailOnlySchema), emailLimits, authController.resendVerification);
router.post('/forgot-password', validateBody(forgotPasswordSchema), emailLimits, authController.forgotPassword);
router.post('/verify-password-reset', authLimit, validateBody(verifyPasswordResetSchema), authController.verifyPasswordReset);

// Public get routes
router.get('/verification-status', authLimit, authController.checkVerificationStatus);

// Google OAuth routes
router.get('/google-auth', authLimit, authController.googleAuth);
router.get('/google/callback', authLimit, authController.googleAuthCallback);
router.post('/google/exchange', authLimit, validateBody(googleExchangeSchema), authController.googleExchange);

// Protected routes
router.get('/me', authenticateUser, authController.getCurrentUser);
router.post('/change-password', authLimit, authenticateUser, validateBody(changePasswordSchema), authController.changePassword);

export default router;
