import { Router } from 'express';
import { getIceConfig } from '../controllers/webrtcController.ts';
import { requireSessionParticipantOrEngineer } from '../middleware/auth.ts';

const router = Router();

router.get('/ice-config', requireSessionParticipantOrEngineer, getIceConfig);

export default router;
