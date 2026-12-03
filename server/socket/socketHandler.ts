import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env.ts';
import { SessionParticipant } from '../models/SessionParticipant.ts';
import { SupportSession } from '../models/SupportSession.ts';
import { User } from '../models/User.ts';
import { recordAuditLog } from '../services/auditService.ts';
import { expireStaleSessions } from '../services/sessionService.ts';
import { AppTokenPayload, verifyToken } from '../utilities/crypto.ts';

interface AuthenticatedSocket extends Socket {
  data: {
    authPayload: AppTokenPayload;
    activeSessionId?: string;
    activeSessionCode?: string;
    participantId?: string;
    displayName?: string;
    role?: 'customer' | 'engineer';
  };
}

let ioInstance: Server | null = null;

export function emitDashboardUpdate(payload: Record<string, unknown>): void {
  if (!ioInstance) return;
  ioInstance.to('dashboard:engineers').emit('dashboard:update', payload);
}

export function emitSessionEnded(
  sessionId: string,
  sessionCode: string,
  endedBy: string
): void {
  if (!ioInstance) return;
  ioInstance.to(`session:${sessionId}`).emit('session:ended', {
    sessionId,
    sessionCode,
    endedBy,
    endedAt: new Date().toISOString(),
  });
}

async function broadcastRoomState(sessionId: string): Promise<void> {
  if (!ioInstance) return;
  const [session, participants] = await Promise.all([
    SupportSession.findById(sessionId)
      .populate('createdBy', 'name title')
      .populate('assignedEngineer', 'name title'),
    SessionParticipant.find({ session: sessionId }).sort({ joinedAt: 1 }),
  ]);

  if (!session) return;

  ioInstance.to(`session:${sessionId}`).emit('session:state', {
    session: {
      id: session._id.toString(),
      sessionCode: session.sessionCode,
      title: session.title,
      issueCategory: session.issueCategory,
      customerName: session.customerName,
      status: session.status,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      expiresAt: session.expiresAt,
      assignedEngineer: session.assignedEngineer,
    },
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
      joinedAt: p.joinedAt,
      leftAt: p.leftAt,
    })),
  });
}

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.allowedOrigins.includes(origin) || !env.isProduction) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    },
    pingInterval: 15000,
    pingTimeout: 25000,
    maxHttpBufferSize: 2e6,
  });

  ioInstance = io;

  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token.trim()
          : '';
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      const decoded = verifyToken(token);
      if (decoded.type === 'engineer') {
        const user = await User.findById(decoded.userId);
        if (!user || !user.isActive) {
          return next(new Error('Engineer account inactive'));
        }
      }
      socket.data.authPayload = decoded;
      next();
    } catch {
      next(new Error('Invalid or expired socket authentication token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    const auth = socket.data.authPayload;

    socket.on('dashboard:subscribe', () => {
      if (auth.type === 'engineer') {
        socket.join('dashboard:engineers');
      }
    });

    socket.on(
      'session:join',
      async (payload: { sessionCode?: string; clientType?: 'browser' | 'desktop-agent' }) => {
        try {
          await expireStaleSessions();
          const sessionCode =
            typeof payload?.sessionCode === 'string' ? payload.sessionCode.trim() : '';
          if (!/^\d{6}$/.test(sessionCode)) {
            socket.emit('session:error', { message: 'Invalid 6-digit session code.' });
            return;
          }

          if (auth.type === 'participant' && auth.sessionCode !== sessionCode) {
            socket.emit('session:error', { message: 'Unauthorized for this session code.' });
            return;
          }

          const session = await SupportSession.findOne({ sessionCode });
          if (!session) {
            socket.emit('session:error', { message: 'Support session not found.' });
            return;
          }

          if (session.status === 'ended' || session.status === 'expired') {
            socket.emit('session:ended', {
              sessionId: session._id.toString(),
              sessionCode: session.sessionCode,
              endedBy: session.status === 'expired' ? 'Expiration Timer' : 'Support Session',
              endedAt: session.endedAt || new Date().toISOString(),
            });
            return;
          }

          const sessionId = session._id.toString();
          const roomName = `session:${sessionId}`;
          socket.join(roomName);
          socket.data.activeSessionId = sessionId;
          socket.data.activeSessionCode = sessionCode;

          const now = new Date();
          let participant;

          if (auth.type === 'participant') {
            socket.data.role = 'customer';
            socket.data.displayName = auth.displayName;
            socket.data.participantId = auth.participantId;

            participant = await SessionParticipant.findById(auth.participantId);
            if (participant) {
              const wasDisconnected = participant.connectionState === 'disconnected';
              const engineerConnected = await SessionParticipant.exists({
                session: session._id,
                role: 'engineer',
                connectionState: 'connected',
              });
              participant.socketId = socket.id;
              if (payload?.clientType === 'desktop-agent' || payload?.clientType === 'browser') {
                participant.clientType = payload.clientType;
              }
              participant.controlGranted = false;
              participant.connectionState = engineerConnected ? 'connected' : 'waiting';
              participant.lastSeenAt = now;
              participant.leftAt = undefined;
              await participant.save();

            if (wasDisconnected) {
              await recordAuditLog({
                sessionId: session._id,
                actorName: auth.displayName,
                actorRole: 'customer',
                action: 'PARTICIPANT_RECONNECTED',
                details: `Customer ${auth.displayName} reconnected to session ${sessionCode}.`,
              });
            }
          }
        } else {
          socket.data.role = 'engineer';
          socket.data.displayName = auth.name;

          participant = await SessionParticipant.findOne({
            session: session._id,
            user: auth.userId,
            role: 'engineer',
          });

          if (!participant) {
            participant = await SessionParticipant.create({
              session: session._id,
              user: auth.userId,
              displayName: auth.name,
              role: 'engineer',
              socketId: socket.id,
              connectionState: 'connected',
              joinedAt: now,
              lastSeenAt: now,
            });
          } else {
            participant.socketId = socket.id;
            participant.connectionState = 'connected';
            participant.lastSeenAt = now;
            participant.leftAt = undefined;
            await participant.save();
          }

          socket.data.participantId = participant._id.toString();

          // Transition waiting customer(s) to connected & session to active
          const updatedCustomers = await SessionParticipant.updateMany(
            { session: session._id, role: 'customer', connectionState: 'waiting' },
            { $set: { connectionState: 'connected', lastSeenAt: now } }
          );

          const hasCustomer =
            updatedCustomers.modifiedCount > 0 ||
            (await SessionParticipant.exists({
              session: session._id,
              role: 'customer',
              connectionState: 'connected',
            }));

          session.assignedEngineer = auth.userId as any;
          if (hasCustomer && session.status === 'waiting') {
            session.status = 'active';
            if (!session.startedAt) {
              session.startedAt = now;
            }
          }
          await session.save();
        }

        await broadcastRoomState(sessionId);
        socket.to(roomName).emit('room:peer-joined', {
          participantId: socket.data.participantId,
          role: socket.data.role,
          displayName: socket.data.displayName,
        });
        emitDashboardUpdate({ type: 'room:updated', sessionCode });
      } catch (err) {
        console.error('[Socket session:join]', err);
        socket.emit('session:error', { message: 'Failed to join session room.' });
      }
    });

    socket.on('session:sync', async () => {
      if (socket.data.activeSessionId) {
        await broadcastRoomState(socket.data.activeSessionId);
      }
    });

    socket.on(
      'participant:media-state',
      async (payload: {
        isScreenSharing?: boolean;
        isMicEnabled?: boolean;
        isCameraEnabled?: boolean;
      }) => {
        try {
          if (!socket.data.activeSessionId || !socket.data.participantId) return;
          const participant = await SessionParticipant.findById(socket.data.participantId);
          if (!participant) return;

          const prevScreen = participant.isScreenSharing;
          if (typeof payload.isScreenSharing === 'boolean') {
            participant.isScreenSharing = payload.isScreenSharing;
          }
          if (typeof payload.isMicEnabled === 'boolean') {
            participant.isMicEnabled = payload.isMicEnabled;
          }
          if (typeof payload.isCameraEnabled === 'boolean') {
            participant.isCameraEnabled = payload.isCameraEnabled;
          }
          participant.lastSeenAt = new Date();
          await participant.save();

          if (prevScreen !== participant.isScreenSharing) {
            await recordAuditLog({
              sessionId: socket.data.activeSessionId,
              actorUserId: auth.type === 'engineer' ? auth.userId : undefined,
              actorName: participant.displayName,
              actorRole: participant.role,
              action: participant.isScreenSharing
                ? 'SCREEN_SHARE_STARTED'
                : 'SCREEN_SHARE_STOPPED',
              details: `${participant.displayName} ${
                participant.isScreenSharing ? 'granted browser screen-sharing permission and started sharing' : 'stopped screen sharing'
              }.`,
            });
          }

          await broadcastRoomState(socket.data.activeSessionId);
        } catch (err) {
          console.error('[Socket participant:media-state]', err);
        }
      }
    );

    socket.on('webrtc:offer', (payload: { sdp: RTCSessionDescriptionInit }) => {
      if (!socket.data.activeSessionId || !payload?.sdp) return;
      socket.to(`session:${socket.data.activeSessionId}`).emit('webrtc:offer', {
        sdp: payload.sdp,
        fromRole: socket.data.role,
        fromName: socket.data.displayName,
      });
    });

    socket.on('webrtc:answer', (payload: { sdp: RTCSessionDescriptionInit }) => {
      if (!socket.data.activeSessionId || !payload?.sdp) return;
      socket.to(`session:${socket.data.activeSessionId}`).emit('webrtc:answer', {
        sdp: payload.sdp,
        fromRole: socket.data.role,
        fromName: socket.data.displayName,
      });
    });

    socket.on('webrtc:ice-candidate', (payload: { candidate: RTCIceCandidateInit }) => {
      if (!socket.data.activeSessionId || !payload?.candidate) return;
      socket.to(`session:${socket.data.activeSessionId}`).emit('webrtc:ice-candidate', {
        candidate: payload.candidate,
        fromRole: socket.data.role,
      });
    });

    // Real-time Guided Pointer, Click Ripples & Screen Annotations
    socket.on(
      'annotation:pointer',
      (payload: { x?: number; y?: number; active?: boolean }) => {
        if (!socket.data.activeSessionId) return;
        const x = typeof payload?.x === 'number' ? Math.max(0, Math.min(1, payload.x)) : 0;
        const y = typeof payload?.y === 'number' ? Math.max(0, Math.min(1, payload.y)) : 0;
        socket.to(`session:${socket.data.activeSessionId}`).emit('annotation:pointer', {
          x,
          y,
          active: Boolean(payload?.active),
          fromName: socket.data.displayName,
          fromRole: socket.data.role,
        });
      }
    );

    socket.on('annotation:click', (payload: { x?: number; y?: number }) => {
      if (!socket.data.activeSessionId) return;
      if (typeof payload?.x !== 'number' || typeof payload?.y !== 'number') return;
      const x = Math.max(0, Math.min(1, payload.x));
      const y = Math.max(0, Math.min(1, payload.y));
      io.to(`session:${socket.data.activeSessionId}`).emit('annotation:click', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x,
        y,
        fromName: socket.data.displayName,
        fromRole: socket.data.role,
      });
    });

    socket.on(
      'annotation:stroke',
      (payload: {
        id?: string;
        points?: Array<{ x: number; y: number }>;
        color?: string;
      }) => {
        if (!socket.data.activeSessionId || !Array.isArray(payload?.points)) return;
        const sanitizedPoints = payload.points
          .slice(0, 500)
          .filter((pt) => typeof pt?.x === 'number' && typeof pt?.y === 'number')
          .map((pt) => ({
            x: Math.max(0, Math.min(1, pt.x)),
            y: Math.max(0, Math.min(1, pt.y)),
          }));
        if (sanitizedPoints.length < 2) return;

        socket.to(`session:${socket.data.activeSessionId}`).emit('annotation:stroke', {
          id: typeof payload.id === 'string' ? payload.id.slice(0, 40) : `${Date.now()}`,
          points: sanitizedPoints,
          color: typeof payload.color === 'string' ? payload.color.slice(0, 24) : '#6366F1',
          fromName: socket.data.displayName,
        });
      }
    );

    socket.on('annotation:clear', () => {
      if (!socket.data.activeSessionId) return;
      io.to(`session:${socket.data.activeSessionId}`).emit('annotation:clear', {
        clearedBy: socket.data.displayName,
      });
    });

    socket.on('stage:snapshot', (payload: { imageDataUrl?: string | null }) => {
      if (!socket.data.activeSessionId) return;
      const roomName = `session:${socket.data.activeSessionId}`;
      if (payload?.imageDataUrl === null) {
        io.to(roomName).emit('stage:snapshot', {
          imageDataUrl: null,
          fromName: socket.data.displayName,
        });
        return;
      }

      const raw = payload?.imageDataUrl;
      if (
        typeof raw !== 'string' ||
        raw.length > 1_600_000 ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)
      ) {
        return;
      }

      io.to(roomName).emit('stage:snapshot', {
        imageDataUrl: raw,
        fromName: socket.data.displayName,
      });
    });

    // Companion Desktop Agent Remote Control Handshake & Input Forwarding
    socket.on('control:request', async () => {
      if (!socket.data.activeSessionId || socket.data.role !== 'engineer') return;
      const customer = await SessionParticipant.findOne({
        session: socket.data.activeSessionId,
        role: 'customer',
        connectionState: { $ne: 'disconnected' },
      });
      if (!customer) {
        socket.emit('control:unavailable', {
          reason: 'No active customer connected in this session.',
        });
        return;
      }
      if (customer.clientType !== 'desktop-agent') {
        socket.emit('control:unavailable', {
          reason:
            'Customer is connected via browser. Ask them to run the RelayDesk Desktop Agent for mouse & keyboard control.',
        });
        return;
      }
      socket.to(`session:${socket.data.activeSessionId}`).emit('control:requested', {
        engineerName: socket.data.displayName,
      });
    });

    socket.on('control:respond', async (payload: { granted?: boolean }) => {
      if (!socket.data.activeSessionId || !socket.data.participantId) return;
      const granted = Boolean(payload?.granted);

      // Engineer can release control (granted=false), customer can grant or revoke
      if (socket.data.role === 'engineer' && granted) {
        return;
      }

      const customer = await SessionParticipant.findOne({
        session: socket.data.activeSessionId,
        role: 'customer',
        connectionState: { $ne: 'disconnected' },
      });
      if (!customer) return;

      customer.controlGranted = granted && customer.clientType === 'desktop-agent';
      await customer.save();

      await recordAuditLog({
        sessionId: socket.data.activeSessionId,
        actorUserId: auth.type === 'engineer' ? auth.userId : undefined,
        actorName: socket.data.displayName || 'Participant',
        actorRole: socket.data.role || 'customer',
        action: 'CONTROL_CONSENT_UPDATED',
        details: customer.controlGranted
          ? 'Customer granted desktop remote control consent.'
          : `${socket.data.displayName || 'Participant'} stopped remote mouse & keyboard control.`,
      });

      io.to(`session:${socket.data.activeSessionId}`).emit('control:status', {
        granted: customer.controlGranted,
        updatedBy: socket.data.displayName,
      });
      await broadcastRoomState(socket.data.activeSessionId);
    });

    socket.on(
      'control:input',
      async (payload: {
        type?: string;
        x?: number;
        y?: number;
        button?: string;
        deltaX?: number;
        deltaY?: number;
        key?: string;
        code?: string;
        modifiers?: string[];
      }) => {
        if (!socket.data.activeSessionId || socket.data.role !== 'engineer') return;

        const allowedTypes = new Set([
          'mousemove',
          'mousedown',
          'mouseup',
          'dblclick',
          'wheel',
          'keydown',
          'keyup',
        ]);
        if (!payload?.type || !allowedTypes.has(payload.type)) return;

        const customer = await SessionParticipant.findOne({
          session: socket.data.activeSessionId,
          role: 'customer',
          connectionState: { $ne: 'disconnected' },
        });
        if (!customer || !customer.controlGranted || customer.clientType !== 'desktop-agent' || !customer.socketId) {
          return;
        }

        const clampCoord = (v: unknown) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
        const clampDelta = (v: unknown) =>
          typeof v === 'number' && Number.isFinite(v)
            ? Math.max(-1200, Math.min(1200, Math.round(v)))
            : 0;

        const allowedButtons = new Set(['left', 'right', 'middle']);
        const allowedModifiers = new Set(['Control', 'Alt', 'Shift', 'Meta']);

        const cleanEvent = {
          type: payload.type,
          x: clampCoord(payload.x),
          y: clampCoord(payload.y),
          button: payload.button && allowedButtons.has(payload.button) ? payload.button : 'left',
          deltaX: clampDelta(payload.deltaX),
          deltaY: clampDelta(payload.deltaY),
          key: typeof payload.key === 'string' ? payload.key.slice(0, 32) : undefined,
          code: typeof payload.code === 'string' ? payload.code.slice(0, 32) : undefined,
          modifiers: Array.isArray(payload.modifiers)
            ? payload.modifiers.filter((m) => typeof m === 'string' && allowedModifiers.has(m)).slice(0, 4)
            : [],
        };

        io.to(customer.socketId).emit('control:input', cleanEvent);
      }
    );

    socket.on('disconnect', async () => {
      try {
        const { activeSessionId, activeSessionCode, participantId, displayName, role } =
          socket.data;
        if (!activeSessionId || !participantId) return;

        const now = new Date();
        const participant = await SessionParticipant.findById(participantId);
        if (participant && participant.socketId === socket.id) {
          participant.connectionState = 'disconnected';
          participant.controlGranted = false;
          participant.isScreenSharing = false;
          participant.isMicEnabled = false;
          participant.isCameraEnabled = false;
          participant.leftAt = now;
          participant.lastSeenAt = now;
          await participant.save();

          await recordAuditLog({
            sessionId: activeSessionId,
            actorName: displayName || participant.displayName,
            actorRole: role || participant.role,
            action: 'PARTICIPANT_DISCONNECTED',
            details: `${displayName || participant.displayName} disconnected from session ${activeSessionCode}.`,
          });

          if (role === 'customer') {
            io.to(`session:${activeSessionId}`).emit('stage:snapshot', {
              imageDataUrl: null,
              fromName: displayName,
            });
          }

          socket.to(`session:${activeSessionId}`).emit('room:peer-left', {
            participantId,
            role,
            displayName,
          });
          await broadcastRoomState(activeSessionId);
          emitDashboardUpdate({ type: 'participant:disconnected', sessionCode: activeSessionCode });
        }
      } catch (err) {
        console.error('[Socket disconnect]', err);
      }
    });
  });

  return io;
}
