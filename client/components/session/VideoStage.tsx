import { useEffect, useRef } from 'react';
import { Monitor, MonitorUp, ShieldAlert, UserCheck } from 'lucide-react';
import { Button } from '../ui/Button.tsx';

interface VideoStageProps {
  role: 'customer' | 'engineer';
  remoteScreenStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  localCameraStream: MediaStream | null;
  remoteAudioStream: MediaStream | null;
  isWaitingForPeer: boolean;
  peerName?: string;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

export function VideoStage({
  role,
  remoteScreenStream,
  localScreenStream,
  localCameraStream,
  remoteAudioStream,
  isWaitingForPeer,
  peerName,
  onStartScreenShare,
  onStopScreenShare,
}: VideoStageProps) {
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const primaryStream = role === 'engineer' ? remoteScreenStream : localScreenStream || remoteScreenStream;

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

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#070B16]">
      <audio ref={audioRef} autoPlay playsInline />

      {/* Explicit screen-share-only disclosure */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1021] px-4 py-2 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
          <span>
            View-only screen sharing — remote mouse and keyboard control is not active.
          </span>
        </div>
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

      <div className="relative flex flex-1 items-center justify-center min-h-[340px] sm:min-h-[460px]">
        {primaryStream ? (
          <video
            ref={mainVideoRef}
            autoPlay
            playsInline
            muted={role === 'customer'}
            className="h-full max-h-[72vh] w-full object-contain bg-black"
          />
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
                ? 'Click "Share Screen" below and select the window or display you would like your engineer to view. Your browser will ask for explicit confirmation.'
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
