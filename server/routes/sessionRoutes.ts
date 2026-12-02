import { Router } from 'express';
import {
  createSession,
  deleteSession,
  endSession,
  getSessionByCodeForParticipant,
  getSessionDetail,
  getSessionStats,
  joinSessionAsCustomer,
  joinSessionAsEngineer,
  listSessions,
} from '../controllers/sessionController.ts';
import {
  requireEngineerAuth,
  requireSessionParticipantOrEngineer,
} from '../middleware/auth.ts';
import { joinSessionLimiter } from '../middleware/rateLimiter.ts';

const router = Router();

const asyncWrap =
  (fn: (...args: any[]) => Promise<void>) =>
  (req: any, res: any, next: any) =>
    Promise.resolve(fn(req, res, next)).catch(next);

// Public customer join endpoint (rate-limited, validated, returns scoped participant JWT)
router.post('/join', joinSessionLimiter, asyncWrap(joinSessionAsCustomer));

// Participant or engineer session lookup & termination
router.get(
  '/room/:code',
  requireSessionParticipantOrEngineer,
  asyncWrap(getSessionByCodeForParticipant)
);
router.post(
  '/:id/end',
  requireSessionParticipantOrEngineer,
  asyncWrap(endSession)
);

// Authenticated support engineer routes
router.get('/stats', requireEngineerAuth, asyncWrap(getSessionStats));
router.get('/', requireEngineerAuth, asyncWrap(listSessions));
router.post('/', requireEngineerAuth, asyncWrap(createSession));
router.get('/:id', requireEngineerAuth, asyncWrap(getSessionDetail));
router.delete('/:id', requireEngineerAuth, asyncWrap(deleteSession));
router.post('/:id/engineer-join', requireEngineerAuth, asyncWrap(joinSessionAsEngineer));

export default router;
