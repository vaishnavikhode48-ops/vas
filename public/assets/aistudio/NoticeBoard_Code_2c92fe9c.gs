// Digital Notice Board - backend
// SETUP: 1) New Google Sheet > Extensions > Apps Script, paste this file.
// 2) Project Settings > Script properties: ADMIN_KEY = a strong password.
// 3) Run setup(). 4) Deploy > Web app (Execute as: Me, Access: Anyone).
const COLS = ['id','title','body','category','department','link','expiry',
  'pinned','createdAt'];
const CATEGORIES = ['General','Exam','Event','Holiday','Placement','Urgent'];

const json = d => ContentService.createTextOutput(JSON.stringify(d))
  .setMimeType(ContentService.MimeType.JSON);
const ok = data => json({ ok: true, data });
const fail = error => json({ ok: false, error });
const safe = v => "'" + String(v == null ? '' : v).trim().slice(0, 3000);
const tab = () => SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Notices');

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const s = ss.getSheetByName('Notices') || ss.insertSheet('Notices');
  s.getRange(1, 1, 1, COLS.length).setValues([COLS]);
}

function read() {
  return tab().getDataRange().getValues().slice(1).map((r, i) =>
    Object.assign({ row: i + 2 },
      Object.fromEntries(COLS.map((c, j) => [c, String(r[j])]))));
}

// Pinned first, then newest. Students do not see expired notices.
function list(all) {
  const today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  return read().filter(n => all || !n.expiry || n.expiry >= today)
    .map(({ row, ...n }) => Object.assign(n, { pinned: n.pinned === 'true' }))
    .sort((a, b) => (b.pinned - a.pinned) ||
      b.createdAt.localeCompare(a.createdAt));
}

function save(item) {
  const txt = k => String(item[k] || '').trim();
  if (!txt('title') || !txt('body')) return fail('Enter a title and details');
  if (!CATEGORIES.includes(item.category)) return fail('Choose a category');
  if (txt('link') && !/^https:\/\//.test(txt('link')))
    return fail('Link must start with https://');
  if (txt('expiry') && !/^\d{4}-\d{2}-\d{2}$/.test(txt('expiry')))
    return fail('Invalid expiry date');
  const old = item.id && read().find(n => n.id === item.id);
  if (item.id && !old) return fail('Notice not found');
  const v = Object.assign({}, item, {
    id: old ? old.id : Utilities.getUuid(),
    pinned: item.pinned === true,
    createdAt: old ? old.createdAt : new Date().toISOString() });
  const values = COLS.map(c => safe(v[c]));
  if (old) tab().getRange(old.row, 1, 1, COLS.length).setValues([values]);
  else tab().appendRow(values);
  return ok();
}

function handle(d) {
  if (d.action === 'list') return ok(list(false));
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fail')) || 0;
  if (fails >= 10) return fail('Too many attempts. Wait 10 minutes.');
  const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || d.key !== key) {
    cache.put('fail', String(fails + 1), 600);
    return fail('Wrong password');
  }
  if (d.action === 'adminList') return ok(list(true));
  if (d.action === 'adminSave') return save(d.item || {});
  if (d.action === 'adminDelete') {
    const n = read().find(x => x.id === d.id);
    if (!n) return fail('Notice not found');
    tab().deleteRow(n.row);
    return ok();
  }
  return fail('Unknown action');
}

function doGet() {
  return json({ ok: true, service: 'Digital Notice Board' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.action !== 'list') lock.waitLock(20000);
    return handle(d);
  } catch (err) {
    console.error(err);
    return fail('Server error. Please try again.');
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
