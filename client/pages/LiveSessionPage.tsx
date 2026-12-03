import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Socket } from 'socket.io-client';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { BrandMark } from '../components/navigation/ResponsiveNavbar.tsx';
import { SessionControlBar } from '../components/session/SessionControlBar.tsx';
import {
  AnnotationStroke,
  ClickRipple,
  RemoteInputEvent,
  RemotePointerState,
  VideoStage,
} from '../components/session/VideoStage.tsx';
import { Button } from '../components/ui/Button.tsx';
import { ConfirmModal } from '../components/ui/Modal.tsx';
import { StatusBadge } from '../components/ui/StatusBadge.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { useExpirationCountdown, useSessionTimer } from '../hooks/useCountdown.ts';
import { useWebRTC } from '../hooks/useWebRTC.ts';
import { api, ParticipantRecord, SessionRecord } from '../services/api.ts';
import { createAuthenticatedSocket } from '../services/socket.ts';
import { formatDuration } from '../utilities/format.ts';

export function LiveSessionPage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { engineer, engineerToken, customerSession, clearCustomerAuth } = useAuth();
  const { addToast } = useToast();

  const isEngineer = Boolean(engineer && engineerToken);
  const isMatchingCustomer = Boolean(
    customerSession && customerSession.session.sessionCode === code
  );
  const activeToken = isEngineer
    ? engineerToken
    : isMatchingCustomer
      ? customerSession!.token
      : null;
  const role: 'engineer' | 'customer' = isEngineer ? 'engineer' : 'customer';

  const [session, setSession] = useState<SessionRecord | null>(
    isMatchingCustomer ? customerSession!.session : null
  );
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomError, setRoomError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [endedSummary, setEndedSummary] = useState<{
    endedBy: string;
    durationSeconds: number;
  } | null>(null);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [remotePointer, setRemotePointer] = useState<RemotePointerState | null>(null);
  const [clickRipples, setClickRipples] = useState<ClickRipple[]>([]);
  const [strokes, setStrokes] = useState<AnnotationStroke[]>([]);
  const [sharedSnapshot, setSharedSnapshot] = useState<{
    imageDataUrl: string;
    fromName?: string;
  } | null>(null);
  const [controlGranted, setControlGranted] = useState(false);
  const [controlRequestedPending, setControlRequestedPending] = useState(false);

  const [socket, setSocket] = useState<Socket | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const snapshotInputRef = useRef<HTMLInputElement | null>(null);

  const sessionTimer = useSessionTimer(
    session?.startedAt,
    session?.status === 'active' && !endedSummary
  );
  const expirationCountdown = useExpirationCountdown(
    session && (session.status === 'waiting' || session.status === 'active')
      ? session.expiresAt
      : null
  );

  const handleWebRTCError = useCallback(
    (msg: string) => {
      addToast({ variant: 'warning', title: 'Media notice', description: msg });
    },
    [addToast]
  );

  const webrtc = useWebRTC({
    socket,
    role,
    enabled: Boolean(socket && session && !endedSummary),
    onError: handleWebRTCError,
  });

  // Load room details and ensure engineer registration when entering
  useEffect(() => {
    if (!activeToken || !/^\d{6}$/.test(code)) {
      setLoadingRoom(false);
      return;
    }

    let cancelled = false;
    setLoadingRoom(true);
    setRoomError('');

    const init = async () => {
      try {
        if (isEngineer) {
          await api.sessions.engineerJoin(code);
        }
        const room = await api.sessions.getRoom(code);
        if (cancelled) return;
        setSession(room.session);
        setParticipants(room.participants);
        if (room.session.status === 'ended' || room.session.status === 'expired') {
          setEndedSummary({
            endedBy: room.session.status === 'expired' ? 'Expiration Timer' : 'Support Session',
            durationSeconds: room.session.durationSeconds || 0,
          });
        }
      } catch (err: any) {
        if (!cancelled) {
          setRoomError(err?.message || 'Unable to load support session room.');
        }
      } finally {
        if (!cancelled) setLoadingRoom(false);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [activeToken, code, isEngineer]);

  // Connect Socket.IO and handle real-time room state, annotations & reconnection
  useEffect(() => {
    if (!activeToken || !/^\d{6}$/.test(code) || roomError || endedSummary) {
      return;
    }

    const sock = createAuthenticatedSocket(activeToken);
    setSocket(sock);

    sock.on('connect', () => {
      setSocketConnected(true);
      setReconnecting(false);
      sock.emit('session:join', { sessionCode: code });
    });

    sock.on('disconnect', () => {
      setSocketConnected(false);
      setReconnecting(true);
    });

    sock.on('reconnect', () => {
      setSocketConnected(true);
      setReconnecting(false);
      sock.emit('session:join', { sessionCode: code });
      sock.emit('session:sync');
    });

    sock.on(
      'session:state',
      (payload: { session: SessionRecord; participants: ParticipantRecord[] }) => {
        setSession(payload.session);
        setParticipants(payload.participants);
        const customer = payload.participants.find((p) => p.role === 'customer');
        setControlGranted(Boolean(customer?.controlGranted));
      }
    );

    sock.on('control:status', (payload: { granted?: boolean; updatedBy?: string }) => {
      const granted = Boolean(payload?.granted);
      setControlGranted(granted);
      setControlRequestedPending(false);
      addToast({
        variant: granted ? 'success' : 'info',
        title: granted ? 'Remote control granted' : 'Remote control stopped',
        description: granted
          ? 'You can now click and type directly on the customer screen.'
          : `${payload?.updatedBy || 'Session'} switched back to view/pointer mode.`,
      });
    });

    sock.on('control:unavailable', (payload: { reason?: string }) => {
      setControlRequestedPending(false);
      addToast({
        variant: 'warning',
        title: 'Desktop Agent required',
        description:
          payload?.reason ||
          'Remote OS mouse & keyboard control requires the customer to connect with the RelayDesk Desktop Agent.',
      });
    });

    sock.on('annotation:pointer', (payload: RemotePointerState) => {
      setRemotePointer(payload.active ? payload : null);
    });

    sock.on('annotation:click', (payload: ClickRipple) => {
      setClickRipples((prev) => [...prev.slice(-4), payload]);
      setTimeout(() => {
        setClickRipples((prev) => prev.filter((item) => item.id !== payload.id));
      }, 2000);
    });

    sock.on('annotation:stroke', (payload: AnnotationStroke) => {
      setStrokes((prev) => [...prev.slice(-40), payload]);
    });

    sock.on('annotation:clear', () => {
      setStrokes([]);
      setClickRipples([]);
    });

    sock.on(
      'stage:snapshot',
      (payload: { imageDataUrl?: string | null; fromName?: string }) => {
        if (payload?.imageDataUrl) {
          setSharedSnapshot({
            imageDataUrl: payload.imageDataUrl,
            fromName: payload.fromName,
          });
          setStrokes([]);
          setClickRipples([]);
        } else {
          setSharedSnapshot(null);
        }
      }
    );

    sock.on('session:error', (payload: { message: string }) => {
      setRoomError(payload.message);
    });

    sock.on('session:ended', (payload: { endedBy?: string }) => {
      webrtc.cleanupMedia();
      setEndedSummary({
        endedBy: payload.endedBy || 'Participant',
        durationSeconds: sessionTimer.elapsedSeconds,
      });
    });

    return () => {
      sock.disconnect();
      setSocket(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeToken, code, roomError, Boolean(endedSummary)]);

  const handlePointerMove = useCallback(
    (x: number, y: number, active: boolean) => {
      if (socket && socket.connected) {
        socket.emit('annotation:pointer', { x, y, active });
      }
    },
    [socket]
  );

  const handlePointerClick = useCallback(
    (x: number, y: number) => {
      if (socket && socket.connected) {
        socket.emit('annotation:click', { x, y });
      }
    },
    [socket]
  );

  const handleStrokeComplete = useCallback(
    (stroke: AnnotationStroke) => {
      setStrokes((prev) => [...prev.slice(-40), stroke]);
      if (socket && socket.connected) {
        socket.emit('annotation:stroke', stroke);
      }
    },
    [socket]
  );

  const handleClearAnnotations = useCallback(() => {
    setStrokes([]);
    setClickRipples([]);
    if (socket && socket.connected) {
      socket.emit('annotation:clear');
    }
  }, [socket]);

  const handleRequestControl = useCallback(() => {
    if (socket && socket.connected) {
      setControlRequestedPending(true);
      socket.emit('control:request');
    }
  }, [socket]);

  const handleReleaseControl = useCallback(() => {
    if (socket && socket.connected) {
      socket.emit('control:respond', { granted: false });
    }
  }, [socket]);

  const handleSendControlInput = useCallback(
    (evt: RemoteInputEvent) => {
      if (socket && socket.connected) {
        socket.emit('control:input', evt);
      }
    },
    [socket]
  );

  const handleClearSnapshot = useCallback(() => {
    setSharedSnapshot(null);
    if (socket && socket.connected) {
      socket.emit('stage:snapshot', { imageDataUrl: null });
    }
  }, [socket]);

  const handleTriggerSnapshotUpload = useCallback(() => {
    snapshotInputRef.current?.click();
  }, []);

  const handleSnapshotFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        addToast({
          variant: 'warning',
          title: 'Invalid file',
          description: 'Please choose a screenshot or photo image.',
        });
        return;
      }

      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('Could not read selected image.'));
          reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Unsupported image format.'));
            img.onload = () => {
              const maxDim = 1440;
              let { width, height } = img;
              if (width > maxDim || height > maxDim) {
                const scale = maxDim / Math.max(width, height);
                width = Math.round(width * scale);
                height = Math.round(height * scale);
              }
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                reject(new Error('Canvas context unavailable.'));
                return;
              }
              ctx.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.84));
            };
            img.src = String(reader.result);
          };
          reader.readAsDataURL(file);
        });

        setSharedSnapshot({ imageDataUrl: dataUrl, fromName: customerSession?.displayName });
        if (socket && socket.connected) {
          socket.emit('stage:snapshot', { imageDataUrl: dataUrl });
        }
        addToast({
          variant: 'success',
          title: 'Screenshot shared',
          description: 'Your engineer can now view and highlight directly on it.',
        });
      } catch (err: any) {
        addToast({
          variant: 'error',
          title: 'Upload failed',
          description: err?.message || 'Unable to process image.',
        });
      }
    },
    [addToast, customerSession?.displayName, socket]
  );

  const handleStartLiveScreenOrCamera = useCallback(
    async (mode: 'screen' | 'camera') => {
      handleClearSnapshot();
      if (mode === 'camera') {
        await webrtc.startCameraShare('environment');
      } else {
        await webrtc.startScreenShare();
      }
    },
    [handleClearSnapshot, webrtc]
  );

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const handleToggleFullscreen = async () => {
    if (!stageContainerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await stageContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleEndSession = async () => {
    if (!session) return;
    setEndingSession(true);
    try {
      const res = await api.sessions.end(session.id);
      webrtc.cleanupMedia();
      setConfirmEndOpen(false);
      setEndedSummary({
        endedBy: isEngineer ? engineer!.name : customerSession?.displayName || 'You',
        durationSeconds: res.session.durationSeconds || sessionTimer.elapsedSeconds,
      });
      if (!isEngineer) {
        clearCustomerAuth();
      }
      addToast({
        variant: 'info',
        title: 'Session ended',
        description: 'All media tracks have been stopped.',
      });
    } catch (err: any) {
      addToast({
        variant: 'error',
        title: 'Unable to end session',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setEndingSession(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  // Unauthenticated / direct URL guard
  if (!activeToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B1021] px-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111830] p-7 text-center shadow-2xl">
          <BrandMark light />
          <h1 className="mt-6 font-display text-xl font-bold text-white">
            Session authentication required
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            To protect customer privacy, please join via the 6-digit code form or sign in
            as a support engineer.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => navigate(`/join?code=${encodeURIComponent(code)}`)}
            >
              Join as Customer
            </Button>
            <Button
              variant="outline"
              className="flex-1 border-white/15 bg-white/5 text-white hover:bg-white/10"
              onClick={() => navigate('/login')}
            >
              Engineer Sign In
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (loadingRoom) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1021] text-white">
        <div className="text-center space-y-3">
          <RefreshCw className="mx-auto h-7 w-7 animate-spin text-indigo-400" />
          <p className="text-sm text-slate-300">Connecting to encrypted session room {code}...</p>
        </div>
      </div>
    );
  }

  if (roomError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1021] px-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#111830] p-7 text-center">
          <AlertTriangle className="mx-auto h-9 w-9 text-rose-400" />
          <h1 className="mt-4 font-display text-xl font-bold text-white">
            Unable to connect
          </h1>
          <p className="mt-2 text-sm text-slate-300">{roomError}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button
              variant="primary"
              onClick={() => navigate(isEngineer ? '/dashboard' : '/join')}
            >
              {isEngineer ? 'Back to Dashboard' : 'Return to Join Page'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (endedSummary) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1021] px-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111830] p-7 text-center shadow-2xl">
          <ShieldCheck className="mx-auto h-10 w-10 text-emerald-400" />
          <h1 className="mt-4 font-display text-2xl font-bold text-white">
            Support session ended
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Ended by <strong className="text-white">{endedSummary.endedBy}</strong>. All
            screen sharing and audio streams have been closed.
          </p>
          <div className="mt-5 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-slate-300">
            <span>Session {code}</span>
            <span className="mx-2 text-white/25">·</span>
            <span className="font-mono tabular-nums">
              Duration {formatDuration(endedSummary.durationSeconds)}
            </span>
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => navigate(isEngineer ? '/dashboard/sessions' : '/join')}
            >
              {isEngineer ? 'View Sessions History' : 'Join Another Session'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const peer = participants.find((p) => p.role !== role && p.connectionState !== 'disconnected');
  const isWaitingForPeer = !peer;

  return (
    <div
      ref={stageContainerRef}
      className="flex min-h-screen flex-col bg-[#060913] text-slate-100"
    >
      {/* Top Session Bar */}
      <header className="border-b border-white/10 bg-[#0B1021] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              to={isEngineer ? '/dashboard' : '/join'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isEngineer ? 'Dashboard' : 'Leave'}</span>
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="truncate font-display text-sm font-semibold text-white sm:text-base">
                  {session?.title || `Support Session ${code}`}
                </h1>
                {session && <StatusBadge status={session.status} />}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {session?.issueCategory} · Signed in as{' '}
                <span className="text-slate-200">
                  {isEngineer ? engineer?.name : customerSession?.displayName}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-mono text-slate-200 transition-colors hover:bg-white/10 cursor-pointer tabular-nums"
            >
              <span>Code: {code}</span>
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {expirationCountdown.expired
                ? 'Expired'
                : `TTL ${expirationCountdown.label}`}
            </span>
          </div>
        </div>
      </header>

      {/* Reconnect alert */}
      {reconnecting && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs font-medium text-amber-200"
        >
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          <span>Connection interrupted. Reconnecting to signaling server...</span>
        </div>
      )}

      {/* Main Stage + Participants Sidebar */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-4 sm:p-6 lg:flex-row">
        <div className="flex flex-1 flex-col gap-4 min-w-0">
          <input
            ref={snapshotInputRef}
            type="file"
            accept="image/*"
            onChange={handleSnapshotFileChange}
            className="hidden"
          />

          <VideoStage
            role={role}
            remoteScreenStream={webrtc.remoteScreenStream}
            localScreenStream={webrtc.localScreenStream}
            localCameraStream={webrtc.localCameraStream}
            remoteAudioStream={webrtc.remoteAudioStream}
            sharedSnapshot={sharedSnapshot}
            shareSourceMode={webrtc.shareSourceMode}
            screenShareUnsupported={webrtc.screenShareUnsupported}
            isWaitingForPeer={isWaitingForPeer}
            peerName={peer?.displayName}
            peerClientType={peer?.clientType || 'browser'}
            controlGranted={controlGranted}
            controlRequestedPending={controlRequestedPending}
            remotePointer={remotePointer}
            clickRipples={clickRipples}
            strokes={strokes}
            onPointerMove={handlePointerMove}
            onPointerClick={handlePointerClick}
            onStrokeComplete={handleStrokeComplete}
            onClearAnnotations={handleClearAnnotations}
            onRequestControl={handleRequestControl}
            onReleaseControl={handleReleaseControl}
            onSendControlInput={handleSendControlInput}
            onStartScreenShare={() => handleStartLiveScreenOrCamera('screen')}
            onStartCameraShare={() => handleStartLiveScreenOrCamera('camera')}
            onFlipShareCamera={webrtc.flipShareCamera}
            onStopScreenShare={webrtc.stopScreenShare}
            onTriggerSnapshotUpload={handleTriggerSnapshotUpload}
            onClearSnapshot={handleClearSnapshot}
          />

          <SessionControlBar
            role={role}
            isScreenSharing={webrtc.isScreenSharing}
            shareSourceMode={webrtc.shareSourceMode}
            screenShareUnsupported={webrtc.screenShareUnsupported}
            isMicEnabled={webrtc.isMicEnabled}
            isCameraEnabled={webrtc.isCameraEnabled}
            isFullscreen={isFullscreen}
            quality={webrtc.quality}
            rttMs={webrtc.rttMs}
            durationFormatted={sessionTimer.formatted}
            onStartScreenShare={() => handleStartLiveScreenOrCamera('screen')}
            onStartCameraShare={() => handleStartLiveScreenOrCamera('camera')}
            onFlipShareCamera={webrtc.flipShareCamera}
            onStopScreenShare={webrtc.stopScreenShare}
            onTriggerSnapshotUpload={handleTriggerSnapshotUpload}
            onToggleMic={webrtc.toggleMic}
            onToggleCamera={webrtc.toggleCamera}
            onToggleFullscreen={handleToggleFullscreen}
            onRequestEndSession={() => setConfirmEndOpen(true)}
          />
        </div>

        {/* Participant Presence Panel */}
        <aside className="w-full shrink-0 rounded-xl border border-white/10 bg-[#0B1021] p-4 lg:w-72">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">Participants</h2>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {participants.filter((p) => p.connectionState !== 'disconnected').length} active
            </span>
          </div>

          <div className="mt-3 space-y-2.5">
            {participants.length === 0 ? (
              <p className="text-xs text-slate-400">Syncing room roster...</p>
            ) : (
              participants.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-white/10 bg-white/5 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-white">
                      {p.displayName}
                    </span>
                    <StatusBadge status={p.connectionState} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {p.role === 'engineer'
                      ? 'Support Engineer'
                      : `Customer (${p.clientType === 'desktop-agent' ? 'Desktop Agent' : 'Browser'})`}
                    {p.isScreenSharing ? ' · Sharing screen' : ''}
                    {p.isMicEnabled ? ' · Mic on' : ''}
                    {p.controlGranted ? ' · Remote control on' : ''}
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="mt-6 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-relaxed text-slate-400">
            <p className="font-medium text-slate-200">Connection status</p>
            <p className="mt-1">
              Signaling: {socketConnected ? 'Connected' : 'Connecting'} · Media:{' '}
              <span className="capitalize">{webrtc.iceState}</span>
            </p>
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={confirmEndOpen}
        onClose={() => setConfirmEndOpen(false)}
        onConfirm={handleEndSession}
        title="End Support Session?"
        message="This will immediately disconnect both participants, stop screen sharing, and archive the session."
        confirmLabel="End Session"
        loading={endingSession}
      />
    </div>
  );
}
