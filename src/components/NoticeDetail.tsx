import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Pin,
  Share2,
  Trash2,
} from 'lucide-react';
import type { Notice } from '../types/notice';
import { formatShortDate, isNoticeExpired, isNoticeNew, safeHttpsUrl } from '../lib/date';

interface NoticeDetailProps {
  notice: Notice;
  onClose: () => void;
  variant: 'panel' | 'modal';
  canManage?: boolean;
  onEdit?: (notice: Notice) => void;
  onTogglePin?: (notice: Notice) => void;
  onDelete?: (notice: Notice) => void;
}

export function NoticeDetail({
  notice,
  onClose,
  variant,
  canManage = false,
  onEdit,
  onTogglePin,
  onDelete,
}: NoticeDetailProps) {
  const [copiedState, setCopiedState] = useState<'none' | 'link' | 'text'>('none');

  useEffect(() => {
    setCopiedState('none');
  }, [notice.id]);

  useEffect(() => {
    if (variant !== 'modal') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [variant, onClose]);

  const isUrgent = notice.category === 'Urgent';
  const isNew = isNoticeNew(notice.createdAt);
  const expired = isNoticeExpired(notice.expiry);
  const validLink = safeHttpsUrl(notice.link);

  const shareUrl = (() => {
    const base = window.location.href.split('#')[0];
    return `${base}#notice/${encodeURIComponent(notice.id)}`;
  })();

  const shareText = [
    notice.title,
    notice.department ? `Department: ${notice.department}` : '',
    `Category: ${notice.category}`,
    notice.expiry ? `Valid until: ${formatShortDate(notice.expiry)}` : '',
    '',
    notice.body,
    validLink ? `\nLink: ${validLink}` : '',
  ]
    .filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '')
    .join('\n');

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: notice.title,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${notice.title}\n\n${shareText}\n\n${shareUrl}`);
      setCopiedState('text');
      window.setTimeout(() => setCopiedState('none'), 2500);
    } catch {
      // Ignore clipboard failure.
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedState('link');
      window.setTimeout(() => setCopiedState('none'), 2500);
    } catch {
      // Ignore clipboard failure.
    }
  };

  const content = (
    <div className="flex flex-col h-full">
      {/* Header bar */}
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] -ml-2 px-2.5 inline-flex items-center gap-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{variant === 'modal' ? 'Back to notices' : 'Close'}</span>
        </button>

        <div className="flex items-center gap-2">
          {notice.pinned && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
              <Pin className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Pinned</span>
            </span>
          )}
          {isNew && !expired && (
            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 text-xs font-semibold">
              New
            </span>
          )}
          {expired && (
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-xs font-semibold">
              Expired
            </span>
          )}
        </div>
      </div>

      {/* Scrollable notice prose */}
      <article className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
            {isUrgent ? (
              <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Urgent</span>
              </span>
            ) : (
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {notice.category}
              </span>
            )}
            {notice.department && (
              <>
                <span aria-hidden="true">·</span>
                <span>{notice.department}</span>
              </>
            )}
            {notice.createdAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs tabular-nums">
                  Posted {formatShortDate(notice.createdAt)}
                </span>
              </>
            )}
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
            {notice.title}
          </h2>

          {notice.expiry && (
            <div className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 pt-1">
              <Calendar className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                {expired ? 'Expired on ' : 'Valid until '}
                <strong className="font-medium text-slate-900 dark:text-slate-100">
                  {formatShortDate(notice.expiry)}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-6">
          <div className="text-base text-slate-800 dark:text-slate-200 leading-[1.75] whitespace-pre-wrap break-words max-w-[68ch]">
            {notice.body}
          </div>
        </div>

        {/* Actions: Open attachment + Share + Copy Link */}
        <div className="pt-4 flex flex-col sm:flex-row flex-wrap gap-3">
          {validLink && (
            <a
              href={validLink}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Open link / attachment</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleShare()}
            className={`min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap cursor-pointer ${
              validLink
                ? 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                : 'bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white'
            }`}
          >
            {copiedState === 'text' ? (
              <>
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Copied to share</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Share notice</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedState === 'link' ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Link copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Copy link</span>
              </>
            )}
          </button>
        </div>

        {/* Optional admin quick actions */}
        {canManage && onEdit && onTogglePin && onDelete && (
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onEdit(notice)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => onTogglePin(notice)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Pin className="h-4 w-4" aria-hidden="true" />
              <span>{notice.pinned ? 'Unpin' : 'Pin'}</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(notice)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/70 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </article>
    </div>
  );

  if (variant === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={notice.title}
        onClick={onClose}
      >
        <div
          className="w-full max-w-2xl h-[92vh] sm:h-auto sm:max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden sticky top-20 max-h-[calc(100vh-6.5rem)] flex flex-col">
      {content}
    </div>
  );
}
