# Digital Notice Board

A mobile-first college notice board built with React, TypeScript, Vite, and Tailwind CSS.

## Features

- **Live Google Sheets & Google Drive Integration**: Sign in with Google to create a new `Notices` spreadsheet, connect an existing spreadsheet from Google Drive, attach circulars/PDFs/Docs from Drive, and manage notices live with explicit confirmation dialogs.
- **Google Apps Script Support (`VITE_API_URL`)**: Fully compatible with the `NoticeBoard_Code_2c92fe9c.gs` Web App protocol (`list`, `adminList`, `adminSave`, `adminDelete`) using `Content-Type: text/plain` JSON POST requests.
- **Notice Board**: Instant search, category and department filters, pinned notices first, `New` indicator (3 days), high-contrast red `Urgent` label, and automatic `Asia/Kolkata` expiry filtering.
- **Notice Detail & Sharing**: Clean full-text reading view, safe `https://` attachment links, deep-linking (`#notice/<id>`), and native share with clipboard fallback.
- **Admin View (`#admin`)**: Add, edit, pin/unpin, and delete notices with clear confirmation modals, live counts, and validation matching the backend script.
- **Accessibility & Resilience**: Light/dark mode toggle, normal/large text size toggle, keyboard navigation, loading skeletons, clear error messages, retry controls, and offline caching of the last synced notice list (tokens and admin passwords are never persisted).

## Notice Sheet Schema

Tab name: `Notices`

Columns (row 1):
`id`, `title`, `body`, `category`, `department`, `link`, `expiry`, `pinned`, `createdAt`

Valid categories:
`General`, `Exam`, `Event`, `Holiday`, `Placement`, `Urgent`

## Deploying to Vercel with Apps Script

1. Create a Google Sheet, open **Extensions → Apps Script**, paste `NoticeBoard_Code_2c92fe9c.gs`.
2. In **Project Settings → Script properties**, add `ADMIN_KEY` with a strong password.
3. Run `setup()` once, then **Deploy → New deployment → Web app** (`Execute as: Me`, `Access: Anyone`).
4. Set `VITE_API_URL` in your Vercel project environment variables to the Web App `/exec` URL.
5. Deploy with `npm run build` (output directory: `dist`).
