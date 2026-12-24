export const NOTICE_COLUMNS = [
  'id',
  'title',
  'body',
  'category',
  'department',
  'link',
  'expiry',
  'pinned',
  'createdAt',
] as const;

export const CATEGORIES = [
  'General',
  'Exam',
  'Event',
  'Holiday',
  'Placement',
  'Urgent',
] as const;

export type NoticeCategory = (typeof CATEGORIES)[number];

export interface Notice {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  department: string;
  link: string;
  expiry: string;
  pinned: boolean;
  createdAt: string;
}

export interface NoticeInput {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  department: string;
  link: string;
  expiry: string;
  pinned: boolean;
  createdAt?: string;
}

export type DataMode = 'sheets' | 'apps_script';

export interface SheetConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  sheetId: number;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  sheets: Array<{
    sheetId: number;
    title: string;
  }>;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface OfflineCachePayload {
  notices: Notice[];
  syncedAt: string;
  sourceKey: string;
}
