import { Types } from 'mongoose';
import { AuditAction, AuditLog } from '../models/AuditLog.ts';

interface RecordAuditInput {
  sessionId?: Types.ObjectId | string;
  actorUserId?: Types.ObjectId | string;
  actorName: string;
  actorRole: 'admin' | 'engineer' | 'customer' | 'system';
  action: AuditAction;
  details?: string;
  ipAddress?: string;
}

export async function recordAuditLog(input: RecordAuditInput): Promise<void> {
  try {
    await AuditLog.create({
      session: input.sessionId,
      actorUser: input.actorUserId,
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: input.action,
      details: input.details || '',
      ipAddress: input.ipAddress || '',
    });
  } catch (err) {
    console.error('[AuditLog] Failed to persist audit log:', err);
  }
}
