import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  Compass,
  CreditCard,
  GraduationCap,
  Layers,
  Menu,
  MessageSquareWarning,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  CAMPUS_LANDMARKS,
  CampusScene,
  type LandmarkId,
} from '@/components/3d/CampusScene';
import { BrandMark, GlassCard } from '@/components/ui/BrandMark';
import { KineticHeading } from '@/components/ui/KineticText';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAuth } from '@/hooks/useAuth';

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Campus', href: '#campus' },
  { label: 'Features', href: '#features' },
];

const FEATURE_CARDS = [
  {
    icon: Users,
    title: 'Unified Role Portals',
    desc: 'Dedicated Admin, Faculty, and Student experiences backed by strict JWT + ownership enforcement.',
    accent: 'text-cyan-300 border-cyan-400/25',
  },
  {
    icon: CalendarDays,
    title: 'Clash-Free Timetables',
    desc: '3-way faculty, room, and section overlap detection with live weekly schedules.',
    accent: 'text-blue-300 border-blue-400/25',
  },
  {
    icon: Award,
    title: 'Exams & Auto Grading',
    desc: 'Schedule assessments, record marks, and publish official student transcripts securely.',
    accent: 'text-violet-300 border-violet-400/25',
  },
  {
    icon: CreditCard,
    title: 'Smart Fee Ledgers',
    desc: 'Real-time payment tracking, installment history, overdue detection & overpayment guards.',
    accent: 'text-sky-300 border-sky-400/25',
  },
  {
    icon: Sparkles,
    title: 'Events & Live RSVP',
    desc: 'Atomic capacity-protected campus event registrations, notices, and pinned announcements.',
    accent: 'text-fuchsia-300 border-fuchsia-400/25',
  },
  {
    icon: MessageSquareWarning,
    title: 'Tracked Helpdesk',
    desc: 'Ticketed student & faculty complaints with full status timelines from Pending to Resolved.',
    accent: 'text-emerald-300 border-emerald-400/25',
  },
];

export function LandingPage() {
  const reducedMotion = useReducedMotion();
  const { isAuthenticated, user } = useAuth();
  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkId | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const scrollProgressRef = useRef(0);
  const ambientGlowRef = useRef<HTMLDivElement>(null);
  const heroParallaxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      scrollProgressRef.current = Math.min(Math.max(window.scrollY / maxScroll, 0), 1);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (reducedMotion) return undefined;
    let rafId = 0;
    const onMove = (e: MouseEvent) => {
      const x = ((e.clientX / window.innerWidth) - 0.5) * 18;
      const y = ((e.clientY / window.innerHeight) - 0.5) * 14;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (ambientGlowRef.current) {
          ambientGlowRef.current.style.transform = `translate3d(${x * -0.6}px, ${y * -0.6}px, 0)`;
        }
        if (heroParallaxRef.current) {
          heroParallaxRef.current.style.transform = `translate3d(${x * 0.45}px, ${y * 0.45}px, 0)`;
        }
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
    };
  }, [reducedMotion]);

  const activeLandmark =
    CAMPUS_LANDMARKS.find((item) => item.id === selectedLandmark) || null;

  const scrollToSection = (href: string) => {
    setMobileMenuOpen(false);
    const el = document.querySelector(href);
    el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <div className="relative min-h-screen bg-obsidian text-slate-100">
      {/* Fixed Background 3D Campus Environment (z-index: 0, never remounted on scroll/mousemove) */}
      <div className="fixed inset-0 z-0">
        <CampusScene
          selectedLandmark={selectedLandmark}
          onSelectLandmark={setSelectedLandmark}
          reducedMotion={reducedMotion}
          scrollProgressRef={scrollProgressRef}
        />
        {/* Multi-plane ambient parallax glow */}
        <div
          ref={ambientGlowRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(34,211,238,0.12),transparent_40%),radial-gradient(circle_at_85%_75%,rgba(168,85,247,0.14),transparent_42%)] will-change-transform"
        />
        {/* Readability vignette */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-obsidian/70 via-obsidian/20 to-obsidian/90" />
      </div>

      {/* Floating Glassmorphic Navigation Bar (z-index: 50) */}
      <header className="fixed inset-x-0 top-4 z-50 px-4 sm:px-8">
        <div className="glass-panel mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 py-3 sm:px-6">
          <a href="#home" onClick={(e) => { e.preventDefault(); scrollToSection('#home'); }}>
            <BrandMark />
          </a>

          <nav className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(link.href);
                }}
                className="font-display text-xs font-medium uppercase tracking-[0.16em] text-slate-300 transition hover:text-cyan-300"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {isAuthenticated ? (
              <Link to="/portal" className="btn-cyber-primary px-4 py-2 text-xs">
                Open {user?.role?.toUpperCase()} Portal
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-cyber-secondary px-4 py-2 text-xs">
                  Login
                </Link>
                <Link to="/register" className="btn-cyber-primary px-4 py-2 text-xs">
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-xl border border-slate-700/60 bg-navy-900/70 p-2 text-slate-200 md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="glass-panel mx-auto mt-2 max-w-6xl rounded-2xl p-4 md:hidden"
            >
              <div className="flex flex-col gap-3">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(link.href);
                    }}
                    className="rounded-xl px-3 py-2 font-display text-sm text-slate-200 hover:bg-cyan-400/10"
                  >
                    {link.label}
                  </a>
                ))}
                <div className="mt-2 flex gap-2 border-t border-slate-800 pt-3">
                  <Link to="/login" className="btn-cyber-secondary flex-1 py-2.5 text-xs">
                    Login
                  </Link>
                  <Link to="/register" className="btn-cyber-primary flex-1 py-2.5 text-xs">
                    Get Started
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Scrollable Foreground Spatial Layers (z-index: 20, pointer-events-none on empty canvas gaps) */}
      <main className="pointer-events-none relative z-20">
        {/* HERO SECTION */}
        <section
          id="home"
          className="mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 pb-10 pt-28 sm:px-8"
        >
          <div
            ref={heroParallaxRef}
            className="pointer-events-auto my-auto max-w-2xl will-change-transform"
          >
            <motion.div
              initial={reducedMotion ? undefined : { opacity: 0, y: 14 }}
              animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-navy-900/70 px-4 py-1.5 backdrop-blur-md"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
              <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-cyan-200">
                Interactive 3D Digital University
              </span>
            </motion.div>

            <KineticHeading
              text="SMART CAMPUS"
              reducedMotion={reducedMotion}
              className="font-display text-5xl font-bold tracking-tight sm:text-7xl"
              charClassName="text-gradient-cyber"
            />

            <motion.p
              initial={reducedMotion ? undefined : { opacity: 0, y: 16 }}
              animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.35 }}
              className="mt-4 font-display text-xl font-medium tracking-wide text-slate-200 sm:text-2xl"
            >
              Your Campus. Your Future. Connected.
            </motion.p>

            <motion.p
              initial={reducedMotion ? undefined : { opacity: 0, y: 16 }}
              animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.48 }}
              className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300/90 sm:text-base"
            >
              Navigate a real-time 3D university ecosystem uniting academic records, clash-free timetables, live attendance, exam results, fee ledgers, and campus events.
            </motion.p>

            <motion.div
              initial={reducedMotion ? undefined : { opacity: 0, y: 16 }}
              animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.6 }}
              className="mt-8 flex flex-wrap items-center gap-3.5"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedLandmark('spire');
                  scrollToSection('#campus');
                }}
                className="btn-cyber-primary"
              >
                <Compass className="h-4 w-4" />
                Explore Campus
              </button>

              <Link to="/login" className="btn-cyber-secondary">
                <GraduationCap className="h-4 w-4" />
                Student Login
              </Link>

              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/15 px-5 py-3 font-display text-sm font-semibold text-violet-200 backdrop-blur-md transition hover:border-violet-300 hover:bg-violet-500/25"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </motion.div>
          </div>

          {/* Interactive 3D Campus Dock */}
          <div className="pointer-events-auto mt-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {CAMPUS_LANDMARKS.map((landmark) => {
                const isActive = selectedLandmark === landmark.id;
                return (
                  <button
                    key={landmark.id}
                    type="button"
                    onClick={() => setSelectedLandmark(isActive ? null : landmark.id)}
                    className={`rounded-xl border px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider backdrop-blur-md transition ${
                      isActive
                        ? 'border-cyan-400 bg-cyan-400/20 text-cyan-100 shadow-glow'
                        : 'border-slate-700/70 bg-navy-950/65 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
                    }`}
                  >
                    {landmark.name}
                  </button>
                );
              })}
            </div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">
              Drag to orbit • Scroll to zoom • Click any 3D building
            </p>
          </div>
        </section>

        {/* INTERACTIVE CAMPUS EXPLORER SECTION */}
        <section id="campus" className="pointer-events-auto mx-auto max-w-6xl px-4 py-20 sm:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <GlassCard className="p-6 sm:p-8">
                <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-cyan-300">
                  <Building2 className="h-4 w-4" />
                  Spatial Campus Explorer
                </div>
                <h2 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
                  Four Connected 3D Sectors
                </h2>
                <p className="mt-2 text-sm text-slate-300">
                  Click any structure in the 3D scene or select a sector below to focus the camera and inspect live capabilities.
                </p>

                <div className="mt-6 space-y-2.5">
                  {CAMPUS_LANDMARKS.map((loc) => {
                    const active = selectedLandmark === loc.id;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => setSelectedLandmark(active ? null : loc.id)}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                          active
                            ? 'border-cyan-400/70 bg-cyan-400/15'
                            : 'border-slate-800 bg-navy-950/60 hover:border-slate-600'
                        }`}
                      >
                        <div>
                          <p className="font-display text-sm font-semibold text-white">
                            {loc.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">{loc.subtitle}</p>
                        </div>
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: loc.accent, boxShadow: `0 0 12px ${loc.accent}` }}
                        />
                      </button>
                    );
                  })}
                </div>
              </GlassCard>
            </div>

            <div className="lg:col-span-7">
              <AnimatePresence mode="wait">
                {activeLandmark ? (
                  <motion.div
                    key={activeLandmark.id}
                    initial={{ opacity: 0, y: 16, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -12, scale: 0.97 }}
                    transition={{ duration: 0.25 }}
                  >
                    <GlassCard className="p-7 sm:p-9">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-cyan-300">
                            {activeLandmark.subtitle}
                          </span>
                          <h3 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                            {activeLandmark.name}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedLandmark(null)}
                          className="rounded-xl border border-slate-700/70 p-2 text-slate-400 hover:text-white"
                          aria-label="Reset camera focus"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
                        {activeLandmark.description}
                      </p>
                      <div className="mt-6 flex flex-wrap gap-3">
                        <Link to="/login" className="btn-cyber-primary px-5 py-2.5 text-xs">
                          Enter Sector Portal
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setSelectedLandmark(null)}
                          className="btn-cyber-secondary px-5 py-2.5 text-xs"
                        >
                          Reset Orbital View
                        </button>
                      </div>
                    </GlassCard>
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="glass-panel-subtle rounded-3xl p-7 text-center sm:p-10"
                  >
                    <Layers className="mx-auto h-8 w-8 text-cyan-300" />
                    <h3 className="mt-3 font-display text-lg font-semibold text-white">
                      Select any 3D Campus Building
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                      Click the Academic Block, Innovation Lab, Digital Library, or Auditorium in the 3D scene to fly the camera and inspect its services.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* ABOUT SECTION */}
        <section id="about" className="pointer-events-auto mx-auto max-w-6xl px-4 py-16 sm:px-8">
          <GlassCard className="p-8 sm:p-10">
            <div className="grid gap-8 md:grid-cols-3">
              <div className="md:col-span-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-violet-300">
                  Architecture & Security
                </span>
                <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                  Built on a Hardened MongoDB Atlas + JWT Core
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                  Every interaction on Smart Campus connects directly to a verified Express.js + Mongoose backend with custom rotating JWT tokens, bcrypt hashing, strict Zod validation, and role-level ownership enforcement.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 self-center">
                {[
                  { label: 'Core Modules', value: '14' },
                  { label: 'Atlas Tests', value: '42/42' },
                  { label: 'Role Portals', value: '3' },
                  { label: '3D Sectors', value: '4' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-slate-800 bg-navy-950/70 p-4 text-center"
                  >
                    <p className="font-display text-2xl font-bold text-cyan-300">{stat.value}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </GlassCard>
        </section>

        {/* FEATURES SECTION */}
        <section id="features" className="pointer-events-auto mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-8">
          <div className="mb-10 text-center">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-cyan-300">
              Platform Capabilities
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Everything Campus Operations Demand
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.title}
                  initial={reducedMotion ? undefined : { opacity: 0, y: 18 }}
                  whileInView={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.05 }}
                >
                  <GlassCard className="h-full p-6 transition hover:-translate-y-1 hover:border-cyan-400/45">
                    <div
                      className={`inline-flex rounded-xl border bg-navy-950/70 p-2.5 ${card.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-lg font-semibold text-white">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{card.desc}</p>
                  </GlassCard>
                </motion.div>
              );
            })}
          </div>
        </section>

        <footer className="pointer-events-auto border-t border-slate-800/70 bg-obsidian/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-slate-400 sm:flex-row sm:px-8">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              <span>SMART CAMPUS — College Management & Student Services Portal</span>
            </div>
            <div className="flex items-center gap-5 font-mono text-[11px]">
              <Link to="/login" className="hover:text-cyan-300">
                Portal Login
              </Link>
              <Link to="/register" className="hover:text-cyan-300">
                Student Registration
              </Link>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <BookOpen className="h-3.5 w-3.5" />
                MERN + R3F
              </span>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
