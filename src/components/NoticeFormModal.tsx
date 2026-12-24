import { useEffect, useState, type FormEvent } from 'react';
import { FolderOpen, Loader2, Pin, X, AlertCircle } from 'lucide-react';
import {
  CATEGORIES,
  type Notice,
  type NoticeCategory,
  type NoticeInput,
} from '../types/notice';
import { MAX_FIELD_LENGTH, validateNoticeInput } from '../lib/date';

interface NoticeFormModalProps {
  open: boolean;
  initialNotice: Notice | null;
  departments: string[];
  busy?: boolean;
  suppressEscape?: boolean;
  canPickFromDrive: boolean;
  onOpenDrivePicker: (onPicked: (url: string, name: string) => void) => void;
  onSubmit: (item: NoticeInput) => void;
  onCancel: () => void;
}

const EMPTY_FORM: NoticeInput = {
  id: '',
  title: '',
  body: '',
  category: 'General',
  department: '',
  link: '',
  expiry: '',
  pinned: false,
};

export function NoticeFormModal({
  open,
  initialNotice,
  departments,
  busy = false,
  suppressEscape = false,
  canPickFromDrive,
  onOpenDrivePicker,
  onSubmit,
  onCancel,
}: NoticeFormModalProps) {
  const [form, setForm] = useState<NoticeInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialNotice) {
      setForm({
        id: initialNotice.id,
        title: initialNotice.title,
        body: initialNotice.body,
        category: initialNotice.category,
        department: initialNotice.department,
        link: initialNotice.link,
        expiry: initialNotice.expiry,
        pinned: initialNotice.pinned,
        createdAt: initialNotice.createdAt,
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErrors({});
    setAttachedFileName(null);
  }, [open, initialNotice]);

  useEffect(() => {
    if (!open || suppressEscape) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, suppressEscape, onCancel]);

  if (!open) return null;

  const isEditing = Boolean(initialNotice);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validateNoticeInput(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    onSubmit({
      ...form,
      title: form.title.trim(),
      body: form.body.trim(),
      department: form.department.trim(),
      link: form.link.trim(),
      expiry: form.expiry.trim(),
    });
  };

  const setField = <K extends keyof NoticeInput>(key: K, value: NoticeInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notice-form-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <h2
            id="notice-form-title"
            className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            {isEditing ? 'Edit notice' : 'New notice'}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close form"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="notice-title"
              className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Title <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="notice-title"
              type="text"
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="e.g., Semester 5 Mid-Term Timetable Released"
              maxLength={200}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {errors.title && (
              <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.title}</span>
              </p>
            )}
          </div>

          {/* Category */}
          <div className="space-y-2">
            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
              Category <span className="text-red-600 dark:text-red-400">*</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat: NoticeCategory) => {
                const active = form.category === cat;
                const isUrgent = cat === 'Urgent';
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setField('category', cat)}
                    aria-pressed={active}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? isUrgent
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'bg-blue-700 border-blue-700 dark:bg-blue-600 dark:border-blue-600 text-white'
                        : isUrgent
                        ? 'border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            {errors.category && (
              <p className="text-xs text-red-600 dark:text-red-400">{errors.category}</p>
            )}
          </div>

          {/* Details */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="notice-body"
                className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Details <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {form.body.length} / {MAX_FIELD_LENGTH}
              </span>
            </div>
            <textarea
              id="notice-body"
              rows={5}
              value={form.body}
              onChange={(e) => setField('body', e.target.value)}
              maxLength={MAX_FIELD_LENGTH}
              placeholder="Write the full announcement clearly, including dates, venues, and instructions."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {errors.body && (
              <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.body}</span>
              </p>
            )}
          </div>

          {/* Department & Expiry */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="notice-department"
                className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Department
              </label>
              <input
                id="notice-department"
                type="text"
                list="department-suggestions"
                value={form.department}
                onChange={(e) => setField('department', e.target.value)}
                placeholder="e.g., Computer Science, All"
                maxLength={120}
                className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <datalist id="department-suggestions">
                {departments.map((dept) => (
                  <option key={dept} value={dept} />
                ))}
              </datalist>
              {errors.department && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.department}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="notice-expiry"
                className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Expiry date <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="notice-expiry"
                type="date"
                value={form.expiry}
                onChange={(e) => setField('expiry', e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.expiry && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.expiry}</p>
              )}
            </div>
          </div>

          {/* Link + optional Drive Picker */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="notice-link"
                className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Attachment / Link <span className="font-normal text-slate-500">(https://)</span>
              </label>
              {canPickFromDrive && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenDrivePicker((url, name) => {
                      setField('link', url);
                      setAttachedFileName(name);
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Browse Google Drive</span>
                </button>
              )}
            </div>
            <input
              id="notice-link"
              type="url"
              value={form.link}
              onChange={(e) => {
                setField('link', e.target.value);
                setAttachedFileName(null);
              }}
              placeholder="https://drive.google.com/..."
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {attachedFileName && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Attached from Drive: {attachedFileName}
              </p>
            )}
            {errors.link && (
              <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.link}</span>
              </p>
            )}
          </div>

          {/* Pin toggle */}
          <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 cursor-pointer">
            <div className="flex items-center gap-3">
              <Pin
                className={`h-5 w-5 shrink-0 ${
                  form.pinned
                    ? 'text-blue-700 dark:text-blue-400 fill-current'
                    : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Pin to top of board
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pinned notices stay above all newer announcements.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(e) => setField('pinned', e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-blue-700 focus:ring-blue-600 shrink-0 cursor-pointer"
            />
          </label>

          {/* Footer actions */}
          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{isEditing ? 'Review & update' : 'Publish notice'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
