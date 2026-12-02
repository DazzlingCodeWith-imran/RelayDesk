import mongoose, { Document, Schema, Types } from 'mongoose';

export type SessionStatus = 'waiting' | 'active' | 'ended' | 'expired';

export interface ISupportSession extends Document {
  sessionCode: string;
  sessionUid: string;
  title: string;
  issueCategory: string;
  customerExpectedName: string;
  customerName: string;
  status: SessionStatus;
  createdBy: Types.ObjectId;
  assignedEngineer?: Types.ObjectId;
  startedAt?: Date;
  endedAt?: Date;
  expiresAt: Date;
  durationSeconds: number;
  consentAcceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const supportSessionSchema = new Schema<ISupportSession>(
  {
    sessionCode: {
      type: String,
      required: true,
      unique: true,
      match: /^\d{6}$/,
      index: true,
    },
    sessionUid: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    issueCategory: {
      type: String,
      default: 'Troubleshooting',
      trim: true,
    },
    customerExpectedName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    customerName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    status: {
      type: String,
      enum: ['waiting', 'active', 'ended', 'expired'],
      default: 'waiting',
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedEngineer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    startedAt: {
      type: Date,
    },
    endedAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    consentAcceptedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

export const SupportSession = mongoose.model<ISupportSession>('SupportSession', supportSessionSchema);
