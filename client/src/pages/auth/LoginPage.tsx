import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { HologramCore } from '@/components/3d/HologramCore';
import { BrandMark, GlassCard } from '@/components/ui/BrandMark';
import { InputField } from '@/components/ui/InputField';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { extractApiErrorMessage, validateEmail } from '@/utils/validation';

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotion();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberSession, setRememberSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string | null; password?: string | null }>({});

  const fromPath = (location.state as { from?: string } | null)?.from || '/portal';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const emailErr = validateEmail(email);
    const passwordErr = password ? null : 'Password is required.';
    setFieldErrors({ email: emailErr, password: passwordErr });
    if (emailErr || passwordErr) return;

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim().toLowerCase(), password });
      toast.success(`Welcome back, ${user.name}`, `Signed in as ${user.role.toUpperCase()}`);
      navigate(fromPath, { replace: true });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Invalid email or password.');
      setFormError(msg);
      toast.error('Sign in failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-obsidian text-slate-100">
      <HologramCore reducedMotion={reducedMotion} />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-obsidian/70 via-obsidian/35 to-obsidian/85" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-6 sm:px-8">
        <header className="flex items-center justify-between">
          <Link to="/" className="transition hover:opacity-90">
            <BrandMark />
          </Link>
          <Link
            to="/"
            className="btn-cyber-secondary px-4 py-2 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Campus
          </Link>
        </header>

        <main className="my-auto flex items-center justify-center py-8">
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0, y: 24, scale: 0.98 }}
            animate={reducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md"
          >
            <GlassCard className="p-7 sm:p-9">
              <div className="mb-6 space-y-2 text-center">
                <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-cyan-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Neural Campus Access
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Sign in to Portal
                </h1>
                <p className="text-sm text-slate-400">
                  Admin, Faculty & Student unified JWT authentication
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
                >
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <InputField
                  label="Campus Email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@smartcampus.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={fieldErrors.email}
                  icon={<Mail className="h-4 w-4" />}
                />

                <InputField
                  label="Password"
                  name="password"
                  isPassword
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={fieldErrors.password}
                  icon={<Lock className="h-4 w-4" />}
                />

                <div className="flex items-center justify-between pt-1 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={rememberSession}
                      onChange={(e) => setRememberSession(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-600 bg-navy-950 text-cyan-400 focus:ring-cyan-400/40"
                    />
                    Keep session active
                  </label>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-300/80">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    JWT + bcrypt
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-cyber-primary mt-2 w-full py-3.5"
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
                      Authenticating...
                    </>
                  ) : (
                    <>
                      Access Smart Campus
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-800/80 pt-5 text-center text-xs text-slate-400">
                New student on campus?{' '}
                <Link
                  to="/register"
                  className="font-semibold text-cyan-300 transition hover:text-cyan-200"
                >
                  Create Student Account
                </Link>
              </div>
            </GlassCard>
          </motion.div>
        </main>

        <footer className="text-center font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">
          SMART CAMPUS • Encrypted Role-Based Portal
        </footer>
      </div>
    </div>
  );
}
