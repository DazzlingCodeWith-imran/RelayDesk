import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Inbox,
  Timer,
  Users,
} from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { StatCardSkeleton } from '../components/ui/LoadingSkeleton.tsx';
import { ConfirmModal } from '../components/ui/Modal.tsx';
import { SessionCard } from '../components/ui/SessionCard.tsx';
import { StatusBadge } from '../components/ui/StatusBadge.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { api, SessionRecord, SessionStats } from '../services/api.ts';
import { createAuthenticatedSocket } from '../services/socket.ts';
import { formatDuration, formatRelativeTime } from '../utilities/format.ts';

export function DashboardOverviewPage() {
  const { engineerToken } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [waitingQueue, setWaitingQueue] = useState<SessionRecord[]>([]);
  const [recentSessions, setRecentSessions] = useState<SessionRecord[]>([]);
  const [endingTarget, setEndingTarget] = useState<SessionRecord | null>(null);
  const [endingLoading, setEndingLoading] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<SessionRecord | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [statsRes, listRes] = await Promise.all([
        api.sessions.stats(),
        api.sessions.list({ limit: 6 }),
      ]);
      setStats(statsRes.stats);
      setWaitingQueue(statsRes.waitingQueue);
      setRecentSessions(listRes.sessions);
      setError('');
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time dashboard updates via Socket.IO
  useEffect(() => {
    if (!engineerToken) return;
    const socket = createAuthenticatedSocket(engineerToken);

    socket.on('connect', () => {
      socket.emit('dashboard:subscribe');
    });

    socket.on('dashboard:update', (payload: { type?: string; customerName?: string; sessionCode?: string }) => {
      loadData();
      if (payload?.type === 'customer:waiting' && payload.customerName) {
        addToast({
          variant: 'info',
          title: `${payload.customerName} is waiting`,
          description: `Session code ${payload.sessionCode} is ready to join.`,
        });
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [engineerToken, loadData, addToast]);

  const handleConfirmEnd = async () => {
    if (!endingTarget) return;
    setEndingLoading(true);
    try {
      await api.sessions.end(endingTarget.id);
      addToast({
        variant: 'info',
        title: `Session ${endingTarget.sessionCode} ended`,
      });
      setEndingTarget(null);
      await loadData();
    } catch (err: any) {
      addToast({
        variant: 'error',
        title: 'Failed to end session',
        description: err?.message,
      });
    } finally {
      setEndingLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeletingLoading(true);
    try {
      await api.sessions.delete(deletingTarget.id);
      addToast({
        variant: 'info',
        title: `Session ${deletingTarget.sessionCode} deleted`,
      });
      setDeletingTarget(null);
      await loadData();
    } catch (err: any) {
      addToast({
        variant: 'error',
        title: 'Failed to delete session',
        description: err?.message,
      });
    } finally {
      setDeletingLoading(false);
    }
  };

  return (
    <DashboardLayout
      title="Support Overview"
      breadcrumb="Dashboard / Overview"
      onSessionCreated={() => loadData()}
    >
      <div className="space-y-8">
        {/* KPI Statistics */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
            <p className="font-medium">{error}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={loadData}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Waiting Customers</span>
                <Users className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                {stats?.waitingCustomers ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {stats?.waitingSessions ?? 0} open codes awaiting connection
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Active Sessions</span>
                <Activity className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                {stats?.activeSessions ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Live WebRTC rooms in progress
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Completed Sessions</span>
                <CheckCircle2 className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                {stats?.completedSessions ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {stats?.expiredSessions ?? 0} expired unjoined codes
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Average Duration</span>
                <Timer className="h-4 w-4 text-slate-500" />
              </div>
              <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                {formatDuration(stats?.averageDurationSeconds ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Across completed support calls
              </p>
            </div>
          </div>
        )}

        {/* Waiting Customers Queue */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Customers in Waiting Room
              </h2>
              <p className="text-xs text-slate-500">
                Customers who verified their 6-digit code and are waiting for an engineer
              </p>
            </div>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>

          {waitingQueue.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <Inbox className="h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No customers waiting right now
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create a new session and share the 6-digit code to invite a customer.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {waitingQueue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                        {item.sessionCode}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {item.customerName}
                      </span>
                      <StatusBadge status="waiting" />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.title} · {item.issueCategory} · Joined {formatRelativeTime(item.updatedAt)}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<ArrowRight className="h-3.5 w-3.5" />}
                    onClick={() => navigate(`/session/${item.sessionCode}`)}
                  >
                    Join Room
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent & Active Sessions */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Support Sessions
            </h2>
            <Link
              to="/dashboard/sessions"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all sessions
            </Link>
          </div>

          {!loading && recentSessions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-900">No support sessions yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Click &ldquo;New Session&rdquo; above to generate your first 6-digit support code.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {recentSessions.map((session) => (
                <SessionCard
                  key={session.id}
                  session={session}
                  onJoin={(s) => navigate(`/session/${s.sessionCode}`)}
                  onViewDetail={(s) => navigate(`/dashboard/sessions/${s.id}`)}
                  onEnd={(s) => setEndingTarget(s)}
                  onDelete={(s) => setDeletingTarget(s)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(endingTarget)}
        onClose={() => setEndingTarget(null)}
        onConfirm={handleConfirmEnd}
        title="End Support Session?"
        message={
          endingTarget
            ? `Are you sure you want to close session ${endingTarget.sessionCode} ("${endingTarget.title}")?`
            : ''
        }
        confirmLabel="End Session"
        loading={endingLoading}
      />

      <ConfirmModal
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Support Session?"
        message={
          deletingTarget
            ? `This will permanently delete session ${deletingTarget.sessionCode} ("${deletingTarget.title}") and its participant audit history.`
            : ''
        }
        confirmLabel="Delete Session"
        loading={deletingLoading}
      />
    </DashboardLayout>
  );
}
