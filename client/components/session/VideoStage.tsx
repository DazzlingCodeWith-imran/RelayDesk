import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Info,
  Monitor,
  MonitorUp,
  MousePointer2,
  PenTool,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { cn } from '../../utilities/format.ts';
import { Button } from '../ui/Button.tsx';

export interface RemotePointerState {
  x: number;
  y: number;
  active: boolean;
  fromName?: string;
}

export interface ClickRipple {
  id: string;
  x: number;
  y: number;
  fromName?: string;
}

export interface AnnotationStroke {
  id: string;
  points: Array<{ x: number; y: number }>;
  color: string;
  fromName?: string;
}

interface VideoStageProps {
  role: 'customer' | 'engineer';
  remoteScreenStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  localCameraStream: MediaStream | null;
  remoteAudioStream: MediaStream | null;
  isWaitingForPeer: boolean;
  peerName?: string;
  remotePointer: RemotePointerState | null;
  clickRipples: ClickRipple[];
  strokes: AnnotationStroke[];
  onPointerMove?: (x: number, y: number, active: boolean) => void;
  onPointerClick?: (x: number, y: number) => void;
  onStrokeComplete?: (stroke: AnnotationStroke) => void;
  onClearAnnotations?: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

type ToolMode = 'pointer' | 'draw';

export function VideoStage({
  role,
  remoteScreenStream,
  localScreenStream,
  localCameraStream,
  remoteAudioStream,
  isWaitingForPeer,
  peerName,
  remotePointer,
  clickRipples,
  strokes,
  onPointerMove,
  onPointerClick,
  onStrokeComplete,
  onClearAnnotations,
  onStartScreenShare,
  onStopScreenShare,
}: VideoStageProps) {
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);

  const [toolMode, setToolMode] = useState<ToolMode>('pointer');
  const [draftStroke, setDraftStroke] = useState<Array<{ x: number; y: number }>>([]);
  const [localCursor, setLocalCursor] = useState<{ x: number; y: number } | null>(null);
  const [showBrowserNote, setShowBrowserNote] = useState(false);

  const isDrawingRef = useRef(false);
  const lastPointerEmitRef = useRef(0);
  const [videoBounds, setVideoBounds] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const primaryStream =
    role === 'engineer' ? remoteScreenStream : localScreenStream || remoteScreenStream;

  useEffect(() => {
    const el = mainVideoRef.current;
    if (!el) return;
    if (el.srcObject !== primaryStream) {
      el.srcObject = primaryStream;
    }
  }, [primaryStream]);

  useEffect(() => {
    const el = pipVideoRef.current;
    if (!el) return;
    if (el.srcObject !== localCameraStream) {
      el.srcObject = localCameraStream;
    }
  }, [localCameraStream]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== remoteAudioStream) {
      el.srcObject = remoteAudioStream;
    }
  }, [remoteAudioStream]);

  // Compute exact rendered video content box inside object-contain container
  const updateVideoBounds = useCallback(() => {
    const video = mainVideoRef.current;
    const wrapper = stageWrapperRef.current;
    if (!video || !wrapper || !video.videoWidth || !video.videoHeight) {
      setVideoBounds(null);
      return;
    }

    const wrapRect = wrapper.getBoundingClientRect();
    const videoRatio = video.videoWidth / video.videoHeight;
    const wrapRatio = wrapRect.width / wrapRect.height;

    let width = wrapRect.width;
    let height = wrapRect.height;
    let left = 0;
    let top = 0;

    if (wrapRatio > videoRatio) {
      height = wrapRect.height;
      width = height * videoRatio;
      left = (wrapRect.width - width) / 2;
    } else {
      width = wrapRect.width;
      height = width / videoRatio;
      top = (wrapRect.height - height) / 2;
    }

    setVideoBounds({ left, top, width, height });
  }, []);

  useEffect(() => {
    updateVideoBounds();
    window.addEventListener('resize', updateVideoBounds);
    return () => window.removeEventListener('resize', updateVideoBounds);
  }, [primaryStream, updateVideoBounds]);

  const toNormalizedCoords = (clientX: number, clientY: number) => {
    const overlay = stageWrapperRef.current;
    if (!overlay) return null;
    const rect = overlay.getBoundingClientRect();
    const bounds = videoBounds || {
      left: 0,
      top: 0,
      width: rect.width,
      height: rect.height,
    };

    const relX = (clientX - rect.left - bounds.left) / bounds.width;
    const relY = (clientY - rect.top - bounds.top) / bounds.height;

    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null;
    return { x: relX, y: relY };
  };

  const canInteract = role === 'engineer' && Boolean(primaryStream);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    const coords = toNormalizedCoords(e.clientX, e.clientY);
    if (!coords) {
      setLocalCursor(null);
      return;
    }
    setLocalCursor(coords);

    if (toolMode === 'draw' && isDrawingRef.current) {
      setDraftStroke((prev) => [...prev, coords]);
    }

    const now = performance.now();
    if (now - lastPointerEmitRef.current >= 32) {
      lastPointerEmitRef.current = now;
      onPointerMove?.(coords.x, coords.y, true);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    const coords = toNormalizedCoords(e.clientX, e.clientY);
    if (!coords) return;

    if (toolMode === 'draw') {
      isDrawingRef.current = true;
      setDraftStroke([coords]);
    } else {
      onPointerClick?.(coords.x, coords.y);
    }
  };

  const handlePointerUp = () => {
    if (!canInteract) return;
    if (toolMode === 'draw' && isDrawingRef.current) {
      isDrawingRef.current = false;
      if (draftStroke.length >= 2) {
        onStrokeComplete?.({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          points: draftStroke,
          color: '#6366F1',
        });
      }
      setDraftStroke([]);
    }
  };

  const handlePointerLeave = () => {
    setLocalCursor(null);
    if (canInteract) {
      onPointerMove?.(0, 0, false);
      if (isDrawingRef.current) {
        handlePointerUp();
      }
    }
  };

  const allStrokes =
    draftStroke.length >= 2
      ? [...strokes, { id: 'draft', points: draftStroke, color: '#818CF8' }]
      : strokes;

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#070B16]">
      <audio ref={audioRef} autoPlay playsInline />

      {/* Stage Header: Honest browser mode disclosure + Engineer Guided Tools */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1021] px-4 py-2 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
          <span>
            {role === 'engineer'
              ? 'Guided Pointer Mode — click or draw on screen to guide customer'
              : 'View-only screen share — your engineer can point & highlight on your screen'}
          </span>
          <button
            type="button"
            onClick={() => setShowBrowserNote((prev) => !prev)}
            aria-label="Learn about browser remote control limits"
            className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {role === 'engineer' && primaryStream && (
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-0.5">
              <button
                type="button"
                onClick={() => setToolMode('pointer')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                  toolMode === 'pointer'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:text-white'
                )}
              >
                <MousePointer2 className="h-3 w-3" />
                <span>Point</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('draw')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                  toolMode === 'draw'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:text-white'
                )}
              >
                <PenTool className="h-3 w-3" />
                <span>Highlight</span>
              </button>
              {strokes.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAnnotations}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <Eraser className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          )}

          {role === 'customer' && localScreenStream && (
            <button
              type="button"
              onClick={onStopScreenShare}
              className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
            >
              Stop Sharing
            </button>
          )}
        </div>
      </div>

      {showBrowserNote && (
        <div className="border-b border-indigo-500/20 bg-indigo-950/50 px-4 py-2.5 text-xs leading-relaxed text-indigo-100">
          Web browsers block websites from injecting OS mouse clicks or keystrokes into
          desktop software like Tally for user security. Use{' '}
          <strong className="font-semibold text-white">Point</strong> or{' '}
          <strong className="font-semibold text-white">Highlight</strong> to show the
          customer exactly where to click in real time.
        </div>
      )}

      <div
        ref={stageWrapperRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className={cn(
          'relative flex flex-1 items-center justify-center min-h-[340px] sm:min-h-[460px] select-none',
          canInteract && (toolMode === 'draw' ? 'cursor-crosshair' : 'cursor-pointer')
        )}
      >
        {primaryStream ? (
          <>
            <video
              ref={mainVideoRef}
              autoPlay
              playsInline
              muted={role === 'customer'}
              onLoadedMetadata={updateVideoBounds}
              className="h-full max-h-[72vh] w-full object-contain bg-black"
            />

            {/* Normalized Coordinate Annotation Overlay aligned exactly to rendered video */}
            {videoBounds && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute overflow-hidden"
                style={{
                  left: videoBounds.left,
                  top: videoBounds.top,
                  width: videoBounds.width,
                  height: videoBounds.height,
                }}
              >
                {/* Freehand Highlight Strokes */}
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="h-full w-full"
                >
                  {allStrokes.map((stroke) => {
                    const d = stroke.points
                      .map(
                        (pt, i) =>
                          `${i === 0 ? 'M' : 'L'} ${(pt.x * 1000).toFixed(1)} ${(
                            pt.y * 1000
                          ).toFixed(1)}`
                      )
                      .join(' ');
                    return (
                      <path
                        key={stroke.id}
                        d={d}
                        fill="none"
                        stroke={stroke.color || '#6366F1'}
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity="0.9"
                      />
                    );
                  })}
                </svg>

                {/* Live Click Target Ripples */}
                {clickRipples.map((ripple) => (
                  <div
                    key={ripple.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${ripple.x * 100}%`,
                      top: `${ripple.y * 100}%`,
                    }}
                  >
                    <span className="block h-10 w-10 rounded-full border-2 border-indigo-400 bg-indigo-500/25 animate-ping" />
                    <span className="absolute top-1/2 left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500 ring-2 ring-white" />
                    {ripple.fromName && (
                      <span className="mt-1 inline-block rounded bg-[#0B1021]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap shadow">
                        {ripple.fromName}
                      </span>
                    )}
                  </div>
                ))}

                {/* Live Remote Laser Pointer (seen by Customer) */}
                {remotePointer?.active && (
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
                    style={{
                      left: `${remotePointer.x * 100}%`,
                      top: `${remotePointer.y * 100}%`,
                    }}
                  >
                    <div className="h-4 w-4 rounded-full bg-violet-500 ring-2 ring-white shadow-lg shadow-violet-500/60" />
                    {remotePointer.fromName && (
                      <span className="mt-1 inline-block rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap shadow">
                        {remotePointer.fromName}
                      </span>
                    )}
                  </div>
                )}

                {/* Engineer Local Laser Feedback */}
                {canInteract && localCursor && toolMode === 'pointer' && (
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${localCursor.x * 100}%`,
                      top: `${localCursor.y * 100}%`,
                    }}
                  >
                    <div className="h-3.5 w-3.5 rounded-full border-2 border-white bg-indigo-500/80 shadow" />
                  </div>
                )}
              </div>
            )}
          </>
        ) : isWaitingForPeer ? (
          <div className="mx-auto max-w-md px-6 py-12 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/25 bg-indigo-500/10 text-indigo-300">
              <UserCheck className="h-7 w-7" />
            </div>
            <h2 className="font-display text-xl font-semibold text-white">
              {role === 'customer'
                ? 'Waiting for your support engineer'
                : 'Waiting for customer to join'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {role === 'customer'
                ? 'Your session room is verified and ready. A support engineer has been notified and will connect shortly.'
                : 'Share the 6-digit session code with your customer. You will see their stream as soon as they join and grant screen permission.'}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-md px-6 py-12 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-indigo-300">
              <Monitor className="h-7 w-7" />
            </div>
            <h2 className="font-display text-xl font-semibold text-white">
              {role === 'customer'
                ? 'Ready to share your screen'
                : `${peerName || 'Customer'} is connected`}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {role === 'customer'
                ? 'Click "Share Screen" below and select your Tally window or full display. Your engineer can point and highlight directly on your view to guide you.'
                : 'Ask the customer to click "Share Screen" on their device to begin viewing their display.'}
            </p>
            {role === 'customer' && (
              <div className="mt-6">
                <Button
                  variant="primary"
                  size="lg"
                  icon={<MonitorUp className="h-4 w-4" />}
                  onClick={onStartScreenShare}
                >
                  Share Screen
                </Button>
              </div>
            )}
          </div>
        )}

        {localCameraStream && (
          <div className="absolute right-4 bottom-4 overflow-hidden rounded-xl border border-white/15 bg-slate-950 shadow-xl">
            <video
              ref={pipVideoRef}
              autoPlay
              playsInline
              muted
              className="h-28 w-44 object-cover sm:h-32 sm:w-52"
            />
          </div>
        )}
      </div>
    </div>
  );
}
