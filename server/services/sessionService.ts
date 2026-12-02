import { SupportSession, ISupportSession } from '../models/SupportSession.ts';
import { SessionParticipant } from '../models/SessionParticipant.ts';
import { generateSecureId, generateSixDigitCode } from '../utilities/crypto.ts';
import { recordAuditLog } from './auditService.ts';

export async function expireStaleSessions(): Promise<number> {
  const now = new Date();
  const staleSessions = await SupportSession.find({
    status: { $in: ['waiting', 'active'] },
    expiresAt: { $lte: now },
  });

  if (staleSessions.length === 0) return 0;

  for (const session of staleSessions) {
    session.status = 'expired';
    session.endedAt = now;
    if (session.startedAt) {
      session.durationSeconds = Math.max(
        0,
        Math.round((now.getTime() - session.startedAt.getTime()) / 1000)
      );
    }
    await session.save();
    await SessionParticipant.updateMany(
      { session: session._id, connectionState: { $ne: 'disconnected' } },
      { $set: { connectionState: 'disconnected', isScreenSharing: false, leftAt: now } }
    );
    await recordAuditLog({
      sessionId: session._id,
      actorName: 'System Expiration',
      actorRole: 'system',
      action: 'SESSION_EXPIRED',
      details: `Session ${session.sessionCode} expired automatically at TTL deadline.`,
    });
  }

  return staleSessions.length;
}

export async function allocateUniqueSessionCode(): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = generateSixDigitCode();
    const existing = await SupportSession.exists({ sessionCode: candidate });
    if (!existing) {
      return candidate;
    }
  }
  throw new Error('Unable to allocate a unique 6-digit session code. Please retry.');
}

export async function createSupportSessionRecord(params: {
  title: string;
  customerExpectedName: string;
  issueCategory: string;
  createdByUserId: string;
  ttlMinutes: number;
}): Promise<ISupportSession> {
  const sessionCode = await allocateUniqueSessionCode();
  const sessionUid = generateSecureId(16);
  const expiresAt = new Date(Date.now() + params.ttlMinutes * 60 * 1000);

  const session = await SupportSession.create({
    sessionCode,
    sessionUid,
    title: params.title,
    customerExpectedName: params.customerExpectedName,
    issueCategory: params.issueCategory,
    createdBy: params.createdByUserId,
    assignedEngineer: params.createdByUserId,
    status: 'waiting',
    expiresAt,
  });

  return session;
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
