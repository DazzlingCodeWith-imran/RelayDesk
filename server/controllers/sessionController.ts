import mongoose from 'mongoose';
import { Request, Response } from 'express';
import { env } from '../config/env.ts';
import { AuthenticatedRequest } from '../middleware/auth.ts';
import { AuditLog } from '../models/AuditLog.ts';
import { SessionParticipant } from '../models/SessionParticipant.ts';
import { SupportSession } from '../models/SupportSession.ts';
import { recordAuditLog } from '../services/auditService.ts';
import {
  createSupportSessionRecord,
  escapeRegex,
  expireStaleSessions,
} from '../services/sessionService.ts';
import { emitDashboardUpdate, emitSessionEnded } from '../socket/socketHandler.ts';
import { signParticipantToken } from '../utilities/crypto.ts';
import { createSessionSchema, joinSessionCustomerSchema } from '../utilities/validation.ts';

function serializeSession(session: any) {
  return {
    id: session._id.toString(),
    sessionCode: session.sessionCode,
    sessionUid: session.sessionUid,
    title: session.title,
    issueCategory: session.issueCategory,
    customerExpectedName: session.customerExpectedName,
    customerName: session.customerName,
    status: session.status,
    createdBy: session.createdBy,
    assignedEngineer: session.assignedEngineer,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    expiresAt: session.expiresAt,
    durationSeconds: session.durationSeconds,
    consentAcceptedAt: session.consentAcceptedAt,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  };
}

export async function createSession(req: AuthenticatedRequest, res: Response): Promise<void> {
  await expireStaleSessions();
  const parsed = createSessionSchema.parse(req.body);
  const ttlMinutes = parsed.ttlMinutes ?? env.sessionTtlMinutes;

  const session = await createSupportSessionRecord({
    title: parsed.title,
    customerExpectedName: parsed.customerExpectedName,
    issueCategory: parsed.issueCategory,
    createdByUserId: req.engineer!.id,
    ttlMinutes,
  });

  await recordAuditLog({
    sessionId: session._id,
    actorUserId: req.engineer!.id,
    actorName: req.engineer!.name,
    actorRole: req.engineer!.role,
    action: 'SESSION_CREATED',
    details: `Created session ${session.sessionCode} ("${session.title}", TTL ${ttlMinutes}m).`,
    ipAddress: req.ip,
  });

  emitDashboardUpdate({ type: 'session:created', sessionCode: session.sessionCode });

  const populated = await SupportSession.findById(session._id)
    .populate('createdBy', 'name email title')
    .populate('assignedEngineer', 'name email title');

  res.status(201).json({ session: serializeSession(populated) });
}

export async function getSessionStats(_req: AuthenticatedRequest, res: Response): Promise<void> {
  await expireStaleSessions();

  const [waitingCount, activeCount, endedCount, expiredCount, durationAgg, waitingSessions] =
    await Promise.all([
      SupportSession.countDocuments({ status: 'waiting' }),
      SupportSession.countDocuments({ status: 'active' }),
      SupportSession.countDocuments({ status: 'ended' }),
      SupportSession.countDocuments({ status: 'expired' }),
      SupportSession.aggregate([
        { $match: { status: 'ended', durationSeconds: { $gt: 0 } } },
        { $group: { _id: null, avgDuration: { $avg: '$durationSeconds' } } },
      ]),
      SupportSession.find({ status: 'waiting', customerName: { $ne: '' } })
        .sort({ updatedAt: -1 })
        .limit(10)
        .populate('createdBy', 'name email'),
    ]);

  const waitingCustomersCount = await SessionParticipant.countDocuments({
    role: 'customer',
    connectionState: 'waiting',
  });

  res.json({
    stats: {
      waitingSessions: waitingCount,
      activeSessions: activeCount,
      completedSessions: endedCount,
      expiredSessions: expiredCount,
      waitingCustomers: waitingCustomersCount,
      averageDurationSeconds: Math.round(durationAgg[0]?.avgDuration || 0),
    },
    waitingQueue: waitingSessions.map(serializeSession),
  });
}

export async function listSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
  await expireStaleSessions();

  const statusParam = typeof req.query.status === 'string' ? req.query.status : 'all';
  const searchParam = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

  const query: Record<string, unknown> = {};
  if (['waiting', 'active', 'ended', 'expired'].includes(statusParam)) {
    query.status = statusParam;
  }

  if (searchParam) {
    const safeRegex = new RegExp(escapeRegex(searchParam), 'i');
    query.$or = [
      { sessionCode: safeRegex },
      { title: safeRegex },
      { customerName: safeRegex },
      { customerExpectedName: safeRegex },
      { issueCategory: safeRegex },
    ];
  }

  const [sessions, total] = await Promise.all([
    SupportSession.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('createdBy', 'name email title')
      .populate('assignedEngineer', 'name email title'),
    SupportSession.countDocuments(query),
  ]);

  const sessionIds = sessions.map((s) => s._id);
  const participants = await SessionParticipant.find({
    session: { $in: sessionIds },
  });

  const participantMap = new Map<string, any[]>();
  for (const p of participants) {
    const key = p.session.toString();
    const arr = participantMap.get(key) || [];
    arr.push({
      id: p._id.toString(),
      displayName: p.displayName,
      role: p.role,
      connectionState: p.connectionState,
      isScreenSharing: p.isScreenSharing,
      joinedAt: p.joinedAt,
      leftAt: p.leftAt,
    });
    participantMap.set(key, arr);
  }

  res.json({
    sessions: sessions.map((s) => ({
      ...serializeSession(s),
      participants: participantMap.get(s._id.toString()) || [],
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function getSessionDetail(req: AuthenticatedRequest, res: Response): Promise<void> {
  await expireStaleSessions();
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: 'Invalid session identifier' });
    return;
  }

  const session = await SupportSession.findById(id)
    .populate('createdBy', 'name email title')
    .populate('assignedEngineer', 'name email title');

  if (!session) {
    res.status(404).json({ error: 'Support session not found' });
    return;
  }

  const [participants, auditLogs] = await Promise.all([
    SessionParticipant.find({ session: session._id }).sort({ joinedAt: 1 }),
    AuditLog.find({ session: session._id }).sort({ createdAt: -1 }).limit(100),
  ]);

  res.json({
    session: serializeSession(session),
    participants: participants.map((p) => ({
      id: p._id.toString(),
      displayName: p.displayName,
      role: p.role,
      connectionState: p.connectionState,
      isScreenSharing: p.isScreenSharing,
      isMicEnabled: p.isMicEnabled,
      isCameraEnabled: p.isCameraEnabled,
      joinedAt: p.joinedAt,
      lastSeenAt: p.lastSeenAt,
      leftAt: p.leftAt,
    })),
    auditLogs: auditLogs.map((log) => ({
      id: log._id.toString(),
      actorName: log.actorName,
      actorRole: log.actorRole,
      action: log.action,
      details: log.details,
      createdAt: log.createdAt,
    })),
  });
}

export async function joinSessionAsCustomer(req: Request, res: Response): Promise<void> {
  await expireStaleSessions();
  const parsed = joinSessionCustomerSchema.parse(req.body);

  const session = await SupportSession.findOne({ sessionCode: parsed.sessionCode }).populate(
    'assignedEngineer',
    'name title'
  );

  if (!session) {
    res.status(404).json({
      error: 'Session code not found. Please verify the 6-digit code provided by your support engineer.',
    });
    return;
  }

  if (session.status === 'expired' || session.expiresAt.getTime() <= Date.now()) {
    res.status(410).json({
      error: 'This support session code has expired. Please ask your support engineer to generate a new code.',
    });
    return;
  }

  if (session.status === 'ended') {
    res.status(410).json({
      error: 'This support session has already ended.',
    });
    return;
  }

  // Prevent a third unauthorized customer from hijacking an already connected customer slot
  const existingConnectedCustomer = await SessionParticipant.findOne({
    session: session._id,
    role: 'customer',
    connectionState: { $in: ['waiting', 'connected'] },
  });

  if (
    existingConnectedCustomer &&
    existingConnectedCustomer.displayName.toLowerCase() !== parsed.customerName.toLowerCase()
  ) {
    res.status(409).json({
      error: 'A customer is already connected to this support session.',
    });
    return;
  }

  const now = new Date();
  let participant = existingConnectedCustomer;
  if (!participant) {
    participant = await SessionParticipant.create({
      session: session._id,
      displayName: parsed.customerName,
      role: 'customer',
      clientType: parsed.clientType,
      controlGranted: false,
      connectionState: 'waiting',
      joinedAt: now,
      lastSeenAt: now,
      userAgent: (req.headers['user-agent'] || '').slice(0, 280),
    });
  } else {
    participant.clientType = parsed.clientType;
    participant.controlGranted = false;
    participant.lastSeenAt = now;
    await participant.save();
  }

  session.customerName = parsed.customerName;
  if (!session.consentAcceptedAt) {
    session.consentAcceptedAt = now;
  }
  await session.save();

  const participantToken = signParticipantToken({
    sessionId: session._id.toString(),
    sessionCode: session.sessionCode,
    participantId: participant._id.toString(),
    displayName: parsed.customerName,
    role: 'customer',
  });

  await recordAuditLog({
    sessionId: session._id,
    actorName: parsed.customerName,
    actorRole: 'customer',
    action: 'CUSTOMER_JOINED',
    details: `Customer "${parsed.customerName}" authenticated with 6-digit code ${session.sessionCode} and consented to screen sharing.`,
    ipAddress: req.ip,
  });

  emitDashboardUpdate({
    type: 'customer:waiting',
    sessionId: session._id.toString(),
    sessionCode: session.sessionCode,
    customerName: parsed.customerName,
  });

  res.json({
    token: participantToken,
    participant: {
      id: participant._id.toString(),
      displayName: participant.displayName,
      role: 'customer',
    },
    session: serializeSession(session),
  });
}

export async function joinSessionAsEngineer(req: AuthenticatedRequest, res: Response): Promise<void> {
  await expireStaleSessions();
  const { id } = req.params;

  const query = mongoose.Types.ObjectId.isValid(id)
    ? { _id: id }
    : /^\d{6}$/.test(id)
      ? { sessionCode: id }
      : null;

  if (!query) {
    res.status(400).json({ error: 'Invalid session ID or 6-digit code' });
    return;
  }

  const session = await SupportSession.findOne(query)
    .populate('createdBy', 'name email title')
    .populate('assignedEngineer', 'name email title');

  if (!session) {
    res.status(404).json({ error: 'Support session not found' });
    return;
  }

  if (session.status === 'expired' || session.status === 'ended') {
    res.status(410).json({ error: `Cannot join a session that has already ${session.status}.` });
    return;
  }

  const now = new Date();
  let participant = await SessionParticipant.findOne({
    session: session._id,
    user: req.engineer!.id,
    role: 'engineer',
  });

  if (!participant) {
    participant = await SessionParticipant.create({
      session: session._id,
      user: req.engineer!.id,
      displayName: req.engineer!.name,
      role: 'engineer',
      connectionState: 'connected',
      joinedAt: now,
      lastSeenAt: now,
      userAgent: (req.headers['user-agent'] || '').slice(0, 280),
    });
  } else {
    participant.connectionState = 'connected';
    participant.lastSeenAt = now;
    participant.leftAt = undefined;
    await participant.save();
  }

  session.assignedEngineer = new mongoose.Types.ObjectId(req.engineer!.id);
  const customerPresent = await SessionParticipant.exists({
    session: session._id,
    role: 'customer',
    connectionState: { $in: ['waiting', 'connected'] },
  });

  if (customerPresent && session.status === 'waiting') {
    session.status = 'active';
    if (!session.startedAt) {
      session.startedAt = now;
    }
  }
  await session.save();

  await recordAuditLog({
    sessionId: session._id,
    actorUserId: req.engineer!.id,
    actorName: req.engineer!.name,
    actorRole: req.engineer!.role,
    action: 'ENGINEER_JOINED',
    details: `Support engineer ${req.engineer!.name} joined session ${session.sessionCode}.`,
    ipAddress: req.ip,
  });

  emitDashboardUpdate({ type: 'engineer:joined', sessionCode: session.sessionCode });

  res.json({
    participant: {
      id: participant._id.toString(),
      displayName: participant.displayName,
      role: 'engineer',
    },
    session: serializeSession(session),
  });
}

export async function getSessionByCodeForParticipant(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  await expireStaleSessions();
  const { code } = req.params;
  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Invalid 6-digit session code' });
    return;
  }

  const session = await SupportSession.findOne({ sessionCode: code })
    .populate('createdBy', 'name title')
    .populate('assignedEngineer', 'name title');

  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  if (req.participant && req.participant.sessionCode !== code) {
    res.status(403).json({ error: 'Access denied for this session code' });
    return;
  }

  const participants = await SessionParticipant.find({ session: session._id }).sort({ joinedAt: 1 });

  res.json({
    session: serializeSession(session),
    participants: participants.map((p) => ({
      id: p._id.toString(),
      displayName: p.displayName,
      role: p.role,
      clientType: p.clientType || 'browser',
      controlGranted: Boolean(p.controlGranted),
      connectionState: p.connectionState,
      isScreenSharing: p.isScreenSharing,
      isMicEnabled: p.isMicEnabled,
      isCameraEnabled: p.isCameraEnabled,
    })),
  });
}

export async function endSession(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { _id: id }
    : /^\d{6}$/.test(id)
      ? { sessionCode: id }
      : null;

  if (!query) {
    res.status(400).json({ error: 'Invalid session identifier' });
    return;
  }

  const session = await SupportSession.findOne(query);
  if (!session) {
    res.status(404).json({ error: 'Support session not found' });
    return;
  }

  if (req.participant && req.participant.sessionId !== session._id.toString()) {
    res.status(403).json({ error: 'Not authorized to end this session' });
    return;
  }

  if (session.status !== 'ended' && session.status !== 'expired') {
    const now = new Date();
    session.status = 'ended';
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

    const actorName = req.engineer?.name || req.participant?.displayName || 'Participant';
    const actorRole = req.engineer?.role || 'customer';

    await recordAuditLog({
      sessionId: session._id,
      actorUserId: req.engineer?.id,
      actorName,
      actorRole,
      action: 'SESSION_ENDED',
      details: `Session ${session.sessionCode} ended by ${actorName}. Duration: ${session.durationSeconds}s.`,
      ipAddress: req.ip,
    });

    emitSessionEnded(session._id.toString(), session.sessionCode, actorName);
    emitDashboardUpdate({ type: 'session:ended', sessionCode: session.sessionCode });
  }

  res.json({ session: serializeSession(session) });
}

export async function deleteSession(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: 'Invalid session identifier' });
    return;
  }

  const session = await SupportSession.findById(id);
  if (!session) {
    res.status(404).json({ error: 'Support session not found' });
    return;
  }

  if (session.status === 'waiting' || session.status === 'active') {
    res.status(400).json({
      error: 'Active or waiting sessions must be ended before they can be deleted.',
    });
    return;
  }

  await Promise.all([
    SessionParticipant.deleteMany({ session: session._id }),
    AuditLog.deleteMany({ session: session._id }),
    SupportSession.deleteOne({ _id: session._id }),
  ]);

  await recordAuditLog({
    actorUserId: req.engineer!.id,
    actorName: req.engineer!.name,
    actorRole: req.engineer!.role,
    action: 'SESSION_DELETED',
    details: `Deleted archived session ${session.sessionCode} ("${session.title}").`,
    ipAddress: req.ip,
  });

  emitDashboardUpdate({ type: 'session:deleted', sessionCode: session.sessionCode });

  res.json({
    deleted: true,
    sessionId: id,
    sessionCode: session.sessionCode,
  });
}
