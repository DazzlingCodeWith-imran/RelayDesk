import mongoose, { Document, Schema, Types } from 'mongoose';

export type ParticipantRole = 'customer' | 'engineer';
export type ConnectionState = 'waiting' | 'connected' | 'disconnected';
export type ClientType = 'browser' | 'desktop-agent';

export interface ISessionParticipant extends Document {
  session: Types.ObjectId;
  user?: Types.ObjectId;
  displayName: string;
  role: ParticipantRole;
  clientType: ClientType;
  controlGranted: boolean;
  socketId: string;
  connectionState: ConnectionState;
  isScreenSharing: boolean;
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  joinedAt: Date;
  lastSeenAt: Date;
  leftAt?: Date;
  userAgent: string;
  createdAt: Date;
  updatedAt: Date;
}

const sessionParticipantSchema = new Schema<ISessionParticipant>(
  {
    session: {
      type: Schema.Types.ObjectId,
      ref: 'SupportSession',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    role: {
      type: String,
      enum: ['customer', 'engineer'],
      required: true,
    },
    clientType: {
      type: String,
      enum: ['browser', 'desktop-agent'],
      default: 'browser',
    },
    controlGranted: {
      type: Boolean,
      default: false,
    },
    socketId: {
      type: String,
      default: '',
    },
    connectionState: {
      type: String,
      enum: ['waiting', 'connected', 'disconnected'],
      default: 'waiting',
      index: true,
    },
    isScreenSharing: {
      type: Boolean,
      default: false,
    },
    isMicEnabled: {
      type: Boolean,
      default: false,
    },
    isCameraEnabled: {
      type: Boolean,
      default: false,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    leftAt: {
      type: Date,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 300,
    },
  },
  { timestamps: true }
);

export const SessionParticipant = mongoose.model<ISessionParticipant>(
  'SessionParticipant',
  sessionParticipantSchema
);
