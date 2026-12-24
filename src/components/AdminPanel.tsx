import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  Loader2,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { DataMode, Notice, SheetConfig } from '../types/notice';
import { formatShortDate, isNoticeExpired } from '../lib/date';

type AdminFilter = 'all' | 'active' | 'pinned' | 'expired';

interface AdminPanelProps {
  mode: DataMode;
  sheetConfig: SheetConfig | null;
  notices: Notice[];
  loading: boolean;
  error: string | null;
  // Apps Script password state (in memory only!)
  appsScriptUnlocked: boolean;
  appsScriptAuthBusy: boolean;
  appsScriptAuthError: string | null;
  onUnlockAppsScript: (password: string) => void;
  onLockAppsScript: () => void;
  // Actions
  onRefresh: () => void;
  onOpenSheetPicker: () => void;
  onNewNotice: () => void;
  onEditNotice: (notice: Notice) => void;
  onTogglePin: (notice: Notice) => void;
  onDeleteNotice: (notice: Notice) => void;
  onPreviewNotice: (notice: Notice) => void;
}

export function AdminPanel({
  mode,
  sheetConfig,
  notices,
  loading,
  error,
  appsScriptUnlocked,
  appsScriptAuthBusy,
  appsScriptAuthError,
  onUnlockAppsScript,
  onLockAppsScript,
  onRefresh,
  onOpenSheetPicker,
  onNewNotice,
  onEditNotice,
  onTogglePin,
  onDeleteNotice,
  onPreviewNotice,
}: AdminPanelProps) {
  const [password, setPassword] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AdminFilter>('all');

  const counts = useMemo(() => {
    const expired = notices.filter((n) => isNoticeExpired(n.expiry)).length;
    const pinned = notices.filter((n) => n.pinned).length;
    return {
      total: notices.length,
      active: notices.length - expired,
      pinned,
      expired,
    };
  }, [notices]);

  const filteredNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notices.filter((n) => {
      const expired = isNoticeExpired(n.expiry);
      if (filter === 'active' && expired) return false;
      if (filter === 'expired' && !expired) return false;
      if (filter === 'pinned' && !n.pinned) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.department.toLowerCase().includes(q)
      );
    });
  }, [notices, search, filter]);

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    onUnlockAppsScript(password.trim());
    setPassword('');
  };

  if (mode === 'apps_script' && !appsScriptUnlocked) {
    return (
      <div className="max-w-md mx-auto py-12 px-1">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
          <div className="h-11 w-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Admin sign-in
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Enter your admin password to add, edit, pin, or delete notices. The password stays
              in memory only and is never saved to this device.
            </p>
          </div>

          {appsScriptAuthError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
              <span>{appsScriptAuthError}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password-input"
                className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Password
              </label>
              <input
                id="admin-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="off"
                placeholder="Enter admin password"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={appsScriptAuthBusy || !password.trim()}
              className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {appsScriptAuthBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Unlock admin panel</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & primary action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Manage notices
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'sheets' && sheetConfig
              ? `Connected to ${sheetConfig.spreadsheetTitle} · Tab: ${sheetConfig.sheetName}`
              : 'Viewing all notices, including expired entries.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'sheets' && sheetConfig && (
            <>
              <button
                type="button"
                onClick={onOpenSheetPicker}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>Switch sheet</span>
              </button>
              <a
                href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetConfig.spreadsheetId)}/edit`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Open sheet</span>
              </a>
            </>
          )}
          {mode === 'apps_script' && (
            <button
              type="button"
              onClick={onLockAppsScript}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Lock</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh notices"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNewNotice}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New notice</span>
          </button>
        </div>
      </div>

      {/* Live real counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Total notices', value: counts.total },
          { label: 'Active', value: counts.active },
          { label: 'Pinned', value: counts.pinned },
          { label: 'Expired', value: counts.expired },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {stat.label}
            </p>
            <p className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200"
        >
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
          <div className="flex-1">{error}</div>
          <button
            type="button"
            onClick={onRefresh}
            className="text-sm font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search & status filter */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search all notices..."
            aria-label="Search admin notices"
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 self-start sm:self-auto overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'pinned', label: 'Pinned' },
              { id: 'expired', label: 'Expired' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === item.id
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Notices list */}
      {loading && notices.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : filteredNotices.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 px-6 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {notices.length === 0 ? 'No notices yet' : 'No matching notices'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
            {notices.length === 0
              ? 'Publish your first college notice and it will appear right away on the board.'
              : 'Try clearing your search or switching the status filter.'}
          </p>
          {notices.length === 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onNewNotice}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create first notice</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {filteredNotices.map((notice) => {
            const expired = isNoticeExpired(notice.expiry);
            const isUrgent = notice.category === 'Urgent';
            return (
              <div
                key={notice.id}
                className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  expired ? 'bg-slate-50/70 dark:bg-slate-950/30' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPreviewNotice(notice)}
                  className="text-left min-w-0 flex-1 space-y-1.5 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {isUrgent ? (
                      <span className="text-red-700 dark:text-red-400 font-semibold">Urgent</span>
                    ) : (
                      <span className="text-slate-700 dark:text-slate-300">{notice.category}</span>
                    )}
                    {notice.department && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{notice.department}</span>
                      </>
                    )}
                    {notice.expiry && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {expired ? 'Expired' : 'Expires'} {formatShortDate(notice.expiry)}
                        </span>
                      </>
                    )}
                    {notice.pinned && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-blue-700 dark:text-blue-400 font-semibold inline-flex items-center gap-1">
                          <Pin className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Pinned</span>
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors leading-snug">
                    {notice.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-1">
                    {notice.body}
                  </p>
                </button>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onTogglePin(notice)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      notice.pinned
                        ? 'border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Pin className={`h-4 w-4 ${notice.pinned ? 'fill-current' : ''}`} aria-hidden="true" />
                    <span>{notice.pinned ? 'Unpin' : 'Pin'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditNotice(notice)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNotice(notice)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/70 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
