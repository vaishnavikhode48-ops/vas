import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FilterX,
  Loader2,
  LogOut,
  Moon,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Type,
  WifiOff,
  X,
  LayoutList,
  Shield,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CATEGORIES,
  type DataMode,
  type Notice,
  type NoticeCategory,
  type NoticeInput,
  type SheetConfig,
} from './types/notice';
import {
  filterActiveNotices,
  formatSyncTime,
  sortNotices,
} from './lib/date';
import {
  readCustomApiUrl,
  readOfflineNotices,
  readSheetConfig,
  readTextSize,
  readTheme,
  saveOfflineNotices,
  writeCustomApiUrl,
  writeSheetConfig,
  writeTextSize,
  writeTheme,
  type TextSizeMode,
  type ThemeMode,
} from './lib/storage';
import { clearAccessToken, googleSignIn, initAuth, logoutGoogle } from './lib/auth';
import {
  deleteNoticeFromSheet,
  fetchNoticesFromSheet,
  saveNoticeToSheet,
} from './lib/sheetsApi';
import {
  appsScriptAdminDelete,
  appsScriptAdminList,
  appsScriptAdminSave,
  appsScriptList,
} from './lib/appsScriptApi';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SheetPickerModal } from './components/SheetPickerModal';
import { DriveFilePickerModal } from './components/DriveFilePickerModal';
import { NoticeCard } from './components/NoticeCard';
import { NoticeDetail } from './components/NoticeDetail';
import { NoticeFormModal } from './components/NoticeFormModal';
import { AdminPanel } from './components/AdminPanel';
import { ConfirmModal } from './components/ConfirmModal';

type RouteView = 'list' | 'admin';

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'danger' | 'primary';
  action: () => Promise<void>;
}

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

function parseHash(): { view: RouteView; noticeId: string | null } {
  const hash = window.location.hash || '';
  if (hash === '#admin' || hash.startsWith('#admin/')) {
    return { view: 'admin', noticeId: null };
  }
  const noticeMatch = hash.match(/^#notice\/(.+)$/);
  if (noticeMatch?.[1]) {
    try {
      return { view: 'list', noticeId: decodeURIComponent(noticeMatch[1]) };
    } catch {
      return { view: 'list', noticeId: noticeMatch[1] };
    }
  }
  return { view: 'list', noticeId: null };
}

function useIsDesktopSplit(): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return matches;
}

const ENV_API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';

export default function App() {
  const isDesktopSplit = useIsDesktopSplit();

  // Preferences
  const [theme, setTheme] = useState<ThemeMode>(() => readTheme());
  const [textSize, setTextSize] = useState<TextSizeMode>(() => readTextSize());

  // Navigation
  const initialRoute = useMemo(() => parseHash(), []);
  const [view, setView] = useState<RouteView>(initialRoute.view);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(initialRoute.noticeId);

  // Mode: Apps Script (if VITE_API_URL or custom URL set) vs Google Sheets/Drive OAuth
  const [customApiUrl, setCustomApiUrl] = useState<string>(() => readCustomApiUrl());
  const activeApiUrl = ENV_API_URL || customApiUrl;
  const mode: DataMode = activeApiUrl ? 'apps_script' : 'sheets';

  // Google Auth state (in-memory access token)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Offline preview mode while signed out
  const [viewingOffline, setViewingOffline] = useState(false);

  // Sheet config (Google Sheets mode)
  const [sheetConfig, setSheetConfig] = useState<SheetConfig | null>(() => readSheetConfig());
  const [sheetPickerOpen, setSheetPickerOpen] = useState(false);

  // Notice data
  const [publicNotices, setPublicNotices] = useState<Notice[]>([]);
  const [adminNotices, setAdminNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [usingOfflineCopy, setUsingOfflineCopy] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | NoticeCategory>('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [pinnedOnly, setPinnedOnly] = useState(false);

  // Apps Script admin password — kept strictly in memory!
  const [adminPassword, setAdminPassword] = useState<string | null>(null);
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<Notice | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const drivePickCallbackRef = useRef<((url: string, name: string) => void) | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  // Apply theme & text size
  useEffect(() => {
    writeTheme(theme);
  }, [theme]);

  useEffect(() => {
    writeTextSize(textSize);
  }, [textSize]);

  // Listen for online/offline status
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Hash navigation sync
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash();
      setView(parsed.view);
      setSelectedNoticeId(parsed.noticeId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((nextView: RouteView, noticeId: string | null = null) => {
    setView(nextView);
    setSelectedNoticeId(noticeId);
    const nextHash =
      nextView === 'admin'
        ? '#admin'
        : noticeId
        ? `#notice/${encodeURIComponent(noticeId)}`
        : '#/';
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }, []);

  // Initialize Firebase Auth
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleAuthExpired = useCallback(() => {
    clearAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setSheetPickerOpen(false);
    setDrivePickerOpen(false);
    setFormOpen(false);
    setConfirmState(null);
    setAuthNotice('Your Google session expired. Please sign in again to continue.');
  }, []);

  const sourceKey =
    mode === 'apps_script'
      ? `script:${activeApiUrl}`
      : sheetConfig
      ? `sheet:${sheetConfig.spreadsheetId}:${sheetConfig.sheetName}`
      : 'none';

  // Fetch notices for Google Sheets mode
  const refreshSheetsNotices = useCallback(
    async (accessToken: string, config: SheetConfig) => {
      setLoading(true);
      setError(null);
      try {
        const all = await fetchNoticesFromSheet(
          accessToken,
          config.spreadsheetId,
          config.sheetName
        );
        const active = filterActiveNotices(all);
        setAdminNotices(all);
        setPublicNotices(active);
        setUsingOfflineCopy(false);
        const synced = saveOfflineNotices(active, `sheet:${config.spreadsheetId}:${config.sheetName}`);
        setLastSyncedAt(synced);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AuthExpiredError') {
          handleAuthExpired();
          return;
        }
        const message = err instanceof Error ? err.message : 'Could not load notices from Google Sheets.';
        setError(message);
        const cached = readOfflineNotices(`sheet:${config.spreadsheetId}:${config.sheetName}`);
        if (cached && cached.notices.length > 0) {
          setPublicNotices(sortNotices(cached.notices));
          setLastSyncedAt(cached.syncedAt);
          setUsingOfflineCopy(true);
        }
      } finally {
        setLoading(false);
      }
    },
    [handleAuthExpired]
  );

  // Fetch public notices for Apps Script mode
  const refreshAppsScriptPublic = useCallback(async (url: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await appsScriptList(url);
      setPublicNotices(list);
      setUsingOfflineCopy(false);
      const synced = saveOfflineNotices(list, `script:${url}`);
      setLastSyncedAt(synced);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not load notices.';
      setError(message);
      const cached = readOfflineNotices(`script:${url}`);
      if (cached && cached.notices.length > 0) {
        setPublicNotices(sortNotices(cached.notices));
        setLastSyncedAt(cached.syncedAt);
        setUsingOfflineCopy(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch admin notices for Apps Script mode
  const refreshAppsScriptAdmin = useCallback(async (url: string, key: string) => {
    setLoading(true);
    setError(null);
    try {
      const all = await appsScriptAdminList(url, key);
      setAdminNotices(all);
      const active = filterActiveNotices(all);
      setPublicNotices(active);
      setUsingOfflineCopy(false);
      const synced = saveOfflineNotices(active, `script:${url}`);
      setLastSyncedAt(synced);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not load admin notices.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Trigger initial load when ready
  useEffect(() => {
    if (mode === 'apps_script') {
      void refreshAppsScriptPublic(activeApiUrl);
    } else if (!needsAuth && token) {
      if (sheetConfig) {
        void refreshSheetsNotices(token, sheetConfig);
      } else {
        setSheetPickerOpen(true);
      }
    }
  }, [
    mode,
    activeApiUrl,
    needsAuth,
    token,
    sheetConfig,
    refreshAppsScriptPublic,
    refreshSheetsNotices,
  ]);

  const handleRefresh = useCallback(() => {
    if (mode === 'apps_script') {
      if (view === 'admin' && adminPassword) {
        void refreshAppsScriptAdmin(activeApiUrl, adminPassword);
      } else {
        void refreshAppsScriptPublic(activeApiUrl);
      }
    } else if (token && sheetConfig) {
      void refreshSheetsNotices(token, sheetConfig);
    }
  }, [
    mode,
    view,
    adminPassword,
    activeApiUrl,
    token,
    sheetConfig,
    refreshAppsScriptAdmin,
    refreshAppsScriptPublic,
    refreshSheetsNotices,
  ]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
      setViewingOffline(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'Sign-in was cancelled. Please try again when ready.'
          : err instanceof Error && err.message.includes('popup-blocked')
          ? 'Pop-up was blocked by your browser. Allow pop-ups and try again.'
          : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.';
      setAuthNotice(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    if (mode === 'apps_script' && customApiUrl && !ENV_API_URL) {
      writeCustomApiUrl('');
      setCustomApiUrl('');
      setAdminPassword(null);
      setPublicNotices([]);
      setAdminNotices([]);
      setError(null);
      setUsingOfflineCopy(false);
      return;
    }
    try {
      await logoutGoogle();
    } catch {
      clearAccessToken();
    }
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setViewingOffline(false);
    setPublicNotices([]);
    setAdminNotices([]);
    setError(null);
  };

  const handleConnectAppsScript = (url: string) => {
    writeCustomApiUrl(url);
    setCustomApiUrl(url);
    setViewingOffline(false);
    setError(null);
    setAdminPassword(null);
    setAdminAuthError(null);
    showToast('Connected to Apps Script Web App.');
  };

  const handleSelectSheet = (config: SheetConfig) => {
    writeSheetConfig(config);
    setSheetConfig(config);
    setSheetPickerOpen(false);
    setSelectedNoticeId(null);
    showToast(`Connected to "${config.spreadsheetTitle}"`);
  };

  // Offline copy check for signed-out screen
  const offlineBackup = useMemo(() => readOfflineNotices(), [publicNotices.length, needsAuth]);

  // Apps Script admin unlock
  const handleUnlockAppsScript = async (password: string) => {
    setAdminAuthBusy(true);
    setAdminAuthError(null);
    try {
      const all = await appsScriptAdminList(activeApiUrl, password);
      setAdminPassword(password);
      setAdminNotices(all);
      setPublicNotices(filterActiveNotices(all));
      setUsingOfflineCopy(false);
      setLastSyncedAt(saveOfflineNotices(filterActiveNotices(all), sourceKey));
    } catch (err: unknown) {
      setAdminAuthError(err instanceof Error ? err.message : 'Wrong password.');
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const handleLockAppsScript = () => {
    setAdminPassword(null);
    setAdminNotices([]);
    setAdminAuthError(null);
    showToast('Admin session locked.');
  };

  // CRUD actions wrapped in explicit confirmation modals
  const executeSave = async (item: NoticeInput) => {
    setConfirmBusy(true);
    setFormBusy(true);
    try {
      if (mode === 'sheets') {
        if (!token || !sheetConfig) {
          handleAuthExpired();
          return;
        }
        await saveNoticeToSheet(token, sheetConfig.spreadsheetId, sheetConfig.sheetName, item);
        await refreshSheetsNotices(token, sheetConfig);
      } else {
        if (!adminPassword) {
          throw new Error('Admin session locked. Please unlock again.');
        }
        await appsScriptAdminSave(activeApiUrl, adminPassword, item);
        await refreshAppsScriptAdmin(activeApiUrl, adminPassword);
      }
      setConfirmState(null);
      setFormOpen(false);
      setEditingNotice(null);
      showToast(item.id ? 'Notice updated.' : 'Notice published.');
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AuthExpiredError') {
        handleAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'Could not save notice.';
      showToast(msg, 'error');
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
      setFormBusy(false);
    }
  };

  const requestSaveNotice = (item: NoticeInput) => {
    const isEdit = Boolean(item.id);
    const targetLabel =
      mode === 'sheets' && sheetConfig
        ? `"${sheetConfig.spreadsheetTitle}" (${sheetConfig.sheetName} tab)`
        : 'your notice board';

    setConfirmState({
      title: isEdit ? 'Update this notice?' : 'Publish this notice?',
      description: isEdit
        ? `Save changes to "${item.title}" in ${targetLabel}?`
        : `Add "${item.title}" to ${targetLabel}?${
            item.pinned ? '\nIt will be pinned at the top of the board.' : ''
          }`,
      confirmLabel: isEdit ? 'Update notice' : 'Publish notice',
      variant: 'primary',
      action: () => executeSave(item),
    });
  };

  const requestTogglePin = (notice: Notice) => {
    const nextPinned = !notice.pinned;
    setConfirmState({
      title: nextPinned ? 'Pin this notice?' : 'Unpin this notice?',
      description: nextPinned
        ? `Pin "${notice.title}" to the top of the notice board?`
        : `Remove "${notice.title}" from the pinned top section?`,
      confirmLabel: nextPinned ? 'Pin notice' : 'Unpin notice',
      variant: 'primary',
      action: async () => {
        setConfirmBusy(true);
        try {
          const updated: NoticeInput = {
            id: notice.id,
            title: notice.title,
            body: notice.body,
            category: notice.category,
            department: notice.department,
            link: notice.link,
            expiry: notice.expiry,
            pinned: nextPinned,
            createdAt: notice.createdAt,
          };
          if (mode === 'sheets') {
            if (!token || !sheetConfig) {
              handleAuthExpired();
              return;
            }
            await saveNoticeToSheet(token, sheetConfig.spreadsheetId, sheetConfig.sheetName, updated);
            await refreshSheetsNotices(token, sheetConfig);
          } else {
            if (!adminPassword) throw new Error('Admin session locked.');
            await appsScriptAdminSave(activeApiUrl, adminPassword, updated);
            await refreshAppsScriptAdmin(activeApiUrl, adminPassword);
          }
          setConfirmState(null);
          showToast(nextPinned ? 'Notice pinned to top.' : 'Notice unpinned.');
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AuthExpiredError') {
            handleAuthExpired();
            return;
          }
          showToast(err instanceof Error ? err.message : 'Could not update pin status.', 'error');
          setConfirmState(null);
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const requestDeleteNotice = (notice: Notice) => {
    setConfirmState({
      title: 'Delete this notice?',
      description: `Permanently delete "${notice.title}"${
        mode === 'sheets' && sheetConfig
          ? ` from "${sheetConfig.spreadsheetTitle}"`
          : ''
      }? This action cannot be undone.`,
      confirmLabel: 'Delete notice',
      variant: 'danger',
      action: async () => {
        setConfirmBusy(true);
        try {
          if (mode === 'sheets') {
            if (!token || !sheetConfig) {
              handleAuthExpired();
              return;
            }
            await deleteNoticeFromSheet(
              token,
              sheetConfig.spreadsheetId,
              sheetConfig.sheetName,
              sheetConfig.sheetId,
              notice.id
            );
            await refreshSheetsNotices(token, sheetConfig);
          } else {
            if (!adminPassword) throw new Error('Admin session locked.');
            await appsScriptAdminDelete(activeApiUrl, adminPassword, notice.id);
            await refreshAppsScriptAdmin(activeApiUrl, adminPassword);
          }
          if (selectedNoticeId === notice.id) {
            setSelectedNoticeId(null);
            if (view === 'list') navigateTo('list', null);
          }
          setConfirmState(null);
          showToast('Notice deleted.');
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AuthExpiredError') {
            handleAuthExpired();
            return;
          }
          showToast(err instanceof Error ? err.message : 'Could not delete notice.', 'error');
          setConfirmState(null);
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  // Departments derived strictly from real loaded notices
  const allDepartments = useMemo(() => {
    const set = new Set<string>();
    const source = view === 'admin' ? adminNotices : publicNotices;
    for (const n of source) {
      const dept = n.department.trim();
      if (dept) set.add(dept);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [publicNotices, adminNotices, view]);

  // Filtered public notices
  const filteredPublicNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publicNotices.filter((n) => {
      if (categoryFilter !== 'All' && n.category !== categoryFilter) return false;
      if (departmentFilter !== 'All' && n.department.trim() !== departmentFilter) return false;
      if (pinnedOnly && !n.pinned) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.department.toLowerCase().includes(q)
      );
    });
  }, [publicNotices, search, categoryFilter, departmentFilter, pinnedOnly]);

  const selectedNotice = useMemo(() => {
    if (!selectedNoticeId) return null;
    const pool = view === 'admin' ? adminNotices : publicNotices;
    return pool.find((n) => n.id === selectedNoticeId) || null;
  }, [selectedNoticeId, view, adminNotices, publicNotices]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'All' ||
    departmentFilter !== 'All' ||
    pinnedOnly;

  const canManageCurrentMode =
    (mode === 'sheets' && !needsAuth && Boolean(token) && Boolean(sheetConfig)) ||
    (mode === 'apps_script' && Boolean(adminPassword));

  // Checking auth splash for Google Sheets mode
  if (mode === 'sheets' && isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  // Signed-out connect screen (unless user explicitly chose to read saved offline copy)
  if (mode === 'sheets' && needsAuth && !viewingOffline) {
    return (
      <SignedOutLanding
        onSignIn={() => void handleGoogleLogin()}
        isSigningIn={isLoggingIn}
        notice={authNotice}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onConnectAppsScript={handleConnectAppsScript}
        cachedCount={offlineBackup?.notices.length || 0}
        onViewOffline={() => {
          if (!offlineBackup) return;
          setPublicNotices(sortNotices(offlineBackup.notices));
          setLastSyncedAt(offlineBackup.syncedAt);
          setUsingOfflineCopy(true);
          setViewingOffline(true);
        }}
      />
    );
  }

  const handlePrimaryHeaderAction = () => {
    if (view === 'admin' && canManageCurrentMode) {
      setEditingNotice(null);
      setFormOpen(true);
      return;
    }
    if (canManageCurrentMode) {
      setEditingNotice(null);
      setFormOpen(true);
      return;
    }
    navigateTo('admin', null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones, single row, 64px */}
      <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('list', null);
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Digital Notice Board
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                setPinnedOnly(false);
                navigateTo('list', null);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                view === 'list' && !pinnedOnly
                  ? 'text-blue-700 dark:text-blue-400 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Notices
            </a>
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                setPinnedOnly(true);
                navigateTo('list', null);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                view === 'list' && pinnedOnly
                  ? 'text-blue-700 dark:text-blue-400 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Pinned
            </a>
            <a
              href="#admin"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('admin', null);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                view === 'admin'
                  ? 'text-blue-700 dark:text-blue-400 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Admin
            </a>
          </nav>

          <button
            type="button"
            onClick={viewingOffline ? () => setViewingOffline(false) : handlePrimaryHeaderAction}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {viewingOffline ? (
              <span>Sign in</span>
            ) : canManageCurrentMode ? (
              <>
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>New notice</span>
              </>
            ) : (
              <span>Admin</span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        {/* Compact Workspace Utility Bar (theme, text size, sync, sheet switcher, sign out) */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {mode === 'sheets' && sheetConfig ? (
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[240px]">
                {sheetConfig.spreadsheetTitle}
              </span>
            ) : viewingOffline ? (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                Saved offline copy
              </span>
            ) : (
              <span className="font-medium text-slate-800 dark:text-slate-200">
                College Announcements
              </span>
            )}

            {lastSyncedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs tabular-nums">
                  {usingOfflineCopy ? 'Cached' : 'Updated'} {formatSyncTime(lastSyncedAt)}
                </span>
              </>
            )}

            {user?.email && !viewingOffline && mode === 'sheets' && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline truncate max-w-[200px]">{user.email}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {mode === 'sheets' && !viewingOffline && token && (
              <button
                type="button"
                onClick={() => setSheetPickerOpen(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{sheetConfig ? 'Sheet' : 'Select sheet'}</span>
              </button>
            )}

            {!viewingOffline && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                aria-label="Refresh notices"
                title="Refresh notices"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setTextSize((prev) => (prev === 'large' ? 'normal' : 'large'))}
              aria-label={textSize === 'large' ? 'Use standard text size' : 'Use large readable text'}
              aria-pressed={textSize === 'large'}
              title={textSize === 'large' ? 'Standard text' : 'Large text'}
              className={`min-h-[40px] px-3 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                textSize === 'large'
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Type className="h-4 w-4" aria-hidden="true" />
              <span>{textSize === 'large' ? 'A+' : 'A'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {((mode === 'sheets' && !viewingOffline) || (mode === 'apps_script' && customApiUrl && !ENV_API_URL)) && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label={mode === 'sheets' ? 'Sign out' : 'Disconnect Apps Script URL'}
                title={mode === 'sheets' ? 'Sign out' : 'Disconnect'}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{mode === 'sheets' ? 'Sign out' : 'Disconnect'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Offline banner */}
        {(isOffline || usingOfflineCopy) && (
          <div
            role="status"
            className="mb-6 flex items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-900 dark:text-amber-200"
          >
            <div className="flex items-start gap-2.5">
              <WifiOff className="h-5 w-5 shrink-0 mt-0.5 sm:mt-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
              <span>
                {isOffline
                  ? 'You appear to be offline.'
                  : 'Showing your last saved notice list.'}
                {lastSyncedAt ? ` Last synced ${formatSyncTime(lastSyncedAt)}.` : ''}
              </span>
            </div>
            {!viewingOffline && (
              <button
                type="button"
                onClick={handleRefresh}
                className="text-sm font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* VIEW 1: NOTICE BOARD */}
        {view === 'list' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  {pinnedOnly ? 'Pinned notices' : 'Latest notices'}
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                  <span className="font-mono tabular-nums">{filteredPublicNotices.length}</span>{' '}
                  {filteredPublicNotices.length === 1 ? 'active notice' : 'active notices'}
                  {hasActiveFilters ? ' matching your filters' : ' · pinned shown first'}
                </p>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="h-5 w-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search notices by title, topic, or department..."
                    aria-label="Search notices"
                    className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {allDepartments.length > 0 && (
                  <select
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    aria-label="Filter by department"
                    className="min-h-[48px] sm:w-52 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                  >
                    <option value="All">All departments</option>
                    {allDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setPinnedOnly((prev) => !prev)}
                  aria-pressed={pinnedOnly}
                  className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    pinnedOnly
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Pin className={`h-4 w-4 ${pinnedOnly ? 'fill-current' : ''}`} aria-hidden="true" />
                  <span>Pinned only</span>
                </button>
              </div>

              {/* Interactive Category Filter Buttons */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {(['All', ...CATEGORIES] as const).map((cat) => {
                  const active = categoryFilter === cat;
                  const isUrgent = cat === 'Urgent';
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      aria-pressed={active}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                        active
                          ? isUrgent
                            ? 'bg-red-600 border-red-600 text-white'
                            : 'bg-slate-900 border-slate-900 text-white dark:bg-slate-100 dark:border-slate-100 dark:text-slate-900'
                          : isUrgent
                          ? 'border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCategoryFilter('All');
                      setDepartmentFilter('All');
                      setPinnedOnly(false);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl text-sm font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FilterX className="h-4 w-4" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {/* Error State */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200"
              >
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                <div className="flex-1">{error}</div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="text-sm font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Loading Skeletons */}
            {loading && publicNotices.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 animate-pulse"
                  >
                    <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-6 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="space-y-2 pt-1">
                      <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                      <div className="h-4 w-5/6 rounded bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  </div>
                ))}
              </div>
            ) : mode === 'sheets' && !sheetConfig && !viewingOffline ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-16 px-6 text-center space-y-4">
                <div className="h-12 w-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                  <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Connect a Google Sheet to get started
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  Create a fresh notice board spreadsheet or pick an existing sheet from your
                  Google Drive.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setSheetPickerOpen(true)}
                    className="min-h-[48px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                    <span>Choose spreadsheet</span>
                  </button>
                </div>
              </div>
            ) : filteredPublicNotices.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-16 px-6 text-center space-y-3">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  {hasActiveFilters ? 'No notices match those filters' : 'No active notices right now'}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  {hasActiveFilters
                    ? 'Try a different search term or reset your category and department filters.'
                    : 'Check back soon for new college announcements, or publish one from Admin.'}
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setCategoryFilter('All');
                        setDepartmentFilter('All');
                        setPinnedOnly(false);
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Clear filters
                    </button>
                  )}
                  {!hasActiveFilters && canManageCurrentMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNotice(null);
                        setFormOpen(true);
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Publish first notice</span>
                    </button>
                  )}
                </div>
              </div>
            ) : selectedNotice && isDesktopSplit ? (
              <div className="grid grid-cols-12 gap-6 items-start">
                <div className="col-span-5 space-y-3">
                  {filteredPublicNotices.map((notice) => (
                    <NoticeCard
                      key={notice.id}
                      notice={notice}
                      selected={selectedNotice.id === notice.id}
                      onSelect={(n) => navigateTo('list', n.id)}
                    />
                  ))}
                </div>
                <div className="col-span-7">
                  <NoticeDetail
                    notice={selectedNotice}
                    variant="panel"
                    onClose={() => navigateTo('list', null)}
                    canManage={canManageCurrentMode}
                    onEdit={(n) => {
                      setEditingNotice(n);
                      setFormOpen(true);
                    }}
                    onTogglePin={requestTogglePin}
                    onDelete={requestDeleteNotice}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredPublicNotices.map((notice) => (
                  <NoticeCard
                    key={notice.id}
                    notice={notice}
                    selected={selectedNotice?.id === notice.id}
                    onSelect={(n) => navigateTo('list', n.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: ADMIN */}
        {view === 'admin' && (
          <AdminPanel
            mode={mode}
            sheetConfig={sheetConfig}
            notices={adminNotices}
            loading={loading}
            error={error}
            appsScriptUnlocked={Boolean(adminPassword)}
            appsScriptAuthBusy={adminAuthBusy}
            appsScriptAuthError={adminAuthError}
            onUnlockAppsScript={(pw) => void handleUnlockAppsScript(pw)}
            onLockAppsScript={handleLockAppsScript}
            onRefresh={handleRefresh}
            onOpenSheetPicker={() => setSheetPickerOpen(true)}
            onNewNotice={() => {
              if (mode === 'sheets' && !sheetConfig) {
                setSheetPickerOpen(true);
                return;
              }
              setEditingNotice(null);
              setFormOpen(true);
            }}
            onEditNotice={(n) => {
              setEditingNotice(n);
              setFormOpen(true);
            }}
            onTogglePin={requestTogglePin}
            onDeleteNotice={requestDeleteNotice}
            onPreviewNotice={(n) => setSelectedNoticeId(n.id)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (56px height — stays under 15% mobile sticky cap with 64px header) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 pb-safe bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => {
            setPinnedOnly(false);
            navigateTo('list', null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            view === 'list' && !pinnedOnly
              ? 'text-blue-700 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <LayoutList className="h-5 w-5" aria-hidden="true" />
          <span>Notices</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setPinnedOnly(true);
            navigateTo('list', null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            view === 'list' && pinnedOnly
              ? 'text-blue-700 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Pin className={`h-5 w-5 ${view === 'list' && pinnedOnly ? 'fill-current' : ''}`} aria-hidden="true" />
          <span>Pinned</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('admin', null)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            view === 'admin'
              ? 'text-blue-700 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Shield className="h-5 w-5" aria-hidden="true" />
          <span>Admin</span>
        </button>
      </nav>

      {/* Notice Detail Modal (mobile / tablet / admin preview) */}
      {selectedNotice && (view === 'admin' || !isDesktopSplit) && (
        <NoticeDetail
          notice={selectedNotice}
          variant="modal"
          onClose={() => {
            if (view === 'admin') {
              setSelectedNoticeId(null);
            } else {
              navigateTo('list', null);
            }
          }}
          canManage={canManageCurrentMode}
          onEdit={(n) => {
            setEditingNotice(n);
            setFormOpen(true);
          }}
          onTogglePin={requestTogglePin}
          onDelete={requestDeleteNotice}
        />
      )}

      {/* Spreadsheet Picker Modal */}
      {mode === 'sheets' && token && (
        <SheetPickerModal
          open={sheetPickerOpen}
          token={token}
          currentConfig={sheetConfig}
          onSelect={handleSelectSheet}
          onAuthExpired={handleAuthExpired}
          canClose={Boolean(sheetConfig)}
          onClose={() => setSheetPickerOpen(false)}
        />
      )}

      {/* Add / Edit Notice Form Modal */}
      <NoticeFormModal
        open={formOpen}
        initialNotice={editingNotice}
        departments={allDepartments}
        busy={formBusy}
        suppressEscape={Boolean(confirmState)}
        canPickFromDrive={mode === 'sheets' && Boolean(token)}
        onOpenDrivePicker={(cb) => {
          drivePickCallbackRef.current = cb;
          setDrivePickerOpen(true);
        }}
        onSubmit={requestSaveNotice}
        onCancel={() => {
          setFormOpen(false);
          setEditingNotice(null);
        }}
      />

      {/* Google Drive Attachment Picker Modal */}
      {mode === 'sheets' && token && (
        <DriveFilePickerModal
          open={drivePickerOpen}
          token={token}
          onPick={(url, name) => {
            drivePickCallbackRef.current?.(url, name);
            drivePickCallbackRef.current = null;
            setDrivePickerOpen(false);
          }}
          onAuthExpired={handleAuthExpired}
          onClose={() => {
            drivePickCallbackRef.current = null;
            setDrivePickerOpen(false);
          }}
        />
      )}

      {/* Explicit Confirmation Modal for all mutating/destructive operations */}
      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        variant={confirmState?.variant || 'primary'}
        busy={confirmBusy}
        onConfirm={() => {
          if (confirmState) void confirmState.action();
        }}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
      />

      {/* Subtle feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[70] max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-xl shadow-lg border flex items-center gap-2.5 text-sm font-medium ${
            toast.tone === 'error'
              ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-900 text-red-900 dark:text-red-100'
              : 'bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 dark:text-emerald-600" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
