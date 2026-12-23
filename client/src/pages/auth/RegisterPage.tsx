import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  Hash,
  Lock,
  Mail,
  Phone,
  User as UserIcon,
} from 'lucide-react';
import { HologramCore } from '@/components/3d/HologramCore';
import { BrandMark, GlassCard } from '@/components/ui/BrandMark';
import { InputField } from '@/components/ui/InputField';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  checkPasswordStrength,
  extractApiErrorMessage,
  validateEmail,
} from '@/utils/validation';

export function RegisterPage() {
  const { registerStudent } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [semester, setSemester] = useState('1');
  const [section, setSection] = useState('A');
  const [batchYear, setBatchYear] = useState(String(new Date().getFullYear()));
  const [phone, setPhone] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});

  const strength = checkPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errors: Record<string, string | null> = {
      name: name.trim().length >= 2 ? null : 'Full name must be at least 2 characters.',
      email: validateEmail(email),
      password: strength.isValid
        ? null
        : 'Password must be 8+ chars with uppercase, lowercase, and a number.',
    };
    setFieldErrors(errors);

    if (Object.values(errors).some(Boolean)) return;

    setSubmitting(true);
    try {
      const user = await registerStudent({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        semester: Number(semester) || 1,
        section: section.trim().toUpperCase() || 'A',
        batchYear: Number(batchYear) || new Date().getFullYear(),
        phone: phone.trim() || undefined,
        rollNumber: rollNumber.trim() || undefined,
      });
      toast.success('Student account created', `Welcome to Smart Campus, ${user.name}!`);
      navigate('/portal', { replace: true });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Registration failed. Please check your details.');
      setFormError(msg);
      toast.error('Registration failed', msg);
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
          <Link to="/" className="btn-cyber-secondary px-4 py-2 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Campus
          </Link>
        </header>

        <main className="my-auto flex items-center justify-center py-8">
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0, y: 24, scale: 0.98 }}
            animate={reducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-lg"
          >
            <GlassCard className="p-7 sm:p-9">
              <div className="mb-6 space-y-2 text-center">
                <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-violet-300">
                  <GraduationCap className="h-3.5 w-3.5" />
                  Student-Only Registration
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Join Smart Campus
                </h1>
                <p className="text-xs text-slate-400 sm:text-sm">
                  Create your student profile. Admin & Faculty accounts are provisioned by Campus Administration.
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
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <InputField
                    label="Full Name"
                    name="name"
                    placeholder="Ananya Sharma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    error={fieldErrors.name}
                    icon={<UserIcon className="h-4 w-4" />}
                  />
                  <InputField
                    label="Campus Email"
                    name="email"
                    type="email"
                    placeholder="ananya@smartcampus.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={fieldErrors.email}
                    icon={<Mail className="h-4 w-4" />}
                  />
                </div>

                <div>
                  <InputField
                    label="Password"
                    name="password"
                    isPassword
                    autoComplete="new-password"
                    placeholder="Min 8 chars, upper, lower & number"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    error={fieldErrors.password}
                    icon={<Lock className="h-4 w-4" />}
                  />
                  {password.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1 rounded-full transition-colors ${
                              strength.score >= step
                                ? strength.score === 4
                                  ? 'bg-emerald-400'
                                  : 'bg-cyan-400'
                                : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="font-mono text-[11px] text-slate-400">
                        {strength.isValid
                          ? 'Strong password ready'
                          : 'Include 8+ chars, uppercase, lowercase, and a number'}
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="semester"
                      className="block font-display text-xs font-medium uppercase tracking-[0.12em] text-slate-300"
                    >
                      Semester
                    </label>
                    <select
                      id="semester"
                      value={semester}
                      onChange={(e) => setSemester(e.target.value)}
                      className="cyber-input"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s}>
                          Sem {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <InputField
                    label="Section"
                    name="section"
                    maxLength={5}
                    placeholder="A"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                  />

                  <InputField
                    label="Batch Year"
                    name="batchYear"
                    type="number"
                    min={2000}
                    max={2100}
                    value={batchYear}
                    onChange={(e) => setBatchYear(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <InputField
                    label="Roll No (Optional)"
                    name="rollNumber"
                    placeholder="Auto-generated if blank"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    icon={<Hash className="h-4 w-4" />}
                  />
                  <InputField
                    label="Phone (Optional)"
                    name="phone"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    icon={<Phone className="h-4 w-4" />}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-cyber-primary mt-2 w-full py-3.5"
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
                      Creating Student Account...
                    </>
                  ) : (
                    <>
                      Register as Student
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-800/80 pt-5 text-center text-xs text-slate-400">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-cyan-300 transition hover:text-cyan-200"
                >
                  Sign In
                </Link>
              </div>
            </GlassCard>
          </motion.div>
        </main>

        <footer className="text-center font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">
          SMART CAMPUS • Public Registration Locked to Student Role
        </footer>
      </div>
    </div>
  );
}
