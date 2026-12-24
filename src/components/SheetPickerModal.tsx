import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  X,
  Check,
  AlertCircle,
  Link2,
} from 'lucide-react';
import type { DriveFileItem, SheetConfig } from '../types/notice';
import {
  createNoticeSpreadsheet,
  ensureNoticesTab,
  extractSpreadsheetId,
  listSpreadsheets,
} from '../lib/sheetsApi';
import { formatShortDate } from '../lib/date';

interface SheetPickerModalProps {
  open: boolean;
  token: string;
  currentConfig: SheetConfig | null;
  onSelect: (config: SheetConfig) => void;
  onAuthExpired: () => void;
  onClose?: () => void;
  canClose: boolean;
}

export function SheetPickerModal({
  open,
  token,
  currentConfig,
  onSelect,
  onAuthExpired,
  onClose,
  canClose,
}: SheetPickerModalProps) {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newSheetTitle, setNewSheetTitle] = useState('Digital Notice Board');
  const [pasteUrl, setPasteUrl] = useState('');

  const loadFiles = useCallback(
    async (query: string) => {
      setLoading(true);
      setError(null);
      try {
        const list = await listSpreadsheets(token, query);
        setFiles(list);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AuthExpiredError') {
          onAuthExpired();
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load spreadsheets from Drive.');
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
    if (!open || !canClose || !onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !actionBusy) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, canClose, onClose, actionBusy]);

  if (!open) return null;

  const handleChooseSpreadsheet = async (spreadsheetId: string) => {
    setActionBusy(true);
    setError(null);
    try {
      const info = await ensureNoticesTab(token, spreadsheetId);
      onSelect({
        spreadsheetId: info.spreadsheetId,
        spreadsheetTitle: info.title,
        sheetName: info.sheetName,
        sheetId: info.sheetId,
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AuthExpiredError') {
        onAuthExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not connect this spreadsheet.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setActionBusy(true);
    setError(null);
    try {
      const created = await createNoticeSpreadsheet(token, newSheetTitle);
      onSelect({
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.title,
        sheetName: created.sheetName,
        sheetId: created.sheetId,
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AuthExpiredError') {
        onAuthExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not create spreadsheet.');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePasteConnect = async (e: FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(pasteUrl);
    if (!id) {
      setError('Paste a valid Google Sheets URL or spreadsheet ID.');
      return;
    }
    await handleChooseSpreadsheet(id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-picker-title"
      onClick={() => {
        if (canClose && onClose && !actionBusy) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2
              id="sheet-picker-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Choose your Notices spreadsheet
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Create a new sheet or pick an existing spreadsheet from Google Drive.
            </p>
          </div>
          {canClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={actionBusy}
              aria-label="Close spreadsheet picker"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200"
            >
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Create new spreadsheet */}
          <form onSubmit={handleCreate} className="space-y-2.5">
            <label
              htmlFor="new-sheet-title"
              className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Create a new spreadsheet
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="new-sheet-title"
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                placeholder="Digital Notice Board"
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={actionBusy}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {actionBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Create sheet</span>
              </button>
            </div>
          </form>

          {/* Browse existing spreadsheets */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Or open an existing Google Sheet
              </h3>
            </div>
            <div className="relative">
              <Search
                className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search spreadsheets in Drive..."
                aria-label="Search spreadsheets in Google Drive"
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Loading your spreadsheets...</span>
              </div>
            ) : files.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No spreadsheets found in your Google Drive matching that search.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {files.map((file) => {
                  const isActive = currentConfig?.spreadsheetId === file.id;
                  return (
                    <li key={file.id}>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleChooseSpreadsheet(file.id)}
                        className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <div className="h-9 w-9 shrink-0 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                          <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {file.name}
                          </p>
                          {file.modifiedTime && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Updated {formatShortDate(file.modifiedTime)}
                            </p>
                          )}
                        </div>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 shrink-0">
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Connected</span>
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Paste URL/ID fallback */}
          <form
            onSubmit={handlePasteConnect}
            className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          >
            <label
              htmlFor="paste-sheet-url"
              className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              <Link2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Or paste a Google Sheet URL / ID</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="paste-sheet-url"
                type="text"
                value={pasteUrl}
                onChange={(e) => setPasteUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={actionBusy}
                className="min-h-[44px] px-5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                Connect
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
