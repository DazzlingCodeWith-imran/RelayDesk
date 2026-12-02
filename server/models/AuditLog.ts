import mongoose, { Document, Schema, Types } from 'mongoose';

export type AuditAction =
  | 'USER_BOOTSTRAPPED'
  | 'USER_CREATED'
  | 'USER_LOGIN'
  | 'PASSWORD_UPDATED'
  | 'SESSION_CREATED'
  | 'CUSTOMER_JOINED'
  | 'ENGINEER_JOINED'
  | 'SCREEN_SHARE_STARTED'
  | 'SCREEN_SHARE_STOPPED'
  | 'PARTICIPANT_DISCONNECTED'
  | 'PARTICIPANT_RECONNECTED'
  | 'SESSION_ENDED'
  | 'SESSION_EXPIRED'
  | 'SESSION_DELETED'
  | 'CONTROL_CONSENT_UPDATED';

export interface IAuditLog extends Document {
  session?: Types.ObjectId;
  actorUser?: Types.ObjectId;
  actorName: string;
  actorRole: 'admin' | 'engineer' | 'customer' | 'system';
  action: AuditAction;
  details: string;
  ipAddress: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    session: {
      type: Schema.Types.ObjectId,
      ref: 'SupportSession',
      index: true,
    },
    actorUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
    },
    actorRole: {
      type: String,
      enum: ['admin', 'engineer', 'customer', 'system'],
      required: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    details: {
      type: String,
      default: '',
      maxlength: 500,
    },
    ipAddress: {
      type: String,
      default: '',
      maxlength: 100,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
