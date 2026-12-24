import { AlertCircle, ExternalLink, Pin } from 'lucide-react';
import type { Notice } from '../types/notice';
import { formatRelativeAge, formatShortDate, isNoticeExpired, isNoticeNew, safeHttpsUrl } from '../lib/date';

interface NoticeCardProps {
  notice: Notice;
  selected?: boolean;
  onSelect: (notice: Notice) => void;
  showExpiryState?: boolean;
}

export function NoticeCard({
  notice,
  selected = false,
  onSelect,
  showExpiryState = false,
}: NoticeCardProps) {
  const isUrgent = notice.category === 'Urgent';
  const isNew = isNoticeNew(notice.createdAt);
  const expired = showExpiryState && isNoticeExpired(notice.expiry);
  const hasLink = Boolean(safeHttpsUrl(notice.link));

  const borderClass = selected
    ? 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20 dark:ring-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20'
    : isUrgent
    ? 'border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 hover:border-red-300 dark:hover:border-red-800'
    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700';

  return (
    <button
      type="button"
      onClick={() => onSelect(notice)}
      aria-pressed={selected}
      className={`w-full text-left rounded-2xl border p-5 sm:p-6 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer flex flex-col gap-3 ${borderClass} ${
        expired ? 'opacity-70' : ''
      }`}
    >
      {/* Top quiet kicker line — zero pill sandwich */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          {isUrgent ? (
            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-semibold">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Urgent</span>
            </span>
          ) : (
            <span className="text-slate-700 dark:text-slate-300">{notice.category}</span>
          )}

          {notice.department && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[180px]">{notice.department}</span>
            </>
          )}

          {notice.createdAt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatRelativeAge(notice.createdAt)}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs font-semibold">
          {isNew && !expired && (
            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
              New
            </span>
          )}
          {expired && (
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Expired
            </span>
          )}
          {notice.pinned && (
            <span
              className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400"
              title="Pinned notice"
            >
              <Pin className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span className="sr-only">Pinned</span>
            </span>
          )}
        </div>
      </div>

      {/* Title & excerpt */}
      <div className="space-y-1.5">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
          {notice.title}
        </h3>
        <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
          {notice.body}
        </p>
      </div>

      {/* Subtle footer line */}
      {(notice.expiry || hasLink) && (
        <div className="pt-2 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          {notice.expiry ? (
            <span className="font-mono tabular-nums">
              {expired ? 'Expired' : 'Valid until'} {formatShortDate(notice.expiry)}
            </span>
          ) : (
            <span />
          )}
          {hasLink && (
            <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium shrink-0">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Attachment</span>
            </span>
          )}
        </div>
      )}
    </button>
  );
}
