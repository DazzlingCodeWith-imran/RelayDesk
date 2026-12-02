import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Plus } from 'lucide-react';
import { DashboardSidebar } from '../components/navigation/DashboardSidebar.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api, SessionRecord } from '../services/api.ts';

interface DashboardLayoutProps {
  title: string;
  breadcrumb?: string;
  children: React.ReactNode;
  onSessionCreated?: (session: SessionRecord) => void;
}

export function DashboardLayout({
  title,
  breadcrumb = 'Support Console',
  children,
  onSessionCreated,
}: DashboardLayoutProps) {
  const { engineer, engineerToken } = useAuth();
  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [customerExpectedName, setCustomerExpectedName] = useState('');
  const [issueCategory, setIssueCategory] = useState('Troubleshooting');
  const [ttlMinutes, setTtlMinutes] = useState(30);
  const [formError, setFormError] = useState('');

  if (!engineer || !engineerToken) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (formTitle.trim().length < 2) {
      setFormError('Please provide a short session title.');
      return;
    }

    setCreating(true);
    try {
      const res = await api.sessions.create({
        title: formTitle.trim(),
        customerExpectedName: customerExpectedName.trim(),
        issueCategory,
        ttlMinutes,
      });

      addToast({
        variant: 'success',
        title: `Session ${res.session.sessionCode} created`,
        description: 'Share this 6-digit code with your customer to begin.',
      });

      setCreateOpen(false);
      setFormTitle('');
      setCustomerExpectedName('');
      setIssueCategory('Troubleshooting');
      onSessionCreated?.(res.session);
      if (!onSessionCreated) {
        navigate(`/dashboard/sessions/${res.session.id}`);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Unable to create support session.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <DashboardSidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onOpenNewSession={() => setCreateOpen(true)}
      />

      <div className="lg:pl-64 flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation drawer"
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-500">
                {breadcrumb}
              </p>
              <h1 className="truncate font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {title}
              </h1>
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setCreateOpen(true)}
          >
            New Session
          </Button>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Support Session"
        description="Generates a unique, cryptographically random 6-digit code with automatic expiration."
      >
        <form onSubmit={handleCreateSession} className="space-y-4">
          <Input
            label="Session Title"
            placeholder="e.g., Invoice sync troubleshooting"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            required
          />

          <Input
            label="Expected Customer Name (optional)"
            placeholder="e.g., Priya Nair"
            value={customerExpectedName}
            onChange={(e) => setCustomerExpectedName(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="issue-category"
                className="block text-sm font-medium text-slate-800"
              >
                Category
              </label>
              <select
                id="issue-category"
                value={issueCategory}
                onChange={(e) => setIssueCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              >
                <option value="Troubleshooting">Troubleshooting</option>
                <option value="Onboarding">Onboarding</option>
                <option value="Billing & Account">Billing & Account</option>
                <option value="Configuration">Configuration</option>
                <option value="Security Review">Security Review</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="session-ttl"
                className="block text-sm font-medium text-slate-800"
              >
                Code Expiration
              </label>
              <select
                id="session-ttl"
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={120}>2 hours</option>
              </select>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={creating}>
              Generate 6-Digit Code
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
