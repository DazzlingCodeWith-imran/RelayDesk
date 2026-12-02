import { Router } from 'express';
import {
  bootstrapFirstEngineer,
  createEngineer,
  getAuthStatus,
  getMe,
  listEngineers,
  login,
  passcodeClaim,
  updatePassword,
  updateProfile,
} from '../controllers/authController.ts';
import { requireAdminRole, requireEngineerAuth } from '../middleware/auth.ts';
import { authLimiter } from '../middleware/rateLimiter.ts';

const router = Router();

const asyncWrap =
  (fn: (...args: any[]) => Promise<void>) =>
  (req: any, res: any, next: any) =>
    Promise.resolve(fn(req, res, next)).catch(next);

router.get('/status', asyncWrap(getAuthStatus));
router.post('/bootstrap', authLimiter, asyncWrap(bootstrapFirstEngineer));
router.post('/passcode-claim', authLimiter, asyncWrap(passcodeClaim));
router.post('/login', authLimiter, asyncWrap(login));

router.get('/me', requireEngineerAuth, asyncWrap(getMe));
router.patch('/profile', requireEngineerAuth, asyncWrap(updateProfile));
router.patch('/password', requireEngineerAuth, asyncWrap(updatePassword));

router.get('/engineers', requireEngineerAuth, requireAdminRole, asyncWrap(listEngineers));
router.post('/engineers', requireEngineerAuth, requireAdminRole, asyncWrap(createEngineer));

export default router;
