import { NextFunction, Request, Response } from 'express';
import { User } from '../models/User.ts';
import { EngineerTokenPayload, ParticipantTokenPayload, verifyToken } from '../utilities/crypto.ts';

export interface AuthenticatedRequest extends Request {
  engineer?: {
    id: string;
    email: string;
    role: 'admin' | 'engineer';
    name: string;
    title: string;
  };
  participant?: ParticipantTokenPayload;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim() || null;
}

export async function requireEngineerAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const decoded = verifyToken(token);
    if (decoded.type !== 'engineer') {
      res.status(403).json({ error: 'Support engineer credentials required' });
      return;
    }

    const user = await User.findById((decoded as EngineerTokenPayload).userId);
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Account is inactive or no longer exists' });
      return;
    }

    req.engineer = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
      title: user.title,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

export function requireAdminRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.engineer || req.engineer.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required for this action' });
    return;
  }
  next();
}

export async function requireSessionParticipantOrEngineer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Session authorization token required' });
    return;
  }

  try {
    const decoded = verifyToken(token);
    if (decoded.type === 'engineer') {
      const user = await User.findById(decoded.userId);
      if (!user || !user.isActive) {
        res.status(401).json({ error: 'Engineer account inactive' });
        return;
      }
      req.engineer = {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        name: user.name,
        title: user.title,
      };
      next();
      return;
    }

    if (decoded.type === 'participant') {
      req.participant = decoded;
      next();
      return;
    }

    res.status(403).json({ error: 'Unauthorized token type' });
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
}
