import { Response } from 'express';
import { getWebRtcIceServers } from '../config/webrtc.ts';
import { AuthenticatedRequest } from '../middleware/auth.ts';

export function getIceConfig(_req: AuthenticatedRequest, res: Response): void {
  const config = getWebRtcIceServers();
  res.json(config);
}
