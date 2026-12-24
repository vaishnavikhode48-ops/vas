import {
  NOTICE_COLUMNS,
  type DriveFileItem,
  type Notice,
  type NoticeCategory,
  type NoticeInput,
  type SpreadsheetMeta,
} from '../types/notice';
import { isCategory, sortNotices } from './date';

export class AuthExpiredError extends Error {
  constructor(message = 'Your Google session expired. Please sign in again.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

interface SheetRowMatch {
  rowIndex0: number; // 0-based index in the sheet (row 1 = 0)
  notice: Notice;
}

function escapeDriveQuery(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `n-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function googleFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (res.status === 401) {
    throw new AuthExpiredError();
  }

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errObj = data as { error?: { message?: string } } | null;
    const msg =
      errObj?.error?.message ||
      (res.status === 403
        ? 'Permission denied. Check that your Google account has access to this spreadsheet.'
        : res.status === 404
        ? 'The requested spreadsheet or tab could not be found.'
        : `Google API request failed (${res.status}).`);
    throw new Error(msg);
  }

  return data as T;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export async function listSpreadsheets(
  token: string,
  search = ''
): Promise<DriveFileItem[]> {
  const parts = [
    "mimeType = 'application/vnd.google-apps.spreadsheet'",
    'trashed = false',
  ];
  const cleanSearch = search.trim();
  if (cleanSearch) {
    parts.push(`name contains '${escapeDriveQuery(cleanSearch)}'`);
  }
  const q = encodeURIComponent(parts.join(' and '));
  const fields = encodeURIComponent('files(id,name,mimeType,modifiedTime,webViewLink)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=30&fields=${fields}&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const data = await googleFetch<{ files?: DriveFileItem[] }>(url, token);
  return data.files ?? [];
}

export async function listAttachableFiles(
  token: string,
  search = ''
): Promise<DriveFileItem[]> {
  const parts = [
    'trashed = false',
    "mimeType != 'application/vnd.google-apps.folder'",
  ];
  const cleanSearch = search.trim();
  if (cleanSearch) {
    parts.push(`name contains '${escapeDriveQuery(cleanSearch)}'`);
  }
  const q = encodeURIComponent(parts.join(' and '));
  const fields = encodeURIComponent('files(id,name,mimeType,modifiedTime,webViewLink,size)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=30&fields=${fields}&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const data = await googleFetch<{ files?: DriveFileItem[] }>(url, token);
  return data.files ?? [];
}

export async function getSpreadsheetMeta(
  token: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const fields = encodeURIComponent('spreadsheetId,properties.title,sheets(properties(sheetId,title))');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${fields}`;
  const data = await googleFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(url, token);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    sheets: (data.sheets ?? []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet',
    })),
  };
}

export async function createNoticeSpreadsheet(
  token: string,
  title = 'Digital Notice Board'
): Promise<{ spreadsheetId: string; title: string; sheetName: string; sheetId: number }> {
  const cleanTitle = title.trim() || 'Digital Notice Board';
  const createBody = {
    properties: { title: cleanTitle },
    sheets: [
      {
        properties: {
          title: 'Notices',
          gridProperties: {
            rowCount: 1000,
            columnCount: NOTICE_COLUMNS.length,
            frozenRowCount: 1,
          },
        },
      },
    ],
  };

  const created = await googleFetch<{
    spreadsheetId: string;
    properties: { title: string };
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', token, {
    method: 'POST',
    body: JSON.stringify(createBody),
  });

  const sheetId = created.sheets[0].properties.sheetId;
  const sheetName = created.sheets[0].properties.title;

  await writeHeaderRow(token, created.spreadsheetId, sheetName);

  // Format header row neatly (bold text, subtle slate background, practical widths).
  try {
    const colWidths = [190, 260, 420, 120, 160, 260, 120, 90, 190];
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              repeatCell: {
                range: {
                  sheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: NOTICE_COLUMNS.length,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.945, green: 0.961, blue: 0.976 },
                    textFormat: { bold: true },
                  },
                },
                fields: 'userEnteredFormat(backgroundColor,textFormat)',
              },
            },
            ...colWidths.map((pixelSize, idx) => ({
              updateDimensionProperties: {
                range: {
                  sheetId,
                  dimension: 'COLUMNS',
                  startIndex: idx,
                  endIndex: idx + 1,
                },
                properties: { pixelSize },
                fields: 'pixelSize',
              },
            })),
          ],
        }),
      }
    );
  } catch {
    // Formatting is optional; spreadsheet is already usable.
  }

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties.title,
    sheetName,
    sheetId,
  };
}

export async function writeHeaderRow(
  token: string,
  spreadsheetId: string,
  sheetName: string
): Promise<void> {
  const range = encodeURIComponent(`'${sheetName.replace(/'/g, "''")}'!A1:I1`);
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=RAW`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [[...NOTICE_COLUMNS]] }),
    }
  );
}

export async function ensureNoticesTab(
  token: string,
  spreadsheetId: string
): Promise<{ spreadsheetId: string; title: string; sheetName: string; sheetId: number }> {
  const meta = await getSpreadsheetMeta(token, spreadsheetId);
  const existing = meta.sheets.find((s) => s.title.toLowerCase() === 'notices');
  if (existing) {
    // Verify header row exists
    const range = encodeURIComponent(`'${existing.title.replace(/'/g, "''")}'!A1:I1`);
    const headerRes = await googleFetch<{ values?: string[][] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`,
      token
    );
    const firstRow = headerRes.values?.[0] ?? [];
    if (firstRow.length === 0 || firstRow.every((c) => !String(c).trim())) {
      await writeHeaderRow(token, spreadsheetId, existing.title);
    }
    return {
      spreadsheetId: meta.spreadsheetId,
      title: meta.title,
      sheetName: existing.title,
      sheetId: existing.sheetId,
    };
  }

  // Create Notices tab inside the existing spreadsheet
  const batchRes = await googleFetch<{
    replies: Array<{ addSheet?: { properties?: { sheetId?: number; title?: string } } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: {
                title: 'Notices',
                gridProperties: {
                  frozenRowCount: 1,
                  columnCount: NOTICE_COLUMNS.length,
                },
              },
            },
          },
        ],
      }),
    }
  );

  const createdProps = batchRes.replies?.[0]?.addSheet?.properties;
  const sheetName = createdProps?.title || 'Notices';
  const sheetId = createdProps?.sheetId ?? 0;
  await writeHeaderRow(token, spreadsheetId, sheetName);

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.title,
    sheetName,
    sheetId,
  };
}

function cleanCellValue(val: unknown): string {
  if (val == null) return '';
  return String(val).trim();
}

function parseRowsToMatches(values: string[][]): {
  matches: SheetRowMatch[];
  headerIndices: Record<string, number>;
} {
  if (values.length === 0) {
    return {
      matches: [],
      headerIndices: Object.fromEntries(NOTICE_COLUMNS.map((c, i) => [c, i])),
    };
  }

  const headerRow = values[0].map((h) => String(h ?? '').trim());
  const headerIndices: Record<string, number> = {};
  NOTICE_COLUMNS.forEach((col, defaultIdx) => {
    const found = headerRow.findIndex((h) => h.toLowerCase() === col.toLowerCase());
    headerIndices[col] = found !== -1 ? found : defaultIdx;
  });

  const matches: SheetRowMatch[] = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row || row.every((cell) => !cleanCellValue(cell))) continue;

    const get = (col: (typeof NOTICE_COLUMNS)[number]) =>
      cleanCellValue(row[headerIndices[col]]);

    const id = get('id');
    const title = get('title');
    if (!id && !title) continue;

    const rawCategory = get('category');
    const category: NoticeCategory = isCategory(rawCategory) ? rawCategory : 'General';
    const rawPinned = get('pinned').toLowerCase();

    matches.push({
      rowIndex0: i,
      notice: {
        id: id || `row-${i + 1}`,
        title,
        body: get('body'),
        category,
        department: get('department'),
        link: get('link'),
        expiry: get('expiry'),
        pinned: rawPinned === 'true' || rawPinned === 'yes' || rawPinned === '1',
        createdAt: get('createdAt'),
      },
    });
  }

  return { matches, headerIndices };
}

async function fetchRawSheetValues(
  token: string,
  spreadsheetId: string,
  sheetName: string
): Promise<string[][]> {
  const safeName = sheetName.replace(/'/g, "''");
  const range = encodeURIComponent(`'${safeName}'!A1:Z2000`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueRenderOption=FORMATTED_VALUE`;
  const data = await googleFetch<{ values?: string[][] }>(url, token);
  return data.values ?? [];
}

export async function fetchNoticesFromSheet(
  token: string,
  spreadsheetId: string,
  sheetName: string
): Promise<Notice[]> {
  const values = await fetchRawSheetValues(token, spreadsheetId, sheetName);
  const { matches } = parseRowsToMatches(values);
  return sortNotices(matches.map((m) => m.notice));
}

function columnIndexToLetter(index0: number): string {
  let num = index0 + 1;
  let letters = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters;
}

export async function saveNoticeToSheet(
  token: string,
  spreadsheetId: string,
  sheetName: string,
  item: NoticeInput
): Promise<Notice> {
  const values = await fetchRawSheetValues(token, spreadsheetId, sheetName);
  const hasHeader = values.length > 0 && values[0].some((c) => cleanCellValue(c));
  if (!hasHeader) {
    await writeHeaderRow(token, spreadsheetId, sheetName);
  }

  const { matches, headerIndices } = parseRowsToMatches(hasHeader ? values : [[...NOTICE_COLUMNS]]);
  const existing = item.id ? matches.find((m) => m.notice.id === item.id) : undefined;

  if (item.id && !existing) {
    throw new Error('This notice could not be found in the spreadsheet. Please refresh and try again.');
  }

  const saved: Notice = {
    id: existing ? existing.notice.id : generateId(),
    title: item.title.trim().slice(0, 3000),
    body: item.body.trim().slice(0, 3000),
    category: item.category,
    department: item.department.trim().slice(0, 3000),
    link: item.link.trim().slice(0, 3000),
    expiry: item.expiry.trim(),
    pinned: item.pinned === true,
    createdAt: existing ? existing.notice.createdAt : new Date().toISOString(),
  };

  const maxColIdx = Math.max(
    NOTICE_COLUMNS.length - 1,
    ...Object.values(headerIndices)
  );
  const rowArray: string[] = Array.from({ length: maxColIdx + 1 }, () => '');
  rowArray[headerIndices.id] = saved.id;
  rowArray[headerIndices.title] = saved.title;
  rowArray[headerIndices.body] = saved.body;
  rowArray[headerIndices.category] = saved.category;
  rowArray[headerIndices.department] = saved.department;
  rowArray[headerIndices.link] = saved.link;
  rowArray[headerIndices.expiry] = saved.expiry;
  rowArray[headerIndices.pinned] = saved.pinned ? 'true' : 'false';
  rowArray[headerIndices.createdAt] = saved.createdAt;

  const safeName = sheetName.replace(/'/g, "''");
  const lastCol = columnIndexToLetter(maxColIdx);

  if (existing) {
    const rowNumber = existing.rowIndex0 + 1;
    const range = encodeURIComponent(`'${safeName}'!A${rowNumber}:${lastCol}${rowNumber}`);
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=RAW`,
      token,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [rowArray] }),
      }
    );
  } else {
    const range = encodeURIComponent(`'${safeName}'!A1:${lastCol}1`);
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ values: [rowArray] }),
      }
    );
  }

  return saved;
}

export async function deleteNoticeFromSheet(
  token: string,
  spreadsheetId: string,
  sheetName: string,
  sheetId: number,
  noticeId: string
): Promise<void> {
  const values = await fetchRawSheetValues(token, spreadsheetId, sheetName);
  const { matches } = parseRowsToMatches(values);
  const target = matches.find((m) => m.notice.id === noticeId);
  if (!target) {
    throw new Error('This notice could not be found in the spreadsheet. Please refresh and try again.');
  }

  // Always verify sheetId against metadata to prevent deleting from the wrong tab.
  let verifiedSheetId = sheetId;
  const meta = await getSpreadsheetMeta(token, spreadsheetId);
  const tabMeta = meta.sheets.find((s) => s.title === sheetName);
  if (tabMeta) {
    verifiedSheetId = tabMeta.sheetId;
  }

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: verifiedSheetId,
                dimension: 'ROWS',
                startIndex: target.rowIndex0,
                endIndex: target.rowIndex0 + 1,
              },
            },
          },
        ],
      }),
    }
  );
}
