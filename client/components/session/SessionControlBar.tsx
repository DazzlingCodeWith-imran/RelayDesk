import {
  Camera,
  ImagePlus,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Wifi,
} from 'lucide-react';
import { ConnectionQuality } from '../../hooks/useWebRTC.ts';
import { cn } from '../../utilities/format.ts';

interface SessionControlBarProps {
  role: 'customer' | 'engineer';
  isScreenSharing: boolean;
  shareSourceMode: 'screen' | 'camera' | null;
  screenShareUnsupported: boolean;
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  isFullscreen: boolean;
  quality: ConnectionQuality;
  rttMs: number | null;
  durationFormatted: string;
  onStartScreenShare: () => void;
  onStartCameraShare: () => void;
  onFlipShareCamera: () => void;
  onStopScreenShare: () => void;
  onTriggerSnapshotUpload: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleFullscreen: () => void;
  onRequestEndSession: () => void;
}

const qualityLabels: Record<ConnectionQuality, { label: string; color: string }> = {
  standby: { label: 'Standby', color: 'text-slate-400' },
  excellent: { label: 'Excellent', color: 'text-emerald-400' },
  good: { label: 'Good', color: 'text-emerald-300' },
  fair: { label: 'Fair', color: 'text-amber-300' },
  poor: { label: 'Poor', color: 'text-rose-400' },
};

export function SessionControlBar({
  role,
  isScreenSharing,
  shareSourceMode,
  screenShareUnsupported,
  isMicEnabled,
  isCameraEnabled,
  isFullscreen,
  quality,
  rttMs,
  durationFormatted,
  onStartScreenShare,
  onStartCameraShare,
  onFlipShareCamera,
  onStopScreenShare,
  onTriggerSnapshotUpload,
  onToggleMic,
  onToggleCamera,
  onToggleFullscreen,
  onRequestEndSession,
}: SessionControlBarProps) {
  const q = qualityLabels[quality];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1021] px-4 py-3 text-slate-200">
      {/* Telemetry: Duration + WebRTC RTT quality */}
      <div className="flex items-center gap-4 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">Duration</span>
          <span className="font-mono font-semibold text-white tabular-nums">
            {durationFormatted}
          </span>
        </div>
        <span className="text-white/15" aria-hidden="true">
          |
        </span>
        <div className="flex items-center gap-1.5">
          <Wifi className={cn('h-3.5 w-3.5', q.color)} />
          <span className={cn('font-medium', q.color)}>
            {q.label}
            {rttMs !== null ? ` (${rttMs}ms)` : ''}
          </span>
        </div>
      </div>

      {/* Primary Media Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {role === 'customer' && (
          <>
            {isScreenSharing ? (
              <>
                <button
                  type="button"
                  onClick={onStopScreenShare}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <MonitorOff className="h-4 w-4" />
                  <span>{shareSourceMode === 'camera' ? 'Stop Camera' : 'Stop Share'}</span>
                </button>
                {shareSourceMode === 'camera' && (
                  <button
                    type="button"
                    onClick={onFlipShareCamera}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>Flip</span>
                  </button>
                )}
              </>
            ) : screenShareUnsupported ? (
              <button
                type="button"
                onClick={onStartCameraShare}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4338CA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4" />
                <span>Share Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartScreenShare}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4338CA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MonitorUp className="h-4 w-4" />
                <span>Share Screen</span>
              </button>
            )}

            <button
              type="button"
              onClick={onTriggerSnapshotUpload}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ImagePlus className="h-4 w-4 text-indigo-300" />
              <span>Screenshot</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onToggleMic}
          aria-pressed={isMicEnabled}
          aria-label={isMicEnabled ? 'Mute microphone' : 'Unmute microphone'}
          className={cn(
            'inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0',
            isMicEnabled
              ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-100'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          )}
        >
          {isMicEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          <span className="hidden sm:inline">{isMicEnabled ? 'Mic On' : 'Mic Off'}</span>
        </button>

        {!(role === 'customer' && shareSourceMode === 'camera') && (
          <button
            type="button"
            onClick={onToggleCamera}
            aria-pressed={isCameraEnabled}
            aria-label={isCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
            className={cn(
              'inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0',
              isCameraEnabled
                ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-100'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            )}
          >
            {isCameraEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            <span className="hidden sm:inline">{isCameraEnabled ? 'Cam On' : 'Cam Off'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap shrink-0"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          <span className="hidden md:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
        </button>

        <button
          type="button"
          onClick={onRequestEndSession}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer whitespace-nowrap shrink-0"
        >
          <PhoneOff className="h-4 w-4" />
          <span>End Session</span>
        </button>
      </div>
    </div>
  );
}
