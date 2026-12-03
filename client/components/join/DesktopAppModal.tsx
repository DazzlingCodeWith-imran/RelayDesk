import { CheckCircle2, Download, Laptop, MousePointer2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../ui/Button.tsx';
import { Modal } from '../ui/Modal.tsx';

interface DesktopAppModalProps {
  open: boolean;
  onClose: () => void;
}

export function DesktopAppModal({ open, onClose }: DesktopAppModalProps) {
  const [checkResult, setCheckResult] = useState<{
    webrtc: boolean;
    displayMedia: boolean;
    secureContext: boolean;
  } | null>(null);

  const runCompatibilityCheck = () => {
    setCheckResult({
      webrtc: typeof RTCPeerConnection !== 'undefined',
      displayMedia: typeof navigator.mediaDevices?.getDisplayMedia === 'function',
      secureContext: window.isSecureContext,
    });
  };

  const downloadDesktopAgentBundle = () => {
    const anchor = document.createElement('a');
    anchor.href = '/api/desktop-agent/download';
    anchor.download = 'relaydesk-desktop-agent.zip';
    anchor.click();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="RelayDesk Desktop Agent & Browser Mode"
      description="Download the Desktop Agent for full mouse & keyboard control, or continue in browser for instant view + guided pointer."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
          <div className="flex items-start gap-3">
            <Laptop className="mt-0.5 h-5 w-5 text-indigo-600 shrink-0" />
            <div className="space-y-1.5 text-sm">
              <p className="font-semibold text-slate-900">
                RelayDesk Desktop Agent (Full Remote Mouse &amp; Keyboard)
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                Needed when your support engineer must click or type directly inside
                desktop apps like Tally. Extract the downloaded bundle and run{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-slate-800 border border-slate-200">
                  npm install &amp;&amp; npm start
                </code>{' '}
                (or{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-slate-800 border border-slate-200">
                  npm run build:win
                </code>{' '}
                to build a standalone Windows <code className="font-mono">.exe</code>).
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start gap-3">
            <MousePointer2 className="mt-0.5 h-5 w-5 text-slate-600 shrink-0" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-slate-900">
                Instant Browser Mode (Zero Install)
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                No installation required. Your engineer sees your shared screen and guides
                you with a live laser pointer and screen highlights.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-600" />
              <span className="text-sm font-medium text-slate-900">
                Browser Readiness Verification
              </span>
            </div>
            <Button variant="outline" size="sm" onClick={runCompatibilityCheck}>
              Run Check
            </Button>
          </div>

          {checkResult && (
            <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3">
              <div className="flex items-center gap-1.5 text-slate-700">
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${checkResult.webrtc ? 'text-emerald-600' : 'text-rose-600'}`}
                />
                <span>WebRTC: {checkResult.webrtc ? 'Ready' : 'Blocked'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700">
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${checkResult.displayMedia ? 'text-emerald-600' : 'text-amber-600'}`}
                />
                <span>
                  {checkResult.displayMedia ? 'Screen API: Ready' : 'Mobile: Camera & Shot'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700">
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${checkResult.secureContext ? 'text-emerald-600' : 'text-amber-600'}`}
                />
                <span>HTTPS Context: {checkResult.secureContext ? 'Verified' : 'Local'}</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button
            variant="primary"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={downloadDesktopAgentBundle}
          >
            Download Desktop Agent (.zip)
          </Button>
          <Button variant="outline" size="sm" onClick={onClose}>
            Continue in Browser
          </Button>
        </div>
      </div>
    </Modal>
  );
}
