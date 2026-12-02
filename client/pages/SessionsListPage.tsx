import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Copy, Eye, Search, Trash2 } from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { TableRowSkeleton } from '../components/ui/LoadingSkeleton.tsx';
import { ConfirmModal } from '../components/ui/Modal.tsx';
import { StatusBadge } from '../components/ui/StatusBadge.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { api, SessionRecord } from '../services/api.ts';
import { cn, formatDateTime, formatDuration } from '../utilities/format.ts';

const statusFilters = [
  { key: 'all', label: 'All' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'active', label: 'Active' },
  { key: 'ended', label: 'Completed' },
  { key: 'expired', label: 'Expired' },
];

export function SessionsListPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [endingTarget, setEndingTarget] = useState<SessionRecord | null>(null);
  const [endingLoading, setEndingLoading] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<SessionRecord | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.sessions.list({
        status,
        search: debouncedSearch,
        page,
        limit: 12,
      });
      setSessions(res.sessions);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } catch (err: any) {
      addToast({
        variant: 'error',
        title: 'Unable to load sessions',
        description: err?.message,
      });
    } finally {
      setLoading(false);
    }
  }, [status, debouncedSearch, page, addToast]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {}
  };

  const handleConfirmEnd = async () => {
    if (!endingTarget) return;
    setEndingLoading(true);
    try {
      await api.sessions.end(endingTarget.id);
      addToast({
        variant: 'info',
        title: `Session ${endingTarget.sessionCode} closed`,
      });
      setEndingTarget(null);
      await fetchSessions();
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
      await fetchSessions();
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
      title="Support Sessions"
      breadcrumb="Dashboard / Sessions"
      onSessionCreated={() => fetchSessions()}
    >
      <div className="space-y-5">
        {/* Search and Segmented Filter Controls */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, customer, title..."
              aria-label="Search sessions"
              className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50/50 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter sessions by status"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {statusFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={status === f.key}
                onClick={() => {
                  setStatus(f.key);
                  setPage(1);
                }}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                  status === f.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop Data Table + Mobile Cards */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Session & Category</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Duration</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <>
                    <TableRowSkeleton cols={7} />
                    <TableRowSkeleton cols={7} />
                    <TableRowSkeleton cols={7} />
                    <TableRowSkeleton cols={7} />
                  </>
                ) : sessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                      No sessions match your current filter.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => {
                    const isOpen = s.status === 'waiting' || s.status === 'active';
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                              {s.sessionCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(s.id, s.sessionCode)}
                              aria-label={`Copy code ${s.sessionCode}`}
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            >
                              {copiedId === s.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 max-w-[240px]">
                          <p className="truncate font-medium text-slate-900">{s.title}</p>
                          <p className="text-xs text-slate-500">{s.issueCategory}</p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {s.customerName || s.customerExpectedName || '—'}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={s.status} />
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {formatDuration(s.durationSeconds)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(s.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={<Eye className="h-3.5 w-3.5" />}
                              onClick={() => navigate(`/dashboard/sessions/${s.id}`)}
                            >
                              Details
                            </Button>
                            {!isOpen && (
                              <Button
                                variant="ghost"
                                size="sm"
                                icon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                                onClick={() => setDeletingTarget(s)}
                                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              >
                                Delete
                              </Button>
                            )}
                            {isOpen && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setEndingTarget(s)}
                                >
                                  End
                                </Button>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  icon={<ArrowRight className="h-3.5 w-3.5" />}
                                  onClick={() => navigate(`/session/${s.sessionCode}`)}
                                >
                                  Join
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-slate-100 md:hidden">
            {loading ? (
              <div className="p-4 text-center text-xs text-slate-500">Loading sessions...</div>
            ) : sessions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No sessions match your filter.
              </div>
            ) : (
              sessions.map((s) => {
                const isOpen = s.status === 'waiting' || s.status === 'active';
                return (
                  <div key={s.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                          {s.sessionCode}
                        </span>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">{s.title}</p>
                        <p className="text-xs text-slate-500">
                          {s.customerName || s.customerExpectedName || 'Awaiting customer'} ·{' '}
                          {formatDateTime(s.createdAt)}
                        </p>
                      </div>
                      <StatusBadge status={s.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/dashboard/sessions/${s.id}`)}
                      >
                        Details
                      </Button>
                      {!isOpen && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                          onClick={() => setDeletingTarget(s)}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          Delete
                        </Button>
                      )}
                      {isOpen && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEndingTarget(s)}
                          >
                            End
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => navigate(`/session/${s.sessionCode}`)}
                          >
                            Join Room
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(endingTarget)}
        onClose={() => setEndingTarget(null)}
        onConfirm={handleConfirmEnd}
        title="End Support Session?"
        message={
          endingTarget
            ? `Ending session ${endingTarget.sessionCode} will immediately disconnect active participants.`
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
            ? `Permanently delete session ${deletingTarget.sessionCode} ("${deletingTarget.title}") and its audit logs?`
            : ''
        }
        confirmLabel="Delete Session"
        loading={deletingLoading}
      />
    </DashboardLayout>
  );
}
