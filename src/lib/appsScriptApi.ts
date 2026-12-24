import type { ApiResponse, Notice, NoticeInput } from '../types/notice';
import { isCategory, sortNotices } from './date';

function normalizeNotice(raw: Record<string, unknown>): Notice {
  const cat = String(raw.category ?? 'General');
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    body: String(raw.body ?? ''),
    category: isCategory(cat) ? cat : 'General',
    department: String(raw.department ?? ''),
    link: String(raw.link ?? ''),
    expiry: String(raw.expiry ?? ''),
    pinned: raw.pinned === true || String(raw.pinned).toLowerCase() === 'true',
    createdAt: String(raw.createdAt ?? ''),
  };
}

async function postAppsScript<T>(
  apiUrl: string,
  payload: Record<string, unknown>
): Promise<T> {
  const url = apiUrl.trim();
  if (!url) {
    throw new Error('Apps Script Web App URL is not configured.');
  }
  if (!/^https:\/\//i.test(url)) {
    throw new Error('Apps Script Web App URL must start with https://');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20_000);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Server responded with status ${res.status}. Please try again.`);
    }

    const parsed = (await res.json()) as ApiResponse<T>;
    if (!parsed || typeof parsed.ok !== 'boolean') {
      throw new Error('Received an unexpected response from the server.');
    }
    if (!parsed.ok) {
      throw new Error(parsed.error || 'Request failed. Please try again.');
    }
    return parsed.data as T;
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw err instanceof Error ? err : new Error('Network error. Please try again.');
  } finally {
    window.clearTimeout(timer);
  }
}

export async function appsScriptList(apiUrl: string): Promise<Notice[]> {
  const data = await postAppsScript<Record<string, unknown>[]>(apiUrl, {
    action: 'list',
  });
  return sortNotices((data ?? []).map(normalizeNotice));
}

export async function appsScriptAdminList(apiUrl: string, key: string): Promise<Notice[]> {
  const data = await postAppsScript<Record<string, unknown>[]>(apiUrl, {
    action: 'adminList',
    key,
  });
  return sortNotices((data ?? []).map(normalizeNotice));
}

export async function appsScriptAdminSave(
  apiUrl: string,
  key: string,
  item: NoticeInput
): Promise<void> {
  await postAppsScript<void>(apiUrl, {
    action: 'adminSave',
    key,
    item: {
      id: item.id,
      title: item.title.trim(),
      body: item.body.trim(),
      category: item.category,
      department: item.department.trim(),
      link: item.link.trim(),
      expiry: item.expiry.trim(),
      pinned: item.pinned === true,
      createdAt: item.createdAt || '',
    },
  });
}

export async function appsScriptAdminDelete(
  apiUrl: string,
  key: string,
  id: string
): Promise<void> {
  await postAppsScript<void>(apiUrl, {
    action: 'adminDelete',
    key,
    id,
  });
}
