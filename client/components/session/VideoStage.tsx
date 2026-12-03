import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eraser,
  Hand,
  ImagePlus,
  Info,
  Laptop,
  Monitor,
  MonitorUp,
  MousePointer2,
  PenTool,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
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

export interface RemoteInputEvent {
  type: 'mousemove' | 'mousedown' | 'mouseup' | 'dblclick' | 'wheel' | 'keydown' | 'keyup';
  x?: number;
  y?: number;
  button?: 'left' | 'right' | 'middle';
  deltaX?: number;
  deltaY?: number;
  key?: string;
  code?: string;
  modifiers?: string[];
}

interface VideoStageProps {
  role: 'customer' | 'engineer';
  remoteScreenStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  localCameraStream: MediaStream | null;
  remoteAudioStream: MediaStream | null;
  sharedSnapshot?: { imageDataUrl: string; fromName?: string } | null;
  shareSourceMode?: 'screen' | 'camera' | null;
  screenShareUnsupported?: boolean;
  isWaitingForPeer: boolean;
  peerName?: string;
  peerClientType?: 'browser' | 'desktop-agent';
  controlGranted: boolean;
  controlRequestedPending?: boolean;
  remotePointer: RemotePointerState | null;
  clickRipples: ClickRipple[];
  strokes: AnnotationStroke[];
  onPointerMove?: (x: number, y: number, active: boolean) => void;
  onPointerClick?: (x: number, y: number) => void;
  onStrokeComplete?: (stroke: AnnotationStroke) => void;
  onClearAnnotations?: () => void;
  onRequestControl?: () => void;
  onReleaseControl?: () => void;
  onSendControlInput?: (evt: RemoteInputEvent) => void;
  onStartScreenShare: () => void;
  onStartCameraShare?: () => void;
  onFlipShareCamera?: () => void;
  onStopScreenShare: () => void;
  onTriggerSnapshotUpload?: () => void;
  onClearSnapshot?: () => void;
}

type ToolMode = 'control' | 'pointer' | 'draw';

function mapMouseButton(btn: number): 'left' | 'right' | 'middle' {
  if (btn === 2) return 'right';
  if (btn === 1) return 'middle';
  return 'left';
}

function getModifiers(e: React.KeyboardEvent): string[] {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Control');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Meta');
  return mods;
}

export function VideoStage({
  role,
  remoteScreenStream,
  localScreenStream,
  localCameraStream,
  remoteAudioStream,
  sharedSnapshot = null,
  shareSourceMode = null,
  screenShareUnsupported = false,
  isWaitingForPeer,
  peerName,
  peerClientType = 'browser',
  controlGranted,
  controlRequestedPending = false,
  remotePointer,
  clickRipples,
  strokes,
  onPointerMove,
  onPointerClick,
  onStrokeComplete,
  onClearAnnotations,
  onRequestControl,
  onReleaseControl,
  onSendControlInput,
  onStartScreenShare,
  onStartCameraShare,
  onFlipShareCamera,
  onStopScreenShare,
  onTriggerSnapshotUpload,
  onClearSnapshot,
}: VideoStageProps) {
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const snapshotImgRef = useRef<HTMLImageElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);

  const [toolMode, setToolMode] = useState<ToolMode>('pointer');
  const [draftStroke, setDraftStroke] = useState<Array<{ x: number; y: number }>>([]);
  const [localCursor, setLocalCursor] = useState<{ x: number; y: number } | null>(null);
  const [showBrowserNote, setShowBrowserNote] = useState(false);

  const isDrawingRef = useRef(false);
  const lastPointerEmitRef = useRef(0);
  const lastControlMoveRef = useRef(0);
  const lastWheelEmitRef = useRef(0);
  const heldKeysRef = useRef<Map<string, { key: string; code?: string }>>(new Map());
  const prevControlGrantedRef = useRef(controlGranted);

  const [videoBounds, setVideoBounds] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  // Automatically switch engineer to 'control' mode only on controlGranted state transitions
  useEffect(() => {
    if (role !== 'engineer') return;
    const wasGranted = prevControlGrantedRef.current;
    prevControlGrantedRef.current = controlGranted;

    if (!wasGranted && controlGranted) {
      setToolMode('control');
      stageWrapperRef.current?.focus();
    } else if (wasGranted && !controlGranted) {
      setToolMode((prev) => (prev === 'control' ? 'pointer' : prev));
    }
  }, [controlGranted, role]);

  const primaryStream =
    role === 'engineer' ? remoteScreenStream : localScreenStream || remoteScreenStream;
  const hasVisualStage = Boolean(primaryStream || sharedSnapshot?.imageDataUrl);

  useEffect(() => {
    const el = mainVideoRef.current;
    if (!el) return;
    if (el.srcObject !== primaryStream) {
      el.srcObject = primaryStream;
    }
    if (primaryStream) {
      el.play().catch(() => {});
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
    if (remoteAudioStream) {
      el.play().catch(() => {});
    }
  }, [remoteAudioStream]);

  const updateVideoBounds = useCallback(() => {
    const wrapper = stageWrapperRef.current;
    const video = mainVideoRef.current;
    const img = snapshotImgRef.current;

    const mediaWidth = primaryStream ? video?.videoWidth : img?.naturalWidth;
    const mediaHeight = primaryStream ? video?.videoHeight : img?.naturalHeight;

    if (!wrapper || !mediaWidth || !mediaHeight) {
      setVideoBounds(null);
      return;
    }

    const wrapRect = wrapper.getBoundingClientRect();
    const videoRatio = mediaWidth / mediaHeight;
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
  }, [primaryStream]);

  useEffect(() => {
    updateVideoBounds();
    window.addEventListener('resize', updateVideoBounds);
    return () => window.removeEventListener('resize', updateVideoBounds);
  }, [primaryStream, sharedSnapshot, updateVideoBounds]);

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

  const canInteract = role === 'engineer' && hasVisualStage;
  const isRemoteControlling =
    Boolean(primaryStream) && role === 'engineer' && controlGranted && toolMode === 'control';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    const coords = toNormalizedCoords(e.clientX, e.clientY);
    if (!coords) {
      setLocalCursor(null);
      return;
    }
    setLocalCursor(coords);

    if (isRemoteControlling) {
      const now = performance.now();
      if (now - lastControlMoveRef.current >= 22) {
        lastControlMoveRef.current = now;
        onSendControlInput?.({ type: 'mousemove', x: coords.x, y: coords.y });
      }
      return;
    }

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
    stageWrapperRef.current?.focus();
    const coords = toNormalizedCoords(e.clientX, e.clientY);
    if (!coords) return;

    if (isRemoteControlling) {
      e.preventDefault();
      onSendControlInput?.({
        type: 'mousedown',
        x: coords.x,
        y: coords.y,
        button: mapMouseButton(e.button),
      });
      return;
    }

    if (toolMode === 'draw') {
      isDrawingRef.current = true;
      setDraftStroke([coords]);
    } else {
      onPointerClick?.(coords.x, coords.y);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    if (isRemoteControlling) {
      const coords = toNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        onSendControlInput?.({
          type: 'mouseup',
          x: coords.x,
          y: coords.y,
          button: mapMouseButton(e.button),
        });
      }
      return;
    }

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

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isRemoteControlling) return;
    const coords = toNormalizedCoords(e.clientX, e.clientY);
    if (!coords) return;
    e.preventDefault();
    onSendControlInput?.({
      type: 'dblclick',
      x: coords.x,
      y: coords.y,
      button: 'left',
    });
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isRemoteControlling) {
      e.preventDefault();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isRemoteControlling) return;
    const now = performance.now();
    if (now - lastWheelEmitRef.current < 35) return;
    lastWheelEmitRef.current = now;
    const coords = toNormalizedCoords(e.clientX, e.clientY);
    onSendControlInput?.({
      type: 'wheel',
      x: coords?.x ?? 0.5,
      y: coords?.y ?? 0.5,
      deltaX: Math.round(e.deltaX),
      deltaY: Math.round(e.deltaY),
    });
  };

  const releaseHeldKeys = useCallback(() => {
    if (heldKeysRef.current.size === 0) return;
    heldKeysRef.current.forEach((entry) => {
      onSendControlInput?.({
        type: 'keyup',
        key: entry.key,
        code: entry.code,
        modifiers: [],
      });
    });
    heldKeysRef.current.clear();
  }, [onSendControlInput]);

  useEffect(() => {
    if (!isRemoteControlling) {
      releaseHeldKeys();
    }
  }, [isRemoteControlling, releaseHeldKeys]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isRemoteControlling) return;
    e.preventDefault();
    e.stopPropagation();
    const id = e.code || e.key;
    heldKeysRef.current.set(id, { key: e.key, code: e.code });
    onSendControlInput?.({
      type: 'keydown',
      key: e.key,
      code: e.code,
      modifiers: getModifiers(e),
    });
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isRemoteControlling) return;
    e.preventDefault();
    e.stopPropagation();
    const id = e.code || e.key;
    heldKeysRef.current.delete(id);
    onSendControlInput?.({
      type: 'keyup',
      key: e.key,
      code: e.code,
      modifiers: getModifiers(e),
    });
  };

  const handlePointerLeave = () => {
    setLocalCursor(null);
    if (canInteract && !isRemoteControlling) {
      onPointerMove?.(0, 0, false);
      if (isDrawingRef.current && draftStroke.length >= 2) {
        isDrawingRef.current = false;
        onStrokeComplete?.({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          points: draftStroke,
          color: '#6366F1',
        });
        setDraftStroke([]);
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

      {/* Stage Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1021] px-4 py-2.5 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          {controlGranted ? (
            <>
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="font-medium text-emerald-300">
                Remote Control Active — click &amp; type directly on customer&apos;s screen
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
              <span>
                {role === 'engineer'
                  ? peerClientType === 'desktop-agent'
                    ? 'Desktop Agent connected — request control or use Guided Pointer'
                    : 'Browser Screen Share — use Point or Highlight to guide customer'
                  : 'View-only screen share — your engineer can point & highlight on your screen'}
              </span>
              <button
                type="button"
                onClick={() => setShowBrowserNote((prev) => !prev)}
                aria-label="Learn about Desktop Agent remote control"
                className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === 'engineer' && hasVisualStage && (
            <>
              {primaryStream && peerClientType === 'desktop-agent' ? (
                controlGranted ? (
                  <button
                    type="button"
                    onClick={onReleaseControl}
                    className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
                  >
                    <Hand className="h-3.5 w-3.5" />
                    <span>Release Control</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRequestControl}
                    disabled={controlRequestedPending}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Laptop className="h-3.5 w-3.5" />
                    <span>
                      {controlRequestedPending
                        ? 'Awaiting Customer Approval...'
                        : 'Request Remote Control'}
                    </span>
                  </button>
                )
              ) : primaryStream ? (
                <a
                  href="/api/desktop-agent/download"
                  download="relaydesk-desktop-agent.zip"
                  className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 transition-colors hover:bg-indigo-500/25 whitespace-nowrap"
                >
                  <Laptop className="h-3 w-3" />
                  <span>Get Desktop Agent for OS Control</span>
                </a>
              ) : null}

              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-0.5">
                {controlGranted && primaryStream && (
                  <button
                    type="button"
                    onClick={() => setToolMode('control')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                      toolMode === 'control'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    )}
                  >
                    <Laptop className="h-3 w-3" />
                    <span>Control</span>
                  </button>
                )}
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
            </>
          )}

          {role === 'customer' && localScreenStream && (
            <>
              {shareSourceMode === 'camera' && (
                <button
                  type="button"
                  onClick={onFlipShareCamera}
                  className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-white/15 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Flip Camera</span>
                </button>
              )}
              <button
                type="button"
                onClick={onStopScreenShare}
                className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
              >
                {shareSourceMode === 'camera' ? 'Stop Camera' : 'Stop Sharing'}
              </button>
            </>
          )}

          {role === 'customer' && !localScreenStream && sharedSnapshot?.imageDataUrl && (
            <>
              <button
                type="button"
                onClick={onTriggerSnapshotUpload}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-200 transition-colors hover:bg-indigo-500/25 cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="h-3 w-3" />
                <span>New Screenshot</span>
              </button>
              <button
                type="button"
                onClick={onClearSnapshot}
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
              >
                <X className="h-3 w-3" />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      {showBrowserNote && (
        <div className="border-b border-indigo-500/20 bg-indigo-950/50 px-4 py-2.5 text-xs leading-relaxed text-indigo-100">
          On Windows/Mac, connect with the <strong className="text-white">RelayDesk Desktop Agent</strong> for full
          mouse &amp; keyboard control inside Tally. On mobile browsers (Android/iOS), full OS screen capture is
          restricted by mobile browsers—use <strong className="text-white">Live Camera Share</strong> or{' '}
          <strong className="text-white">Share Screenshot</strong> so your engineer can guide you with live pointers.
        </div>
      )}

      <div
        ref={stageWrapperRef}
        tabIndex={isRemoteControlling ? 0 : -1}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={releaseHeldKeys}
        onPointerLeave={handlePointerLeave}
        className={cn(
          'relative flex flex-1 items-center justify-center min-h-[260px] sm:min-h-[460px] select-none focus:outline-none',
          canInteract && 'touch-none',
          isRemoteControlling && 'ring-2 ring-inset ring-emerald-500/60 cursor-default',
          canInteract && !isRemoteControlling && (toolMode === 'draw' ? 'cursor-crosshair' : 'cursor-pointer')
        )}
      >
        {hasVisualStage ? (
          <>
            {primaryStream ? (
              <video
                ref={mainVideoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={updateVideoBounds}
                className="h-full max-h-[65vh] sm:max-h-[72vh] w-full object-contain bg-black"
              />
            ) : (
              <img
                ref={snapshotImgRef}
                src={sharedSnapshot!.imageDataUrl}
                alt="Shared support screenshot"
                onLoad={updateVideoBounds}
                className="h-full max-h-[65vh] sm:max-h-[72vh] w-full object-contain bg-black"
              />
            )}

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
          <div className="mx-auto max-w-md px-5 py-10 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-indigo-300">
              {role === 'customer' && screenShareUnsupported ? (
                <Camera className="h-7 w-7" />
              ) : (
                <Monitor className="h-7 w-7" />
              )}
            </div>
            <h2 className="font-display text-xl font-semibold text-white">
              {role === 'customer'
                ? screenShareUnsupported
                  ? 'Share via Live Camera or Screenshot'
                  : 'Ready to share your screen'
                : `${peerName || 'Customer'} is connected`}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {role === 'customer'
                ? screenShareUnsupported
                  ? 'Mobile browsers block live screen capture of other phone apps. Stream your rear camera to show your laptop/screen, or upload a phone screenshot for live engineer guidance.'
                  : 'Click "Share Screen" below and select your Tally window or full display. Your engineer can point and highlight directly on your view to guide you.'
                : 'Ask the customer to share their screen, live camera, or screenshot so you can guide them.'}
            </p>
            {role === 'customer' && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {screenShareUnsupported ? (
                  <>
                    <Button
                      variant="primary"
                      size="lg"
                      icon={<Camera className="h-4 w-4" />}
                      onClick={onStartCameraShare}
                    >
                      Share Rear Camera
                    </Button>
                    <Button
                      variant="outline"
                      size="lg"
                      className="border-white/20 bg-white/5 text-white hover:bg-white/10"
                      icon={<ImagePlus className="h-4 w-4" />}
                      onClick={onTriggerSnapshotUpload}
                    >
                      Share Screenshot
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="primary"
                      size="lg"
                      icon={<MonitorUp className="h-4 w-4" />}
                      onClick={onStartScreenShare}
                    >
                      Share Screen
                    </Button>
                    <Button
                      variant="outline"
                      size="lg"
                      className="border-white/20 bg-white/5 text-white hover:bg-white/10"
                      icon={<ImagePlus className="h-4 w-4" />}
                      onClick={onTriggerSnapshotUpload}
                    >
                      Screenshot
                    </Button>
                  </>
                )}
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
