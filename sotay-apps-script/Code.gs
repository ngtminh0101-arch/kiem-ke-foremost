/**
 * Sổ tay kế toán · Gửi nhắc tự động (chạy trên Google Apps Script, không cần mở app)
 * - Cứ 5 phút chạy một lần: gửi email nhắc việc đến giờ, email tổng hợp buổi sáng,
 *   và đồng bộ việc có giờ nhắc lên Google Calendar (theo Cài đặt nhắc việc trong app).
 * - Đọc và ghi thẳng Firestore của dự án kiemke-foremost (st_root/main/...) bằng quyền Google của anh.
 * - Mỗi lần chạy ghi meta/remind.scriptAt; app thấy dấu này thì tự ngừng gửi từ trình duyệt để không trùng.
 * Cài lần đầu: chọn hàm caiDat rồi bấm Chạy, cho phép quyền. Gỡ: chạy hàm goCaiDat.
 */
var PROJECT = 'kiemke-foremost';
var BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/st_root/main/';
var TZ = 'Asia/Ho_Chi_Minh';
var CAL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
var RPT = { none: 'Không lặp lại', daily: 'Hằng ngày', weekdays: 'Ngày làm việc (T2 đến T6)', weekly: 'Hằng tuần', monthly: 'Hằng tháng', quarterly: 'Hằng quý', yearly: 'Hằng năm' };

/* ---------- cài đặt ---------- */
function caiDat() {
  goCaiDat();
  ScriptApp.newTrigger('chay').timeBased().everyMinutes(5).create();
  chay();
  Logger.log('Đã cài: cứ 5 phút gửi nhắc một lần. Tài khoản: ' + Session.getEffectiveUser().getEmail());
}
function goCaiDat() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'chay') ScriptApp.deleteTrigger(t); });
  try { patch('meta/remind', { scriptAt: '' }); } catch (e) {}
}

/* ---------- Firestore REST ---------- */
function hdr() { return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }; }
function fromV(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromV);
  if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = fromV(f[k]); }); return o; }
  return null;
}
function toV(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(toV) } };
  if (typeof x === 'object') { var f = {}; Object.keys(x).forEach(function (k) { f[k] = toV(x[k]); }); return { mapValue: { fields: f } }; }
  return { stringValue: String(x) };
}
function docOf(d) { var o = fromV({ mapValue: { fields: d.fields || {} } }); o.id = d.name.split('/').pop(); return o; }
function list(col) {
  var out = [], tok = '';
  do {
    var r = UrlFetchApp.fetch(BASE + col + '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''), { headers: hdr(), muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Đọc ' + col + ' lỗi ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
    var j = JSON.parse(r.getContentText());
    (j.documents || []).forEach(function (d) { out.push(docOf(d)); });
    tok = j.nextPageToken || '';
  } while (tok);
  return out;
}
function getDoc(path) {
  var r = UrlFetchApp.fetch(BASE + path, { headers: hdr(), muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('Đọc ' + path + ' lỗi ' + r.getResponseCode());
  return docOf(JSON.parse(r.getContentText()));
}
/* chỉ sửa các trường nêu ra, không đụng phần còn lại của tài liệu */
function patch(path, fields) {
  var mask = Object.keys(fields).map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(k); }).join('&');
  var f = {}; Object.keys(fields).forEach(function (k) { f[k] = toV(fields[k]); });
  var r = UrlFetchApp.fetch(BASE + path + '?' + mask, { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ fields: f }), headers: hdr(), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Ghi ' + path + ' lỗi ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
}

/* ---------- tiện ích giống app ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowYmdhm() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm"); }
function d(s) { if (!s) return ''; var p = String(s).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
function shortName(n) { return String(n || '').replace(/^CÔNG TY (TNHH|CỔ PHẦN|CP)\s*/i, ''); }
function autoShort(n) {
  var w = shortName(n).trim().split(/\s+/).filter(Boolean); if (!w.length) return '';
  var acr = function (x) { return !/[aeiouyàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(x) && x.length <= 4; };
  var tc = function (x) { return acr(x) ? x.toUpperCase() : x.charAt(0).toUpperCase() + x.slice(1).toLowerCase(); };
  var last = w[w.length - 1]; if (acr(last) && !/^VN$/i.test(last)) return last.toUpperCase();
  return w.slice(-2).map(tc).join(' ');
}
function isRep(t) { return !!(t.repeat && typeof t.repeat === 'object' && t.repeat.type && t.repeat.type !== 'none'); }
function norm(t) {
  if (!t.repeat || typeof t.repeat !== 'object') { var m = { month: 'monthly', quarter: 'quarterly', year: 'yearly' }; t.repeat = { type: m[t.repeat] || 'none', interval: 1, daysOfWeek: [] }; }
  t.steps = Array.isArray(t.steps) ? t.steps : []; t.done = !!t.done; t.important = !!t.important || t.priority === 'high'; t.company = t.company || ''; return t;
}
function wrapMail(title, body) {
  return '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#161C20"><div style="background:#1F2933;color:#fff;padding:14px 20px;border-radius:12px 12px 0 0;font-size:16px;font-weight:600;border-bottom:3px solid #0E7490">' + esc(title) + '</div>' +
    '<div style="border:1px solid #DCE0E3;border-top:0;padding:18px 20px;border-radius:0 0 12px 12px">' + body + '<p style="margin-top:20px;font-size:12px;color:#616A70">Gửi từ Sổ tay kế toán</p></div></div>';
}

function chay() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try { run_(); } finally { lock.releaseLock(); }
}
function run_() {
  var rc = getDoc('meta/remind') || {};
  patch('meta/remind', { scriptAt: new Date().toISOString(), scriptBy: Session.getEffectiveUser().getEmail() });
  var cos = {}; list('companies').forEach(function (c) { cos[c.id] = c; });
  function ent(id) { return id === 'me' ? { name: 'Cá nhân', me: true } : cos[id] || null; }
  function coShort(id) { return id === 'me' ? 'Cá nhân' : cos[id] ? (cos[id].short || autoShort(cos[id].name) || cos[id].name) : 'Việc chung'; }
  var todos = list('todos').map(norm);
  var now = nowYmdhm(), today = now.slice(0, 10);
  function recips(t) {
    var a = [rc.toEmail, t ? t.emails : ''].join(',').split(/[,;\s]+/).map(function (x) { return x.trim(); }).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
    return a.filter(function (x, i) { return a.indexOf(x) === i; });
  }
  function due(t) {
    if (!t || t.done || !t.remindAt) return false;
    if (!t.reminded) return t.remindAt <= now;
    if (!rc.repeatDaily) return false;
    var last = t.lastRemindDate || String(t.sentAt || t.remindAt).slice(0, 10);
    return t.remindAt.slice(0, 10) < today && last < today && now.slice(11) >= t.remindAt.slice(11, 16);
  }
  /* 1. email nhắc từng việc */
  if (rc.autoSend !== false && rc.toEmail) {
    todos.filter(due).forEach(function (t) {
      var rows = ['<b>' + (t.company === 'me' ? 'Mục' : 'Công ty') + ':</b> ' + esc(ent(t.company) ? ent(t.company).name : 'Việc chung')];
      if (t.due) rows.push('<b>Hạn:</b> ' + d(t.due)); if (isRep(t)) rows.push('<b>Lặp lại:</b> ' + RPT[t.repeat.type]); if (t.important) rows.push('<b>Quan trọng</b>');
      var steps = t.steps.length ? '<p><b>Các bước:</b></p><ul>' + t.steps.map(function (s) { return '<li>' + (s.done ? '[x] ' : '[ ] ') + esc(s.title) + '</li>'; }).join('') + '</ul>' : '';
      var nt = t.note ? '<p style="white-space:pre-wrap;background:#F3F4F5;padding:10px;border-radius:8px">' + esc(t.note) + '</p>' : '';
      var subject = 'Nhắc việc' + (t.reminded ? ' (nhắc lại)' : '') + ': ' + t.title + (ent(t.company) ? ' · ' + coShort(t.company) : '');
      var to = recips(t);
      try {
        if (!to.length) throw new Error('Không có địa chỉ nhận hợp lệ.');
        MailApp.sendEmail({ to: to.join(','), subject: subject, htmlBody: wrapMail('Nhắc việc', '<h2 style="margin:0 0 12px;font-size:18px">' + esc(t.title) + '</h2><p>' + rows.join('<br>') + '</p>' + steps + nt), name: 'Sổ tay kế toán' });
        patch('todos/' + t.id, { reminded: true, sentAt: nowYmdhm(), lastRemindDate: today, lastError: null });
      } catch (e) {
        if (/quota|limit|Service invoked too many times/i.test(String(e))) throw e;
        patch('todos/' + t.id, { reminded: true, lastRemindDate: today, lastError: String(e.message || e).slice(0, 200) });
      }
    });
  }
  /* 2. email tổng hợp buổi sáng */
  if (rc.digestEnabled && rc.digestTime && rc.lastDigestDate !== today && now.slice(11) >= rc.digestTime && rc.toEmail) {
    patch('meta/remind', { lastDigestDate: today });
    var open = todos.filter(function (t) { return !t.done && (!t.company || t.company === 'me' || cos[t.company]); });
    var od = open.filter(function (t) { return t.due && t.due < today; }), td = open.filter(function (t) { return od.indexOf(t) < 0 && (t.due === today || t.myDay === today); }),
      im = open.filter(function (t) { return t.important && od.indexOf(t) < 0 && td.indexOf(t) < 0; });
    if (od.length || td.length || im.length) {
      var sec = function (ti, a, col) { return a.length ? '<h3 style="color:' + col + ';margin:16px 0 6px;font-size:15px">' + ti + ' (' + a.length + ')</h3><ul style="padding-left:18px">' + a.map(function (t) { return '<li style="margin:4px 0">[' + esc(coShort(t.company)) + '] ' + esc(t.title) + '<span style="color:#616A70;font-size:13px">' + (t.due ? ' · hạn ' + d(t.due) : '') + (t.remindAt ? ' · nhắc ' + t.remindAt.slice(11, 16) : '') + '</span></li>'; }).join('') + '</ul>' : ''; };
      var to2 = recips(null);
      if (to2.length) MailApp.sendEmail({ to: to2.join(','), subject: 'Việc cần làm hôm nay (' + d(today) + ')', htmlBody: wrapMail('Việc cần làm hôm nay ' + d(today), sec('Quá hạn', od, '#B42318') + sec('Hôm nay', td, '#0E7490') + sec('Quan trọng', im, '#9A5B00')), name: 'Sổ tay kế toán' });
    }
  }
  /* 3. đồng bộ Google Calendar */
  if (rc.calSync) {
    todos.forEach(function (t) { try { calApply_(t, ent, coShort); } catch (e) { Logger.log('Calendar ' + t.id + ': ' + e); } });
    /* xoá sự kiện của việc đã bị xoá khỏi sổ */
    try {
      var keep = {}; todos.forEach(function (t) { if (t.calEventId) keep[t.calEventId] = 1; });
      var since = new Date(Date.now() - 60 * 864e5).toISOString();
      var j = calReq('get', CAL + '?maxResults=250&singleEvents=false&q=' + encodeURIComponent('Việc từ Sổ tay kế toán') + '&updatedMin=' + encodeURIComponent(since));
      (j.items || []).forEach(function (ev) { if (ev.status !== 'cancelled' && !keep[ev.id] && /Việc từ Sổ tay kế toán \(mã: /.test(ev.description || '')) calReq('delete', CAL + '/' + encodeURIComponent(ev.id) + '?sendUpdates=none'); });
    } catch (e) { Logger.log('Dọn lịch: ' + e); }
  }
}

/* ---------- Google Calendar, cùng quy tắc với app ---------- */
var RRD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function calRule(r) {
  if (!r || !r.type || r.type === 'none') return null; var n = Math.max(1, Number(r.interval) || 1), iv = n > 1 ? ';INTERVAL=' + n : '';
  switch (r.type) {
    case 'daily': return 'RRULE:FREQ=DAILY' + iv; case 'weekdays': return 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
    case 'weekly': return 'RRULE:FREQ=WEEKLY' + iv + ';BYDAY=' + (r.daysOfWeek && r.daysOfWeek.length ? r.daysOfWeek : [1]).map(function (x) { return RRD[+x]; }).join(',');
    case 'monthly': return 'RRULE:FREQ=MONTHLY' + iv; case 'quarterly': return 'RRULE:FREQ=MONTHLY;INTERVAL=' + 3 * n; case 'yearly': return 'RRULE:FREQ=YEARLY' + iv;
  } return null;
}
function plus15(st) { var p = st.split(/[-T:]/).map(Number), dt = new Date(p[0], p[1] - 1, p[2], p[3], p[4] + 15); var z = function (n) { return ('0' + n).slice(-2); }; return dt.getFullYear() + '-' + z(dt.getMonth() + 1) + '-' + z(dt.getDate()) + 'T' + z(dt.getHours()) + ':' + z(dt.getMinutes()); }
function calWant(t, ent, coShort) {
  if (!t || t.done || !t.remindAt) return null; var st = t.remindAt.slice(0, 16), en = plus15(st);
  var w = { summary: (ent(t.company) ? '[' + coShort(t.company) + '] ' : '') + (t.title || 'Việc'), startTime: st + ':00', endTime: en + ':00',
    description: [t.note, t.steps.map(function (s) { return (s.done ? '[x] ' : '[ ] ') + s.title; }).join('\n'), 'Việc từ Sổ tay kế toán (mã: ' + t.id + ')'].filter(Boolean).join('\n\n'), overrideReminders: [{ method: 'popup', minutes: 0 }] };
  var r = calRule(t.repeat); if (r) w.recurrenceData = [r]; return w;
}
function calBody(w, partial) {
  var b = { summary: w.summary, description: w.description, start: { dateTime: w.startTime, timeZone: TZ }, end: { dateTime: w.endTime, timeZone: TZ }, reminders: { useDefault: false, overrides: w.overrideReminders } };
  if (w.recurrenceData && !partial) b.recurrence = w.recurrenceData; return b;
}
function calReq(method, url, body) {
  var r = UrlFetchApp.fetch(url, { method: method, contentType: 'application/json', payload: body ? JSON.stringify(body) : undefined, headers: hdr(), muteHttpExceptions: true });
  var c = r.getResponseCode(); if (c === 404 || c === 410) return { gone: true };
  if (c >= 300) throw new Error('Calendar ' + c + ': ' + r.getContentText().slice(0, 200));
  return c === 204 ? {} : JSON.parse(r.getContentText() || '{}');
}
function calApply_(t, ent, coShort) {
  var want = calWant(t, ent, coShort), id = t.calEventId || null, sig = want ? JSON.stringify(want) : '';
  if (!want) { if (!id) return; calReq('delete', CAL + '/' + encodeURIComponent(id) + '?sendUpdates=none'); patch('todos/' + t.id, { calEventId: null, calSig: null }); return; }
  if (id && t.calSig === sig) return;
  var prev = null; try { prev = t.calSig ? JSON.parse(t.calSig) : null; } catch (e) {}
  if (id && prev && JSON.stringify(prev.recurrenceData || null) !== JSON.stringify(want.recurrenceData || null)) { calReq('delete', CAL + '/' + encodeURIComponent(id) + '?sendUpdates=none'); id = null; }
  if (id) { var u = calReq('patch', CAL + '/' + encodeURIComponent(id) + '?sendUpdates=none', calBody(want, true)); if (u.gone) id = null; }
  if (!id) { var c = calReq('post', CAL + '?sendUpdates=none', calBody(want)); id = c.id; if (!id) throw new Error('không đọc được mã sự kiện'); }
  patch('todos/' + t.id, { calEventId: id, calSig: sig });
}
