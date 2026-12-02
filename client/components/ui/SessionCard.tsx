import { ArrowRight, Check, Copy, Clock, Eye, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useExpirationCountdown } from '../../hooks/useCountdown.ts';
import { SessionRecord } from '../../services/api.ts';
import { formatDuration, formatRelativeTime } from '../../utilities/format.ts';
import { Button } from './Button.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface SessionCardProps {
  session: SessionRecord;
  onJoin: (session: SessionRecord) => void;
  onViewDetail: (session: SessionRecord) => void;
  onEnd?: (session: SessionRecord) => void;
  onDelete?: (session: SessionRecord) => void;
}

export function SessionCard({
  session,
  onJoin,
  onViewDetail,
  onEnd,
  onDelete,
}: SessionCardProps) {
  const [copied, setCopied] = useState(false);
  const isOpen = session.status === 'waiting' || session.status === 'active';
  const countdown = useExpirationCountdown(isOpen ? session.expiresAt : null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(session.sessionCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback omitted intentionally
    }
  };

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-slate-900">
              {session.title}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {session.issueCategory} · Created {formatRelativeTime(session.createdAt)}
            </p>
          </div>
          <StatusBadge status={session.status} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
          <div>
            <span className="block text-[11px] font-medium text-slate-500">
              Session Code
            </span>
            <span className="font-mono text-lg font-semibold tracking-[0.18em] text-slate-900 tabular-nums">
              {session.sessionCode}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Customer:{' '}
            <strong className="font-medium text-slate-900">
              {session.customerName || session.customerExpectedName || 'Awaiting participant'}
            </strong>
          </span>
          {isOpen ? (
            <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {countdown.expired ? 'Expired' : `Expires in ${countdown.label}`}
            </span>
          ) : (
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Duration {formatDuration(session.durationSeconds)}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
        <Button
          variant="ghost"
          size="sm"
          icon={<Eye className="h-3.5 w-3.5" />}
          onClick={() => onViewDetail(session)}
        >
          Details
        </Button>

        <div className="flex items-center gap-2">
          {!isOpen && onDelete && (
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
              onClick={() => onDelete(session)}
              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            >
              Delete
            </Button>
          )}
          {isOpen && onEnd && (
            <Button variant="outline" size="sm" onClick={() => onEnd(session)}>
              End
            </Button>
          )}
          {isOpen && (
            <Button
              variant="primary"
              size="sm"
              icon={<ArrowRight className="h-3.5 w-3.5" />}
              onClick={() => onJoin(session)}
            >
              Join Session
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
