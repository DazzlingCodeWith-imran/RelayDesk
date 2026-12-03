export interface EngineerUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'engineer';
  title: string;
  avatarUrl?: string;
  lastLoginAt?: string;
  createdAt?: string;
}

export interface ParticipantRecord {
  id: string;
  displayName: string;
  role: 'customer' | 'engineer';
  clientType?: 'browser' | 'desktop-agent';
  controlGranted?: boolean;
  connectionState: 'waiting' | 'connected' | 'disconnected';
  isScreenSharing: boolean;
  isMicEnabled?: boolean;
  isCameraEnabled?: boolean;
  joinedAt?: string;
  lastSeenAt?: string;
  leftAt?: string;
}

export interface SessionRecord {
  id: string;
  sessionCode: string;
  sessionUid: string;
  title: string;
  issueCategory: string;
  customerExpectedName: string;
  customerName: string;
  status: 'waiting' | 'active' | 'ended' | 'expired';
  createdBy?: { _id?: string; id?: string; name: string; email?: string; title?: string };
  assignedEngineer?: { _id?: string; id?: string; name: string; email?: string; title?: string };
  startedAt?: string;
  endedAt?: string;
  expiresAt: string;
  durationSeconds: number;
  consentAcceptedAt?: string;
  createdAt: string;
  updatedAt: string;
  participants?: ParticipantRecord[];
}

export interface AuditLogRecord {
  id: string;
  actorName: string;
  actorRole: 'admin' | 'engineer' | 'customer' | 'system';
  action: string;
  details: string;
  createdAt: string;
}

export interface SessionStats {
  waitingSessions: number;
  activeSessions: number;
  completedSessions: number;
  expiredSessions: number;
  waitingCustomers: number;
  averageDurationSeconds: number;
}

let inMemoryEngineerToken: string | null = null;
let inMemoryParticipantToken: string | null = null;

export function setEngineerToken(token: string | null): void {
  inMemoryEngineerToken = token;
}

export function getEngineerToken(): string | null {
  return inMemoryEngineerToken;
}

export function setParticipantToken(token: string | null): void {
  inMemoryParticipantToken = token;
}

export function getParticipantToken(): string | null {
  return inMemoryParticipantToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { authMode?: 'engineer' | 'participant' | 'auto' | 'none' } = {}
): Promise<T> {
  const { authMode = 'auto', headers, ...rest } = options;

  let token: string | null = null;
  if (authMode === 'engineer') {
    token = inMemoryEngineerToken;
  } else if (authMode === 'participant') {
    token = inMemoryParticipantToken;
  } else if (authMode === 'auto') {
    token = inMemoryEngineerToken || inMemoryParticipantToken;
  }

  const finalHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...rest,
    headers: finalHeaders,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }

  return data as T;
}

export const api = {
  auth: {
    status: () =>
      request<{
        needsBootstrap: boolean;
        requiresPasscodeOnBootstrap: boolean;
        canRecoverWithPasscode: boolean;
      }>('/api/auth/status', { authMode: 'none' }),
    bootstrap: (payload: {
      name: string;
      email: string;
      password: string;
      title?: string;
      adminPasscode?: string;
    }) =>
      request<{ token: string; user: EngineerUser }>('/api/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify(payload),
        authMode: 'none',
      }),
    passcodeClaim: (payload: {
      name: string;
      email: string;
      password: string;
      title?: string;
      adminPasscode: string;
    }) =>
      request<{ token: string; user: EngineerUser }>('/api/auth/passcode-claim', {
        method: 'POST',
        body: JSON.stringify(payload),
        authMode: 'none',
      }),
    login: (payload: { email: string; password: string }) =>
      request<{ token: string; user: EngineerUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
        authMode: 'none',
      }),
    me: () => request<{ user: EngineerUser }>('/api/auth/me', { authMode: 'engineer' }),
    updateProfile: (payload: { name: string; title: string }) =>
      request<{ user: EngineerUser }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
        authMode: 'engineer',
      }),
    updatePassword: (payload: { currentPassword: string; newPassword: string }) =>
      request<{ message: string }>('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify(payload),
        authMode: 'engineer',
      }),
    listEngineers: () =>
      request<{ engineers: Array<EngineerUser & { isActive: boolean }> }>('/api/auth/engineers', {
        authMode: 'engineer',
      }),
    createEngineer: (payload: {
      name: string;
      email: string;
      password: string;
      role: 'admin' | 'engineer';
      title?: string;
    }) =>
      request<{ engineer: EngineerUser }>('/api/auth/engineers', {
        method: 'POST',
        body: JSON.stringify(payload),
        authMode: 'engineer',
      }),
  },

  sessions: {
    joinCustomer: (payload: {
      sessionCode: string;
      customerName: string;
      acceptedTerms: boolean;
    }) =>
      request<{
        token: string;
        participant: { id: string; displayName: string; role: 'customer' };
        session: SessionRecord;
      }>('/api/sessions/join', {
        method: 'POST',
        body: JSON.stringify(payload),
        authMode: 'none',
      }),
    getRoom: (code: string) =>
      request<{ session: SessionRecord; participants: ParticipantRecord[] }>(
        `/api/sessions/room/${encodeURIComponent(code)}`,
        { authMode: 'auto' }
      ),
    end: (idOrCode: string) =>
      request<{ session: SessionRecord }>(
        `/api/sessions/${encodeURIComponent(idOrCode)}/end`,
        { method: 'POST', authMode: 'auto' }
      ),
    delete: (id: string) =>
      request<{ deleted: boolean; sessionId: string; sessionCode: string }>(
        `/api/sessions/${encodeURIComponent(id)}`,
        { method: 'DELETE', authMode: 'engineer' }
      ),
    stats: () =>
      request<{ stats: SessionStats; waitingQueue: SessionRecord[] }>('/api/sessions/stats', {
        authMode: 'engineer',
      }),
    list: (params: { status?: string; search?: string; page?: number; limit?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.status) sp.set('status', params.status);
      if (params.search) sp.set('search', params.search);
      if (params.page) sp.set('page', String(params.page));
      if (params.limit) sp.set('limit', String(params.limit));
      return request<{
        sessions: SessionRecord[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/sessions?${sp.toString()}`, { authMode: 'engineer' });
    },
    create: (payload: {
      title: string;
      customerExpectedName?: string;
      issueCategory?: string;
      ttlMinutes?: number;
    }) =>
      request<{ session: SessionRecord }>('/api/sessions', {
        method: 'POST',
        body: JSON.stringify(payload),
        authMode: 'engineer',
      }),
    detail: (id: string) =>
      request<{
        session: SessionRecord;
        participants: ParticipantRecord[];
        auditLogs: AuditLogRecord[];
      }>(`/api/sessions/${encodeURIComponent(id)}`, { authMode: 'engineer' }),
    engineerJoin: (idOrCode: string) =>
      request<{
        participant: { id: string; displayName: string; role: 'engineer' };
        session: SessionRecord;
      }>(`/api/sessions/${encodeURIComponent(idOrCode)}/engineer-join`, {
        method: 'POST',
        authMode: 'engineer',
      }),
  },

  webrtc: {
    iceConfig: () =>
      request<{ iceServers: RTCIceServer[]; hasTurnConfigured: boolean }>(
        '/api/webrtc/ice-config',
        { authMode: 'auto' }
      ),
  },
};
