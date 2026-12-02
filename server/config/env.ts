import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

function parseOrigins(): string[] {
  const origins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://relaydesk-e4ne.onrender.com',
  ]);

  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    origins.add(process.env.APP_URL.trim().replace(/\/$/, ''));
  }

  if (process.env.CORS_ORIGIN) {
    for (const raw of process.env.CORS_ORIGIN.split(',')) {
      const trimmed = raw.trim().replace(/\/$/, '');
      if (trimmed) origins.add(trimmed);
    }
  }

  return Array.from(origins);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI?.trim() || '',
  jwtSecret: process.env.JWT_SECRET?.trim() || fallbackJwtSecret,
  adminPasscode: process.env.ADMIN_SUPPORT_PASSCODE?.trim() || '',
  allowedOrigins: parseOrigins(),
  sessionTtlMinutes: Math.max(
    5,
    Math.min(240, Number(process.env.SESSION_TTL_MINUTES) || 30)
  ),
  stunUrls: (
    process.env.STUN_URLS ||
    'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302'
  )
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean),
  turnUrl: process.env.TURN_URL?.trim() || '',
  turnUsername: process.env.TURN_USERNAME?.trim() || '',
  turnCredential: process.env.TURN_CREDENTIAL?.trim() || '',
};