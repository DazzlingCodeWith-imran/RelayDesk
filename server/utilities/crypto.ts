import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';

export interface EngineerTokenPayload {
  type: 'engineer';
  userId: string;
  email: string;
  role: 'admin' | 'engineer';
  name: string;
}

export interface ParticipantTokenPayload {
  type: 'participant';
  sessionId: string;
  sessionCode: string;
  participantId: string;
  displayName: string;
  role: 'customer';
}

export type AppTokenPayload = EngineerTokenPayload | ParticipantTokenPayload;

export function generateSecureId(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function signEngineerToken(payload: Omit<EngineerTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'engineer' }, env.jwtSecret, {
    expiresIn: '12h',
  });
}

export function signParticipantToken(payload: Omit<ParticipantTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'participant' }, env.jwtSecret, {
    expiresIn: '6h',
  });
}

export function verifyToken(token: string): AppTokenPayload {
  return jwt.verify(token, env.jwtSecret) as AppTokenPayload;
}
