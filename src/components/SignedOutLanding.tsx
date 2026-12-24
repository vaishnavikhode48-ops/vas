import { useState, type FormEvent } from 'react';
import {
  FileSpreadsheet,
  FolderOpen,
  Link2,
  Moon,
  ShieldCheck,
  Sun,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { ThemeMode } from '../lib/storage';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onConnectAppsScript: (url: string) => void;
  cachedCount: number;
  onViewOffline?: () => void;
}

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  notice,
  theme,
  onToggleTheme,
  onConnectAppsScript,
  cachedCount,
  onViewOffline,
}: SignedOutLandingProps) {
  const [showScriptForm, setShowScriptForm] = useState(false);
  const [scriptUrl, setScriptUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleScriptSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = scriptUrl.trim();
    if (!/^https:\/\/script\.google\.com\/.+/i.test(trimmed) && !/^https:\/\//i.test(trimmed)) {
      setUrlError('Enter a valid https:// Apps Script Web App URL.');
      return;
    }
    setUrlError(null);
    onConnectAppsScript(trimmed);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <header className="w-full border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            Digital Notice Board
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12 sm:py-16">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]">
              Every campus update in one clear board
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Connect your Google account to read, publish, pin, and organize college notices
              directly inside Google Sheets and attach official circulars from Google Drive.
            </p>

            {notice && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200"
              >
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                <span>{notice}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
              <GoogleSignInButton onClick={onSignIn} loading={isSigningIn} />
              {cachedCount > 0 && onViewOffline && (
                <button
                  type="button"
                  onClick={onViewOffline}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Read saved copy ({cachedCount})
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowScriptForm((prev) => !prev)}
                className="inline-flex items-center gap-2 min-h-[40px] text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                <span>Already deployed an Apps Script Web App?</span>
                {showScriptForm ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {showScriptForm && (
                <form onSubmit={handleScriptSubmit} className="mt-3 space-y-3 max-w-lg">
                  <label
                    htmlFor="apps-script-url-input"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Web App URL
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="apps-script-url-input"
                      type="url"
                      value={scriptUrl}
                      onChange={(e) => setScriptUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Connect
                    </button>
                  </div>
                  {urlError && (
                    <p className="text-sm text-red-600 dark:text-red-400">{urlError}</p>
                  )}
                </form>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 sm:p-8 space-y-6">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                What connecting unlocks
              </h2>

              <ul className="space-y-5">
                <li className="flex items-start gap-3.5">
                  <div className="mt-0.5 shrink-0 h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                    <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Google Sheets backend
                    </p>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Create a new <span className="font-mono text-xs">Notices</span> sheet or
                      connect your existing spreadsheet for instant live updates.
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3.5">
                  <div className="mt-0.5 shrink-0 h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                    <FolderOpen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Google Drive attachments
                    </p>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Browse existing spreadsheets and attach PDFs, timetables, or circulars straight
                      from your Drive.
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3.5">
                  <div className="mt-0.5 shrink-0 h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Safe confirmation controls
                    </p>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Every edit, pin change, or deletion asks for explicit confirmation. Access
                      tokens stay strictly in memory.
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
