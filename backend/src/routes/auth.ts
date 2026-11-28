import express from 'express';
import { authController } from '../controllers/authController';
import { authenticateUser } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  emailOnlySchema,
  forgotPasswordSchema,
  verifyPasswordResetSchema,
  changePasswordSchema,
} from '../validation/schemas';

const router = express.Router();

// Public post routes
router.post('/register', validateBody(registerSchema), authController.register);
router.post('/login', validateBody(loginSchema), authController.login);
router.post('/verify-email', validateBody(verifyEmailSchema), authController.verifyEmail);
router.post('/resend-verification', validateBody(emailOnlySchema), authController.resendVerification);
router.post('/forgot-password', validateBody(forgotPasswordSchema), authController.forgotPassword);
router.post('/verify-password-reset', validateBody(verifyPasswordResetSchema), authController.verifyPasswordReset);

// Public get routes
router.get('/verification-status', authController.checkVerificationStatus);

// Google OAuth routes
router.get('/google-auth', authController.googleAuth);
router.get('/google/callback', authController.googleAuthCallback);

// Protected routes
router.get('/me', authenticateUser, authController.getCurrentUser);
router.post('/change-password', authenticateUser, validateBody(changePasswordSchema), authController.changePassword);

export default router;
