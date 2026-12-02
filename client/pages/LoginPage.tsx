import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock, Mail, Shield, User } from 'lucide-react';
import { BrandMark } from '../components/navigation/ResponsiveNavbar.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api } from '../services/api.ts';

export function LoginPage() {
  const { engineer, setEngineerAuth } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [canRecoverWithPasscode, setCanRecoverWithPasscode] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);

  const [name, setName] = useState('');
  const [title, setTitle] = useState('Lead Support Engineer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (engineer) {
      navigate('/dashboard', { replace: true });
      return;
    }

    let cancelled = false;
    api.auth
      .status()
      .then((res) => {
        if (!cancelled) {
          setNeedsBootstrap(res.needsBootstrap);
          setRequiresPasscode(res.requiresPasscodeOnBootstrap);
          setCanRecoverWithPasscode(res.canRecoverWithPasscode);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to reach authentication service. Please refresh.');
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, [engineer, navigate]);

  const isClaimMode = needsBootstrap || recoveryMode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (needsBootstrap) {
        const res = await api.auth.bootstrap({
          name: name.trim(),
          email: email.trim(),
          password,
          title: title.trim() || 'Lead Support Engineer',
          adminPasscode: requiresPasscode ? adminPasscode.trim() : undefined,
        });
        setEngineerAuth(res.token, res.user);
        addToast({
          variant: 'success',
          title: 'Support workspace initialized',
          description: `Signed in as ${res.user.name}.`,
        });
        navigate('/dashboard', { replace: true });
      } else if (recoveryMode) {
        const res = await api.auth.passcodeClaim({
          name: name.trim(),
          email: email.trim(),
          password,
          title: title.trim() || 'Lead Support Engineer',
          adminPasscode: adminPasscode.trim(),
        });
        setEngineerAuth(res.token, res.user);
        addToast({
          variant: 'success',
          title: 'Admin account configured',
          description: `Signed in as ${res.user.name}.`,
        });
        navigate('/dashboard', { replace: true });
      } else {
        const res = await api.auth.login({
          email: email.trim(),
          password,
        });
        setEngineerAuth(res.token, res.user);
        addToast({
          variant: 'success',
          title: 'Welcome back',
          description: `Signed in as ${res.user.name}.`,
        });
        navigate(fromPath, { replace: true });
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B1021]">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/join" className="whitespace-nowrap shrink-0">
          <BrandMark light />
        </Link>
        <Link
          to="/join"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Customer Join Page</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8">
          {checkingStatus ? (
            <div className="space-y-4">
              <LoadingSkeleton className="h-6 w-48" />
              <LoadingSkeleton className="h-4 w-64" />
              <LoadingSkeleton className="h-11 w-full" />
              <LoadingSkeleton className="h-11 w-full" />
              <LoadingSkeleton className="h-12 w-full" />
            </div>
          ) : (
            <>
              <div>
                <p className="text-xs font-semibold text-indigo-600">
                  {needsBootstrap
                    ? 'First-Run Organization Setup'
                    : recoveryMode
                      ? 'Organization Passcode Setup'
                      : 'Support Engineer Portal'}
                </p>
                <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900">
                  {isClaimMode
                    ? 'Claim administrator account'
                    : 'Sign in to RelayDesk'}
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  {isClaimMode
                    ? 'Create or update an administrator account using your organization setup passcode.'
                    : 'Access active support queues, generate 6-digit codes, and join customer sessions.'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {isClaimMode && (
                  <>
                    <Input
                      label="Full Name"
                      placeholder="e.g., Imran Alam"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      leftIcon={<User className="h-4 w-4" />}
                      required
                    />
                    <Input
                      label="Role / Title"
                      placeholder="Lead Support Engineer"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </>
                )}

                <Input
                  label="Work Email"
                  type="email"
                  placeholder="engineer@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  leftIcon={<Mail className="h-4 w-4" />}
                  autoComplete="email"
                  required
                />

                <Input
                  label="Password"
                  type="password"
                  placeholder={isClaimMode ? 'Minimum 8 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  leftIcon={<Lock className="h-4 w-4" />}
                  autoComplete={isClaimMode ? 'new-password' : 'current-password'}
                  minLength={isClaimMode ? 8 : 1}
                  required
                />

                {((needsBootstrap && requiresPasscode) || recoveryMode) && (
                  <Input
                    label="Organization Setup Passcode"
                    type="password"
                    placeholder="Configured ADMIN_SUPPORT_PASSCODE"
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    leftIcon={<Shield className="h-4 w-4" />}
                    required
                  />
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  {isClaimMode ? 'Create Admin Account & Continue' : 'Sign In'}
                </Button>
              </form>

              {!needsBootstrap && canRecoverWithPasscode && (
                <div className="mt-5 border-t border-slate-100 pt-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setRecoveryMode((prev) => !prev);
                    }}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                  >
                    {recoveryMode
                      ? 'Back to standard email & password sign in'
                      : 'First-time setup or forgot password? Claim with Organization Passcode'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
