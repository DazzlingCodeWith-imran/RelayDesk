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

  const downloadShortcutConfig = () => {
    const content = [
      'RelayDesk Browser Support Readiness Report',
      `Generated: ${new Date().toISOString()}`,
      `Join URL: ${window.location.origin}/join`,
      `WebRTC Support: ${typeof RTCPeerConnection !== 'undefined' ? 'Available' : 'Unavailable'}`,
      `Screen Capture API: ${typeof navigator.mediaDevices?.getDisplayMedia === 'function' ? 'Available' : 'Unavailable'}`,
      `Secure Context (HTTPS/Localhost): ${window.isSecureContext ? 'Yes' : 'No'}`,
      '',
      'Capabilities:',
      '- Browser Mode: Encrypted WebRTC Screen Sharing + Real-Time Guided Pointer & Annotations.',
      '- Note: Web browsers prohibit websites from directly controlling OS mouse/keyboard inside desktop apps like Tally.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'relaydesk-browser-readiness.txt';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="RelayDesk Browser & Desktop Support"
      description="Zero-install browser sessions with live guided pointer are ready immediately."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start gap-3">
            <MousePointer2 className="mt-0.5 h-5 w-5 text-indigo-600 shrink-0" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-slate-900">
                Browser Screen Share + Live Guided Pointer (Active Now)
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                Your browser connects immediately over encrypted WebRTC without installing
                software. Engineers can point, click-highlight, and draw directly over your
                shared screen (such as Tally) so you know exact steps to take.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-start gap-3">
            <Laptop className="mt-0.5 h-5 w-5 text-slate-500 shrink-0" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-slate-900">
                About Direct OS Mouse & Keyboard Control
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                For your security, web browsers sandbox all websites and block remote mouse
                or keyboard injection into desktop applications like Tally. Direct OS
                control requires a signed native Windows/macOS desktop client.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-600" />
              <span className="text-sm font-medium text-slate-900">
                System Readiness Verification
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
                  className={`h-3.5 w-3.5 ${checkResult.displayMedia ? 'text-emerald-600' : 'text-rose-600'}`}
                />
                <span>Screen API: {checkResult.displayMedia ? 'Ready' : 'Unsupported'}</span>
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
            variant="outline"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={downloadShortcutConfig}
          >
            Download Readiness Report
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Continue in Browser
          </Button>
        </div>
      </div>
    </Modal>
  );
}
