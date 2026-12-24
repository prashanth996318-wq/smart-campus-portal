import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { aiService, type AIChatMessage } from '@/services/aiService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import { SafeMarkdownText } from '@/utils/safeMarkdown';

export function CampusAIAssistant() {
  const { user } = useAuth();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [activeMode, setActiveMode] = useState<'ai' | 'deterministic-fallback'>('deterministic-fallback');
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const listEndRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    setError(null);
    try {
      const res = await aiService.getHistory();
      setMessages(res.messages || []);
      setSuggestions(res.suggestions || []);
      if (res.activeMode) setActiveMode(res.activeMode);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Campus AI history.'));
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (open && user) {
      loadHistory();
    }
  }, [open, user, loadHistory]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    setError(null);
    if (!textOverride) setInput('');
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: text, mode: 'user', createdAt: new Date().toISOString() },
    ]);
    setSending(true);

    try {
      const res = await aiService.sendMessage(text);
      setMessages(res.messages);
      if (res.activeMode) setActiveMode(res.activeMode);
      if (res.suggestions?.length) setSuggestions(res.suggestions);
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Campus AI could not process that request.');
      setError(msg);
      toast.error('Campus AI error', msg);
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      const res = await aiService.clearHistory();
      setMessages(res.messages || []);
      if (res.activeMode) setActiveMode(res.activeMode);
      toast.info('Conversation cleared');
    } catch (err) {
      toast.error('Clear failed', extractApiErrorMessage(err));
    }
  };

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      toast.error('Copy failed');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend();
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
      <AnimatePresence>
        {open && (
          <motion.section
            aria-label="Campus AI Assistant"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="glass-panel mb-3 flex h-[72vh] max-h-[600px] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-cyan-400/35 sm:w-[410px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800/80 bg-navy-950/75 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-tr from-cyan-500/25 via-blue-500/20 to-violet-500/30">
                  <Bot className="h-5 w-5 text-cyan-300" />
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-obsidian" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold text-white">Campus AI</h2>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                    {user?.role} Context • {activeMode === 'ai' ? 'Gemini AI' : 'Campus Data Mode'} • Read-Only
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
                    title="Clear conversation"
                    aria-label="Clear conversation"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  aria-label="Close Campus AI"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs sm:text-sm">
              {loadingHistory ? (
                <p className="text-center font-mono text-xs text-slate-400">Loading history...</p>
              ) : messages.length === 0 ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-cyan-400/20 bg-navy-950/60 p-3.5 text-xs leading-relaxed text-slate-300">
                    <p className="font-display font-semibold text-cyan-200">
                      Hello {user?.name?.split(' ')[0]}!
                    </p>
                    <p className="mt-1">
                      Ask me anything about your authorized Smart Campus records—attendance, timetables, exams, fees, notices, events, or complaints.
                    </p>
                  </div>

                  {suggestions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        Suggested Questions
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => handleSend(s)}
                            className="rounded-xl border border-slate-700/80 bg-navy-950/70 px-2.5 py-1.5 text-left text-[11px] text-cyan-200 transition hover:border-cyan-400/60 hover:bg-cyan-400/10"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                messages.map((m, idx) => {
                  const isUser = m.role === 'user';
                  return (
                    <div
                      key={m._id || idx}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          isUser
                            ? 'bg-gradient-to-br from-cyan-500/25 to-blue-600/30 border border-cyan-400/40 text-slate-100'
                            : 'border border-slate-700/80 bg-navy-950/85 text-slate-200'
                        }`}
                      >
                        {isUser ? m.content : <SafeMarkdownText content={m.content} />}

                        {!isUser && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                            <span className="font-mono text-[10px] text-slate-400">
                              {m.mode === 'ai' ? 'Gemini AI' : 'Campus Data Mode'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(m.content, idx)}
                              className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200"
                            >
                              {copiedIdx === idx ? (
                                <>
                                  <Check className="h-3 w-3" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {!isUser && m.links && m.links.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {m.links.map((lnk) => (
                              <Link
                                key={lnk.path}
                                to={lnk.path}
                                onClick={() => setOpen(false)}
                                className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-200 hover:bg-violet-500/25"
                              >
                                {lnk.label}
                                <ArrowUpRight className="h-3 w-3" />
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-navy-950/80 px-3.5 py-2.5 text-xs text-cyan-300 w-fit">
                  <Sparkles className="h-3.5 w-3.5 animate-spin" />
                  <span>Analyzing campus records...</span>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-slate-800/80 bg-navy-950/80 p-3"
            >
              <input
                type="text"
                value={input}
                maxLength={800}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Campus AI..."
                className="cyber-input py-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="btn-cyber-primary shrink-0 rounded-xl p-2.5"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Minimize Campus AI' : 'Open Campus AI'}
        className="ml-auto flex items-center gap-2.5 rounded-2xl border border-cyan-400/50 bg-gradient-to-r from-navy-900/95 via-navy-800/95 to-indigo-950/95 px-4 py-3 font-display text-xs font-semibold text-cyan-100 shadow-glow backdrop-blur-xl transition hover:border-cyan-300"
      >
        <span className="relative flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-400/20 text-cyan-300">
          <Sparkles className="h-4 w-4 animate-pulse" />
        </span>
        <span>Campus AI</span>
      </motion.button>
    </div>
  );
}
