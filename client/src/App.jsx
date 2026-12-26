import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Facebook,
  Instagram,
  Link2,
  Loader2,
  Settings,
  Sparkles,
  X,
  XCircle,
  Zap,
} from 'lucide-react';

const DEFAULT_WEBHOOK_PLACEHOLDER =
  'http://localhost:5678/webhook-test/99bba07b-1c69-4137-8c05-5b892438e6f2';

function formatSyncTimestamp(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    const now = new Date();
    const isToday =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();

    const timeStr = date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (isToday) {
      return `Today at ${timeStr}`;
    }

    const dateStr = date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    return `${dateStr} at ${timeStr}`;
  } catch {
    return isoString;
  }
}

export default function App() {
  const [businessName, setBusinessName] = useState('');
  const [businessDescription, setBusinessDescription] = useState('');
  const [scheduleTime, setScheduleTime] = useState('09:00');
  const [channels, setChannels] = useState(['instagram']);
  const [facebookPageId, setFacebookPageId] = useState('');
  const [instagramBusinessAccountId, setInstagramBusinessAccountId] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [draftWebhookUrl, setDraftWebhookUrl] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [lastSync, setLastSync] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSavingContext, setIsSavingContext] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const addToast = (type, title, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const loadConfig = async () => {
    try {
      const res = await fetch('/api/config');
      if (!res.ok) throw new Error('Failed to load configuration');
      const data = await res.json();
      setBusinessName(data.businessName || '');
      setBusinessDescription(data.businessDescription || '');
      setScheduleTime(data.scheduleTime || '09:00');
      setChannels(
        Array.isArray(data.channels) ? data.channels : ['instagram']
      );
      setFacebookPageId(data.facebookPageId || '');
      setInstagramBusinessAccountId(data.instagramBusinessAccountId || '');
      setWebhookUrl(data.webhookUrl || '');
      setDraftWebhookUrl(data.webhookUrl || '');
      setIsActive(Boolean(data.isActive));
      setLastSync(data.lastSync || null);
    } catch (err) {
      addToast('error', 'Connection Error', err.message || 'Could not reach PulseFlow server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const toggleChannel = (target) => {
    setChannels((prev) =>
      prev.includes(target) ? prev.filter((c) => c !== target) : [...prev, target]
    );
  };

  const openSettings = () => {
    setDraftWebhookUrl(webhookUrl);
    setIsSettingsOpen(true);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: draftWebhookUrl }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save webhook settings');
      }
      setWebhookUrl(data.config.webhookUrl || '');
      setIsSettingsOpen(false);
      addToast('success', 'Settings Saved', 'n8n workflow webhook URL updated.');
    } catch (err) {
      addToast('error', 'Settings Error', err.message || 'Could not save settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSaveAndActivate = async (e) => {
    e.preventDefault();

    if (channels.length === 0) {
      addToast('error', 'Channel Required', 'Please select at least one posting channel.');
      return;
    }

    if (channels.includes('facebook') && !facebookPageId.trim()) {
      addToast('error', 'Missing Field', 'Facebook Page ID is required.');
      return;
    }

    if (channels.includes('instagram') && !instagramBusinessAccountId.trim()) {
      addToast('error', 'Missing Field', 'Instagram Business Account ID is required.');
      return;
    }

    setIsSavingContext(true);
    try {
      const res = await fetch('/api/save-and-activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          businessDescription,
          scheduleTime,
          channels,
          ...(channels.includes('facebook') ? { facebookPageId: facebookPageId.trim() } : {}),
          ...(channels.includes('instagram')
            ? { instagramBusinessAccountId: instagramBusinessAccountId.trim() }
            : {}),
        }),
      });
      const data = await res.json();

      if (data.config) {
        setIsActive(Boolean(data.config.isActive));
        setLastSync(data.config.lastSync || data.lastSync || null);
      } else if (data.lastSync) {
        setLastSync(data.lastSync);
      }

      if (!res.ok || !data.success) {
        addToast(
          'error',
          'Activation Failed',
          data.message || "n8n Webhook URL isn't set in Settings yet."
        );
        return;
      }

      addToast('success', 'Activated', 'Context saved & workflow activated!');
    } catch (err) {
      addToast('error', 'Execution Error', err.message || 'Failed to save and activate workflow.');
    } finally {
      setIsSavingContext(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#070B19] text-slate-100 overflow-x-hidden">
      {/* Ambient Radial Glow Blobs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 h-[520px] w-[520px] rounded-full bg-violet-600/20 blur-[140px]" />
        <div className="absolute top-1/3 -right-40 h-[480px] w-[480px] rounded-full bg-indigo-600/20 blur-[140px]" />
        <div className="absolute -bottom-48 left-1/3 h-[420px] w-[420px] rounded-full bg-purple-700/15 blur-[140px]" />
      </div>

      {/* Main Container */}
      <div className="relative z-10 mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Header */}
        <header className="mb-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-lg shadow-violet-600/30 ring-1 ring-white/20">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                PulseFlow Admin
              </h1>
              <p className="text-xs text-slate-400">AI Content Automation</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Subtle Green Status Pill */}
            <div
              className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition-all duration-300 ${
                isActive
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
                  : 'border-white/10 bg-slate-900/60 text-slate-400'
              }`}
            >
              <span className="relative flex h-2 w-2">
                {isActive && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isActive ? 'bg-emerald-400' : 'bg-slate-500'
                  }`}
                />
              </span>
              <span>{isActive ? `Active • Daily at ${scheduleTime}` : 'Paused'}</span>
            </div>

            {/* Settings Gear Button */}
            <button
              type="button"
              onClick={openSettings}
              aria-label="Open n8n Settings"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-slate-900/60 text-slate-300 backdrop-blur-md transition-all duration-200 hover:border-violet-400/40 hover:bg-slate-800/80 hover:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Single Centered Main Card (Max-width 600px) */}
        <main className="mx-auto w-full max-w-[600px]">
          {isLoading ? (
            <div className="flex h-80 items-center justify-center rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl">
              <div className="flex items-center gap-3 text-sm text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
                <span>Loading PulseFlow...</span>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSaveAndActivate}
              className="rounded-2xl border border-white/10 bg-slate-900/60 p-6 sm:p-8 shadow-2xl backdrop-blur-xl transition-all duration-300 hover:border-white/15"
            >
              <div className="mb-6 flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-white">Content Pipeline</h2>
                  <p className="text-xs text-slate-400">
                    Configure your brand context, schedule, and channels
                  </p>
                </div>
                <Sparkles className="h-4 w-4 text-violet-400/70" />
              </div>

              <div className="space-y-6">
                {/* 1. Business Name */}
                <div className="space-y-2">
                  <label
                    htmlFor="businessName"
                    className="block text-xs font-medium uppercase tracking-wider text-slate-300"
                  >
                    Business Name
                  </label>
                  <input
                    id="businessName"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g., NovaFit AI Coaching"
                    className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all duration-200 focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>

                {/* 2. Business Description */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="businessDescription"
                      className="block text-xs font-medium uppercase tracking-wider text-slate-300"
                    >
                      Business Description
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {businessDescription.length} chars
                    </span>
                  </div>
                  <textarea
                    id="businessDescription"
                    rows={5}
                    value={businessDescription}
                    onChange={(e) => setBusinessDescription(e.target.value)}
                    placeholder="Explain your business idea, core offerings, target audience, and key details..."
                    className="w-full resize-none rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm leading-relaxed text-white placeholder-slate-500 outline-none transition-all duration-200 focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/25 focus:shadow-[inset_0_0_24px_rgba(139,92,246,0.14)]"
                  />
                </div>

                {/* 3. Preferred Schedule Time */}
                <div className="space-y-2">
                  <label
                    htmlFor="scheduleTime"
                    className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-300"
                  >
                    <Clock className="h-3.5 w-3.5 text-violet-400" />
                    <span>Preferred Schedule Time</span>
                  </label>
                  <input
                    id="scheduleTime"
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2.5 text-sm font-medium text-white outline-none transition-all duration-200 focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>

                {/* 4. Posting Channel (Multi-select Facebook / Instagram) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="block text-xs font-medium uppercase tracking-wider text-slate-300">
                      Posting Channel
                    </span>
                    <span className="text-[11px] text-slate-500">Select one or both</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { id: 'facebook', label: 'Facebook', Icon: Facebook },
                      { id: 'instagram', label: 'Instagram', Icon: Instagram },
                    ].map(({ id, label, Icon }) => {
                      const selected = channels.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggleChannel(id)}
                          aria-pressed={selected}
                          className={`group relative flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium transition-all duration-200 ${
                            selected
                              ? 'border-violet-400/50 bg-gradient-to-r from-violet-600/25 to-indigo-600/25 text-white shadow-[0_0_20px_rgba(124,58,237,0.2)]'
                              : 'border-white/10 bg-slate-950/60 text-slate-400 hover:border-white/20 hover:text-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon
                              className={`h-4 w-4 ${
                                selected ? 'text-violet-300' : 'text-slate-500 group-hover:text-slate-300'
                              }`}
                            />
                            <span>{label}</span>
                          </span>
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full border transition-all ${
                              selected
                                ? 'border-violet-400 bg-violet-500 text-white'
                                : 'border-white/15 bg-transparent text-transparent'
                            }`}
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dynamic Social Media Account IDs */}
                {channels.includes('facebook') && (
                  <div className="space-y-2">
                    <label
                      htmlFor="facebookPageId"
                      className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-300"
                    >
                      <Facebook className="h-3.5 w-3.5 text-violet-400" />
                      <span>Facebook Page ID</span>
                      <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="facebookPageId"
                      type="text"
                      required
                      value={facebookPageId}
                      onChange={(e) => setFacebookPageId(e.target.value)}
                      placeholder="e.g., 102938475612345"
                      className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all duration-200 focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/25"
                    />
                  </div>
                )}

                {channels.includes('instagram') && (
                  <div className="space-y-2">
                    <label
                      htmlFor="instagramBusinessAccountId"
                      className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-300"
                    >
                      <Instagram className="h-3.5 w-3.5 text-violet-400" />
                      <span>Instagram Business Account ID</span>
                      <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="instagramBusinessAccountId"
                      type="text"
                      required
                      value={instagramBusinessAccountId}
                      onChange={(e) => setInstagramBusinessAccountId(e.target.value)}
                      placeholder="e.g., 17841400000000000"
                      className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all duration-200 focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/25"
                    />
                  </div>
                )}

                {/* 5. One Single Primary Gradient Button */}
                <button
                  type="submit"
                  disabled={isSavingContext}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 ring-1 ring-white/20 transition-all duration-200 hover:from-violet-500 hover:to-indigo-500 hover:shadow-violet-500/40 focus:outline-none focus:ring-2 focus:ring-violet-500/50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingContext ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Zap className="h-4 w-4" />
                  )}
                  <span>{isSavingContext ? 'Activating...' : 'Save Context'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Subtle Last Sync Status Line Underneath the Form */}
          {!isLoading && (
            <p className="mt-4 text-center text-xs text-slate-400">
              {lastSync ? (
                <>
                  Last workflow activation: {formatSyncTimestamp(lastSync.timestamp)} •{' '}
                  <span
                    className={
                      lastSync.status === 'Success' ? 'text-emerald-400' : 'text-rose-400'
                    }
                  >
                    {lastSync.status}
                  </span>
                </>
              ) : (
                'Last workflow activation: Not activated yet'
              )}
            </p>
          )}
        </main>
      </div>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setIsSettingsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900/85 p-6 shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/25">
                  <Link2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">n8n Settings</h3>
                  <p className="text-xs text-slate-400">Configure your local workflow webhook</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-5">
              <div className="space-y-2">
                <label
                  htmlFor="webhookUrl"
                  className="block text-xs font-medium uppercase tracking-wider text-slate-300"
                >
                  n8n Workflow Webhook URL
                </label>
                <input
                  id="webhookUrl"
                  type="url"
                  value={draftWebhookUrl}
                  onChange={(e) => setDraftWebhookUrl(e.target.value)}
                  placeholder={DEFAULT_WEBHOOK_PLACEHOLDER}
                  className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-none transition-all duration-200 focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 ring-1 ring-white/20 transition-all hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
                >
                  {isSavingSettings && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isSavingSettings ? 'Saving...' : 'Save Settings'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bottom-Right Toast Notifications */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
        {toasts.map((toast) => {
          const isSuccess = toast.type === 'success';
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-xl transition-all duration-300 ${
                isSuccess
                  ? 'border-emerald-500/30 bg-slate-900/90 text-slate-100'
                  : 'border-rose-500/30 bg-slate-900/90 text-slate-100'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <div className="flex-1 text-xs">
                <p className="font-semibold text-white">{toast.title}</p>
                <p className="mt-0.5 text-slate-300">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
