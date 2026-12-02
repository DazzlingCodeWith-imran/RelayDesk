import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Download,
  Eye,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import { DesktopAppModal } from '../components/join/DesktopAppModal.tsx';
import { SixDigitCodeInput } from '../components/join/SixDigitCodeInput.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { PublicLayout } from '../layouts/PublicLayout.tsx';
import { api } from '../services/api.ts';

export function JoinPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setCustomerAuth } = useAuth();
  const { addToast } = useToast();

  const [sessionCode, setSessionCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [touched, setTouched] = useState({ code: false, name: false, terms: false });
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [desktopModalOpen, setDesktopModalOpen] = useState(false);

  useEffect(() => {
    const codeParam = searchParams.get('code')?.replace(/\D/g, '').slice(0, 6);
    if (codeParam) {
      setSessionCode(codeParam);
    }
  }, [searchParams]);

  const codeValid = /^\d{6}$/.test(sessionCode);
  const nameTrimmed = customerName.trim();
  const nameValid = nameTrimmed.length >= 2 && nameTrimmed.length <= 80;
  const formValid = codeValid && nameValid && acceptedTerms;

  const codeError =
    touched.code && !codeValid ? 'Please enter all 6 digits of your session code.' : undefined;
  const nameError =
    touched.name && !nameValid ? 'Please enter your name (at least 2 characters).' : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ code: true, name: true, terms: true });
    setServerError('');

    if (!formValid) return;

    setSubmitting(true);
    try {
      const response = await api.sessions.joinCustomer({
        sessionCode,
        customerName: nameTrimmed,
        acceptedTerms: true,
      });

      setCustomerAuth({
        token: response.token,
        participantId: response.participant.id,
        displayName: response.participant.displayName,
        session: response.session,
      });

      addToast({
        variant: 'success',
        title: 'Session verified',
        description: `Connected to support room ${response.session.sessionCode}.`,
      });

      navigate(`/session/${response.session.sessionCode}`);
    } catch (err: any) {
      setServerError(
        err?.message || 'Unable to verify session code. Please check the digits and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout onOpenDesktopModal={() => setDesktopModalOpen(true)}>
      {/* Subtle atmospheric backdrop */}
      <div className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 right-1/4 h-96 w-96 rounded-full bg-indigo-500/8 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-40 -left-24 h-80 w-80 rounded-full bg-violet-500/8 blur-3xl"
        />

        {/* Hero Split Section */}
        <section className="relative mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-6 lg:pt-14 lg:pb-24">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-10">
            {/* Primary Column: Value Proposition + Join Form */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <p className="text-xs font-semibold tracking-wide text-indigo-600">
                Encrypted Browser Remote Support
              </p>
              <h1
                className="mt-2 font-display font-bold tracking-tight text-slate-900 text-balance"
                style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.15rem)', lineHeight: 1.08 }}
              >
                Connect to your support engineer in seconds.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                Enter the 6-digit code shared by your specialist to start a live, view-only
                screen sharing session directly in your browser.
              </p>

              {/* Primary Join Card */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
              >
                <div className="space-y-5">
                  <SixDigitCodeInput
                    value={sessionCode}
                    onChange={(next) => {
                      setSessionCode(next);
                      setServerError('');
                    }}
                    error={codeError}
                    disabled={submitting}
                  />

                  <Input
                    label="Your Full Name"
                    placeholder="e.g., Arjun Mehta"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setServerError('');
                    }}
                    onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                    error={nameError}
                    leftIcon={<User className="h-4 w-4" />}
                    disabled={submitting}
                    autoComplete="name"
                    required
                  />

                  <div className="space-y-1.5">
                    <label className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 cursor-pointer transition-colors hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          setTouched((t) => ({ ...t, terms: true }));
                        }}
                        disabled={submitting}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                      />
                      <span className="text-xs leading-relaxed text-slate-600">
                        I consent to sharing my selected screen with the assigned support
                        engineer. I understand this session is{' '}
                        <strong className="font-semibold text-slate-800">
                          view-only (no remote mouse or keyboard control)
                        </strong>{' '}
                        and I can stop sharing at any time.
                      </span>
                    </label>
                    {touched.terms && !acceptedTerms && (
                      <p role="alert" className="text-xs font-medium text-rose-600">
                        Please confirm consent to proceed.
                      </p>
                    )}
                  </div>

                  {serverError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>{serverError}</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      loading={submitting}
                      disabled={!formValid || submitting}
                      icon={<ArrowRight className="h-4 w-4" />}
                      className="w-full sm:flex-1"
                    >
                      {submitting ? 'Verifying Session...' : 'Connect to Support'}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      icon={<Download className="h-4 w-4" />}
                      onClick={() => setDesktopModalOpen(true)}
                      className="w-full sm:w-auto"
                    >
                      Download Desktop App
                    </Button>
                  </div>
                </div>
              </form>
            </motion.div>

            {/* Right Column: Midnight Navy Architectural Illustration Showcase */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="flex lg:col-span-6"
            >
              <div className="relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1021] text-white shadow-xl">
                <div className="relative flex-1 min-h-[260px] sm:min-h-[340px]">
                  <img
                    src="/src/assets/images/hero_remote_support_1796195247606.jpg"
                    alt="Two connected workstation displays representing an encrypted peer-to-peer remote support bridge"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1021] via-[#0B1021]/30 to-transparent" />
                </div>

                <div className="relative z-10 border-t border-white/10 bg-[#0B1021] p-6 sm:p-8">
                  <h2 className="font-display text-lg font-semibold text-white">
                    Protected peer-to-peer architecture
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                    Your browser negotiates a direct encrypted media channel with your
                    engineer. Only the window or screen you explicitly pick is transmitted.
                  </p>

                  <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 text-xs text-slate-300 sm:grid-cols-3">
                    <div>
                      <p className="font-semibold text-white">DTLS / SRTP</p>
                      <p className="mt-0.5 text-slate-400">Encrypted media transport</p>
                    </div>
                    <div>
                      <p className="font-semibold text-white">Zero Install</p>
                      <p className="mt-0.5 text-slate-400">Runs inside browser sandbox</p>
                    </div>
                    <div>
                      <p className="font-semibold text-white">30-Min TTL</p>
                      <p className="mt-0.5 text-slate-400">Codes expire automatically</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>
      </div>

      {/* How it works — 3-step editorial sequence */}
      <section
        id="how-it-works"
        className="border-t border-slate-200 bg-white py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
              Three transparent steps from code to resolution
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
              Nothing runs in the background before or after your session.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-6">
              <span className="font-mono text-xs font-semibold text-indigo-600">01.</span>
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                Enter your 6-digit code
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Type or paste the unique single-use code provided by your support
                engineer. Expired or invalid codes are rejected immediately.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-6">
              <span className="font-mono text-xs font-semibold text-indigo-600">02.</span>
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                Approve browser permission
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Once inside the session room, choose whether to share a single browser
                tab, an application window, or your full screen.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-6">
              <span className="font-mono text-xs font-semibold text-indigo-600">03.</span>
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                Resolve & disconnect cleanly
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Walk through the issue together in real time. Click Stop Sharing or End
                Session at any second to terminate all media streams.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Privacy Architecture */}
      <section
        id="security"
        className="border-t border-slate-200 bg-[#F8FAFC] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
                Built around explicit consent and strict session isolation
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Every session code is cryptographically generated, scoped to a single
                customer connection, and audited for enterprise compliance.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  Explicit Browser Consent
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  RelayDesk never attempts silent capture. Your browser always displays its
                  native screen selection prompt before a single frame is shared.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <Eye className="h-5 w-5 text-indigo-600" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  View-Only Screen Sharing
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Engineers can view your shared window to guide you, without remote mouse
                  or keyboard takeover on your operating system.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <Lock className="h-5 w-5 text-indigo-600" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  Scoped Room Authorization
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Each connection issues a short-lived session token bound strictly to your
                  session ID, blocking unauthorized room listeners.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  No Background Video Storage
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Screen streams travel peer-to-peer over WebRTC and are never recorded or
                  saved on our servers without explicit consent.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <DesktopAppModal
        open={desktopModalOpen}
        onClose={() => setDesktopModalOpen(false)}
      />
    </PublicLayout>
  );
}
