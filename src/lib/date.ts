import { CATEGORIES, type Notice, type NoticeCategory, type NoticeInput } from '../types/notice';

export const MAX_FIELD_LENGTH = 3000;
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isNoticeExpired(expiry: string): boolean {
  const clean = expiry.trim();
  if (!clean) return false;
  return clean < getTodayIST();
}

export function isNoticeNew(createdAt: string): boolean {
  if (!createdAt) return false;
  const ts = Date.parse(createdAt);
  if (Number.isNaN(ts)) return false;
  const diff = Date.now() - ts;
  return diff >= -60_000 && diff <= THREE_DAYS_MS;
}

export function isCategory(value: string): value is NoticeCategory {
  return (CATEGORIES as readonly string[]).includes(value);
}

export function sortNotices(list: Notice[]): Notice[] {
  return [...list].sort((a, b) => {
    const pinDiff = Number(b.pinned) - Number(a.pinned);
    if (pinDiff !== 0) return pinDiff;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export function filterActiveNotices(list: Notice[]): Notice[] {
  const today = getTodayIST();
  return list.filter((n) => !n.expiry || n.expiry.trim() >= today);
}

export function formatShortDate(isoOrDate: string): string {
  if (!isoOrDate) return '';
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate.trim());
  const date = isDateOnly
    ? new Date(`${isoOrDate.trim()}T00:00:00+05:30`)
    : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

export function formatSyncTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

export function formatRelativeAge(iso: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffMs = Date.now() - ts;
  if (diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days <= 6) return `${days}d ago`;
  return formatShortDate(iso);
}

export function validateNoticeInput(input: NoticeInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const body = input.body.trim();
  const department = input.department.trim();
  const link = input.link.trim();
  const expiry = input.expiry.trim();

  if (!title) {
    errors.title = 'Enter a notice title.';
  } else if (title.length > 200) {
    errors.title = 'Keep the title under 200 characters.';
  }

  if (!body) {
    errors.body = 'Enter the notice details.';
  } else if (body.length > MAX_FIELD_LENGTH) {
    errors.body = `Details must be ${MAX_FIELD_LENGTH} characters or fewer.`;
  }

  if (!isCategory(input.category)) {
    errors.category = 'Choose a valid category.';
  }

  if (department.length > 120) {
    errors.department = 'Keep the department name under 120 characters.';
  }

  if (link) {
    if (!/^https:\/\//i.test(link)) {
      errors.link = 'Link must start with https://';
    } else {
      try {
        const parsed = new URL(link);
        if (parsed.protocol !== 'https:') {
          errors.link = 'Link must start with https://';
        }
      } catch {
        errors.link = 'Enter a valid https:// URL.';
      }
    }
  }

  if (expiry && !isValidDateString(expiry)) {
    errors.expiry = 'Enter a valid expiry date (YYYY-MM-DD).';
  }

  return errors;
}

export function safeHttpsUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}
