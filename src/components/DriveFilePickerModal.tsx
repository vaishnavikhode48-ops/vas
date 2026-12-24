import { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  Presentation,
  File,
  Loader2,
  Search,
  X,
  AlertCircle,
} from 'lucide-react';
import type { DriveFileItem } from '../types/notice';
import { listAttachableFiles } from '../lib/sheetsApi';
import { formatShortDate, safeHttpsUrl } from '../lib/date';

interface DriveFilePickerModalProps {
  open: boolean;
  token: string;
  onPick: (url: string, name: string) => void;
  onAuthExpired: () => void;
  onClose: () => void;
}

function getFileIcon(mimeType: string) {
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) {
    return FileSpreadsheet;
  }
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) {
    return Presentation;
  }
  if (mimeType.startsWith('image/')) {
    return ImageIcon;
  }
  if (mimeType.includes('pdf') || mimeType.includes('document') || mimeType.includes('word')) {
    return FileText;
  }
  return File;
}

function getFileKind(mimeType: string): string {
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.includes('google-apps.document')) return 'Google Doc';
  if (mimeType.includes('google-apps.spreadsheet')) return 'Google Sheet';
  if (mimeType.includes('google-apps.presentation')) return 'Google Slides';
  if (mimeType.startsWith('image/')) return 'Image';
  return 'File';
}

export function DriveFilePickerModal({
  open,
  token,
  onPick,
  onAuthExpired,
  onClose,
}: DriveFilePickerModalProps) {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = useCallback(
    async (query: string) => {
      setLoading(true);
      setError(null);
      try {
        const list = await listAttachableFiles(token, query);
        setFiles(list);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AuthExpiredError') {
          onAuthExpired();
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load files from Google Drive.');
      } finally {
        setLoading(false);
      }
    },
    [token, onAuthExpired]
  );

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      void loadFiles(search);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open, search, loadFiles]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-picker-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="drive-picker-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Attach from Google Drive
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Make sure sharing is enabled on the file so students can open it.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Drive picker"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 pb-3 shrink-0">
          <div className="relative">
            <Search
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PDFs, Docs, circulars..."
              aria-label="Search files in Google Drive"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          {error && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2.5 p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>Loading Drive files...</span>
            </div>
          ) : files.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching files found in your Google Drive.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {files.map((file) => {
                const Icon = getFileIcon(file.mimeType);
                const validUrl =
                  safeHttpsUrl(file.webViewLink || '') ||
                  `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/view`;
                return (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => onPick(validUrl, file.name)}
                      className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <div className="h-9 w-9 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span>{getFileKind(file.mimeType)}</span>
                          {file.modifiedTime && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {formatShortDate(file.modifiedTime)}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-blue-700 dark:text-blue-400 shrink-0">
                        Attach
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
