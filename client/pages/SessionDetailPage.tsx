import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Clock, Copy, History, Trash2, Users } from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.tsx';
import { ConfirmModal } from '../components/ui/Modal.tsx';
import { StatusBadge } from '../components/ui/StatusBadge.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { useExpirationCountdown } from '../hooks/useCountdown.ts';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { api, AuditLogRecord, ParticipantRecord, SessionRecord } from '../services/api.ts';
import { formatDateTime, formatDuration } from '../utilities/format.ts';

export function SessionDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isOpen = session?.status === 'waiting' || session?.status === 'active';
  const countdown = useExpirationCountdown(isOpen ? session?.expiresAt : null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.sessions.detail(id);
      setSession(res.session);
      setParticipants(res.participants);
      setAuditLogs(res.auditLogs);
      setError('');
    } catch (err: any) {
      setError(err?.message || 'Unable to load session details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleCopy = async () => {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(session.sessionCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleEnd = async () => {
    if (!session) return;
    setEnding(true);
    try {
      await api.sessions.end(session.id);
      addToast({ variant: 'info', title: `Session ${session.sessionCode} closed` });
      setConfirmEnd(false);
      await loadDetail();
    } catch (err: any) {
      addToast({ variant: 'error', title: 'Error', description: err?.message });
    } finally {
      setEnding(false);
    }
  };

  const handleDelete = async () => {
    if (!session) return;
    setDeleting(true);
    try {
      await api.sessions.delete(session.id);
      addToast({ variant: 'info', title: `Session ${session.sessionCode} deleted` });
      navigate('/dashboard/sessions', { replace: true });
    } catch (err: any) {
      addToast({ variant: 'error', title: 'Error', description: err?.message });
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout
      title={session ? session.title : 'Session Details'}
      breadcrumb="Dashboard / Sessions / Details"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/dashboard/sessions"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sessions</span>
          </Link>

          {session && (
            <div className="flex items-center gap-2.5">
              {isOpen ? (
                <>
                  <Button variant="outline" size="sm" onClick={() => setConfirmEnd(true)}>
                    End Session
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<ArrowRight className="h-4 w-4" />}
                    onClick={() => navigate(`/session/${session.sessionCode}`)}
                  >
                    Join Support Room
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                  onClick={() => setConfirmDelete(true)}
                  className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  Delete Session
                </Button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div className="space-y-4">
            <LoadingSkeleton className="h-36 w-full" />
            <LoadingSkeleton className="h-48 w-full" />
          </div>
        ) : error || !session ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
            {error || 'Session not found.'}
          </div>
        ) : (
          <>
            {/* Summary Panel */}
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      {session.title}
                    </h2>
                    <StatusBadge status={session.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {session.issueCategory} · Created {formatDateTime(session.createdAt)} ·
                    Session ID {session.sessionUid.slice(0, 12)}
                  </p>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">
                      6-Digit Code
                    </span>
                    <span className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900 tabular-nums">
                      {session.sessionCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-slate-500">Customer</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {session.customerName || session.customerExpectedName || 'Not joined yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Assigned Engineer</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {session.assignedEngineer?.name || session.createdBy?.name || 'Unassigned'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Duration</p>
                  <p className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
                    {formatDuration(session.durationSeconds)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Expiration</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 font-mono font-medium text-slate-900 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {isOpen
                      ? countdown.expired
                        ? 'Expired'
                        : countdown.label
                      : formatDateTime(session.endedAt || session.expiresAt)}
                  </p>
                </div>
              </div>
            </section>

            {/* Participants & Audit Trail */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Users className="h-4 w-4 text-indigo-600" />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Participants ({participants.length})
                  </h3>
                </div>
                {participants.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">
                    No participants have connected to this session yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {participants.map((p) => (
                      <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-900">{p.displayName}</p>
                          <p className="text-xs text-slate-500 capitalize">
                            {p.role} · Joined {formatDateTime(p.joinedAt)}
                          </p>
                        </div>
                        <StatusBadge status={p.connectionState} />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <History className="h-4 w-4 text-indigo-600" />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Session Audit Trail
                  </h3>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">No events recorded.</p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {log.action.replace(/_/g, ' ')}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">{log.details}</p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        onConfirm={handleEnd}
        title="End Support Session?"
        message="This will immediately close the session room and invalidate the 6-digit code."
        confirmLabel="End Session"
        loading={ending}
      />

      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title="Delete Support Session?"
        message="This will permanently delete this session record, participants, and audit timeline."
        confirmLabel="Delete Session"
        loading={deleting}
      />
    </DashboardLayout>
  );
}
