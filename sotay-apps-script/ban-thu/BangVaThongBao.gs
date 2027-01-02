/**
 * Notebook TM · Nối Google Sheet và thông báo màn hình khoá (BẢN THỬ)
 * Dự án Apps Script RIÊNG, không dán chung với "Gửi nhắc" đang chạy.
 *
 * 1. Bảng: nối hai chiều các tab công ty của một Google Sheet với tab Vấn đề trong app.
 *    - Bảng sang app: mọi cột. Sửa trên bảng thì vài giây sau app có.
 *    - App sang bảng: chỉ Trạng thái và Phản hồi, chậm nhất 5 phút. Ô nào cả hai nơi cùng sửa thì giữ ô trên bảng,
 *      bản của app được cất lại để chọn trong app, không mất chữ nào.
 *    - Không ghi vào cột công thức, không xoá dòng nào. Việc xong hết thì chuyển cả nhóm xuống dưới dải PHẦN ĐÃ XONG.
 * 2. Thông báo: đến giờ nhắc thì gửi thông báo đẩy tới điện thoại đã bật trong app, kèm số việc hôm nay.
 *
 * Cài: điền BANG, chọn hàm caiDat rồi bấm Chạy. Gỡ: chạy goCaiDat.
 */
var BANG = '';            /* mã bảng (đoạn giữa /d/ và /edit). Không đưa mã thật vào kho mã. */
var GOC = 'thu';          /* 'thu' = dữ liệu bản thử, 'main' = app thật */
/* mục lấy từ bảng nằm ở ngăn riêng trên app thật, để bộ đồng bộ Vấn đề cũ (DongBoVanDe) không đọc nhầm hay ghi chồng */
var NGAN = GOC === 'main' ? 'bang' : 'issues';
var BO_TAB = ['Mẫu'];     /* tab không phải công ty */

var DU_AN = 'kiemke-foremost';
var NEN = 'https://firestore.googleapis.com/v1/projects/' + DU_AN + '/databases/(default)/documents/st_root/' + GOC;
var MUI = 'Asia/Ho_Chi_Minh';
var KHOA_DONG = 'ntm_id', XONG = 'Đã xong';

/* ==================== Cài, gỡ, chạy ==================== */
function caiDat() {
  goCaiDat();
  vapid_();
  ScriptApp.newTrigger('chay').timeBased().everyMinutes(5).create();
  if (BANG && bangBat_()) ScriptApp.newTrigger('khiSuaBang').forSpreadsheet(BANG).onEdit().create();
  chay();
  Logger.log('Đã cài xong. Nối bảng: ' + (bangBat_() ? 'bật' : 'chưa bật') + '. Mở lại app, vào Cài đặt > Thông báo trên điện thoại.');
}
/* App thật: cài xong thì chỉ thông báo chạy; nối bảng bật riêng bằng batBang sau khi đã xem số dòng ở xemTruoc */
function bangBat_() { return GOC !== 'main' || PropertiesService.getScriptProperties().getProperty('bangBat') === '1'; }
function batBang() { PropertiesService.getScriptProperties().setProperty('bangBat', '1'); caiDat(); }
function tatBang() { PropertiesService.getScriptProperties().setProperty('bangBat', '0'); caiDat(); }

/* Đếm trước, KHÔNG ghi gì vào bảng hay app: chạy hàm này, xem nhật ký, rồi mới chạy caiDat */
function xemTruoc() {
  var ss = SpreadsheetApp.openById(BANG), cos = dsach_('companies'), cu = {}; dsach_(NGAN).forEach(function (x) { if (x.src === 'gs') cu[x.id] = x; });
  var kq = { ngan: NGAN, bang: ss.getName(), dangCoTrongApp: Object.keys(cu).length, mucCuTrongApp: NGAN === 'issues' ? 0 : dsach_('issues').length, tabs: [] };
  var tabs = ss.getSheets().filter(function (s) { return BO_TAB.indexOf(s.getName()) < 0 && !s.isSheetHidden(); }).map(docTab_).filter(Boolean), ma = maDong_(ss, tabs);
  tabs.forEach(function (t) {
    var k = kd_(t.ten), c = cos.filter(function (c) { return [c.short, c.name].some(function (n) { n = kd_(n); return n && (n === k || (' ' + n + ' ').indexOf(' ' + k + ' ') >= 0); }); }), g = ma[t.sh.getSheetId()], co = 0, oDoi = 0;
    t.dong.forEach(function (r) { var x = cu[g[r.dong]]; if (!x) return; co++; ['status', 'decision'].forEach(function (z) { var b = x.base || {}; if (String(x[z] || '') !== String(b[z] || '') && r[z] === String(b[z] || '')) oDoi++; }); });
    kq.tabs.push({ ten: t.ten, soViec: t.dong.length, themVaoApp: t.dong.length - co, oSeGhiVaoBang: oDoi, khopCongTy: c.length === 1 });
  });
  Logger.log(JSON.stringify(kq)); return kq;
}
function goCaiDat() { ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); }); }

function chay() {
  var k = LockService.getScriptLock(); if (!k.tryLock(20000)) return;
  try {
    donHenGio_();
    phan_('meta/push', function () { return guiNhac_(true); });
    if (bangBat_()) phan_('meta/sheet', function () { return BANG ? noiBang_(false) : { err: 'Chưa điền mã bảng.' }; });
  } finally { k.releaseLock(); }
}
/* Trình kích hoạt một lần, đặt đúng giờ nhắc */
function henGio() {
  var k = LockService.getScriptLock(); if (!k.tryLock(20000)) return;
  try { phan_('meta/push', function () { return guiNhac_(false); }); } finally { k.releaseLock(); }
}
function khiSuaBang() {
  if (!bangBat_()) return;
  Utilities.sleep(2500); /* đợi mã sẵn có của bảng dời dòng xong */
  var k = LockService.getScriptLock(); if (!k.tryLock(15000)) return;
  try {
    var p = PropertiesService.getScriptProperties(), t = Number(p.getProperty('bangLuc') || 0);
    if (Date.now() - t < 8000) return; /* vừa đồng bộ xong, lượt 5 phút sẽ gom tiếp */
    phan_('meta/sheet', function () { return noiBang_(false); });
  } finally { k.releaseLock(); }
}
/* Chạy một phần, ghi kết quả để app biết còn sống hay đang lỗi */
function phan_(path, fn) {
  var o;
  try { o = fn() || {}; if (!o.err) o.err = ''; } catch (e) { o = { err: String(e && e.message || e).slice(0, 300) }; Logger.log(path + ': ' + o.err); }
  o.at = new Date().toISOString();
  sua_(path, o);
}

/* ==================== Firestore ==================== */
function dau_() { return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }; }
function tuV(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(tuV);
  if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = tuV(f[k]); }); return o; }
  return null;
}
function raV(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'number') return x % 1 === 0 ? { integerValue: String(x) } : { doubleValue: x };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(raV) } };
  if (typeof x === 'object') { var f = {}; Object.keys(x).forEach(function (k) { f[k] = raV(x[k]); }); return { mapValue: { fields: f } }; }
  return { stringValue: String(x) };
}
function doc_(d) { var o = tuV({ mapValue: { fields: d.fields || {} } }); o.id = d.name.split('/').pop(); o._luc = d.updateTime || ''; return o; }
function goi_(url, opt) {
  opt = opt || {}; opt.headers = dau_(); opt.muteHttpExceptions = true;
  var r = UrlFetchApp.fetch(url, opt), c = r.getResponseCode(), t = r.getContentText();
  return { c: c, j: c === 200 && t ? JSON.parse(t) : null, t: t };
}
function dsach_(col) {
  var out = [], tok = '';
  do {
    var r = goi_(NEN + '/' + col + '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''));
    if (r.c !== 200) throw new Error('Đọc ' + col + ' lỗi ' + r.c);
    (r.j.documents || []).forEach(function (d) { out.push(doc_(d)); }); tok = r.j.nextPageToken || '';
  } while (tok);
  return out;
}
function doc1_(path) { var r = goi_(NEN + '/' + path); if (r.c === 404) return null; if (r.c !== 200) throw new Error('Đọc ' + path + ' lỗi ' + r.c); return doc_(r.j); }
function loc_(col, dk) {
  var f = dk.map(function (x) { return { fieldFilter: { field: { fieldPath: x[0] }, op: x[1], value: raV(x[2]) } }; });
  var r = goi_(NEN + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], where: f.length > 1 ? { compositeFilter: { op: 'AND', filters: f } } : f[0] } }) });
  if (r.c !== 200) throw new Error('Lọc ' + col + ' lỗi ' + r.c);
  return r.j.filter(function (x) { return x.document; }).map(function (x) { return doc_(x.document); });
}
/* Chỉ sửa đúng các trường nêu ra. luc: chỉ ghi khi tài liệu chưa bị ai đổi từ lúc đọc; trả về false nếu đã đổi. */
function sua_(path, o, luc) {
  var ks = Object.keys(o), f = {}; ks.forEach(function (k) { f[k] = raV(o[k]); });
  var q = ks.map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(k); }).join('&') + (luc ? '&currentDocument.updateTime=' + encodeURIComponent(luc) : '');
  var r = goi_(NEN + '/' + path + '?' + q, { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ fields: f }) });
  if (r.c === 200) return true;
  if (luc && (r.c === 400 || r.c === 404 || r.c === 409 || r.c === 412)) return false;
  throw new Error('Ghi ' + path + ' lỗi ' + r.c + ': ' + r.t.slice(0, 160));
}
/* Thêm nhiều tài liệu mới trong một lời gọi (tối đa 400 một lượt) */
function themLoat_(ds) {
  for (var i = 0; i < ds.length; i += 400) {
    var w = ds.slice(i, i + 400).map(function (x) { return { update: { name: NEN.replace(/^https:\/\/firestore.googleapis.com\/v1\//, '') + '/' + x[0], fields: raV(x[1]).mapValue.fields }, currentDocument: { exists: false } }; });
    var r = goi_(NEN.replace(/\/st_root\/.*$/, '') + ':commit', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ writes: w }) });
    if (r.c !== 200) throw new Error('Thêm mục mới lỗi ' + r.c + ': ' + r.t.slice(0, 160));
  }
}
function xoa_(path) { goi_(NEN + '/' + path, { method: 'delete' }); }

/* ==================== Phần 1: nối bảng ==================== */
var COT = { tt: /^tt$/i, problem: /^việc$/i, status: /^trạng thái/i, parent: /^thuộc việc/i, level: /^ưu tiên/i, due: /^hạn$/i, ask: /^việc cần làm/i, decision: /^phản hồi/i, amount: /^số tiền/i, info: /^tình hình/i, result: /^kết quả/i, photo: /^tài liệu/i, updated: /^cập nhật/i };
var CAN = ['problem', 'status', 'parent', 'decision', 'updated'];
function gon_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function kd_(s) { return gon_(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
function ngay_(v) { return v instanceof Date && !isNaN(v) ? Utilities.formatDate(v, MUI, 'yyyy-MM-dd') : ''; }

/* Đọc một tab: tìm cột theo tên tiêu đề, nên thêm bớt hay đổi chỗ cột vẫn chạy */
function docTab_(sh) {
  var n = sh.getLastRow(), m = sh.getLastColumn(); if (n < 2 || m < 3) return null;
  var R = sh.getRange(1, 1, n, m), chu = R.getDisplayValues(), gt = R.getValues(), tieu = -1, cot = {}, i, j;
  for (i = 0; i < Math.min(8, n) && tieu < 0; i++) {
    cot = {}; for (j = 0; j < m; j++) Object.keys(COT).forEach(function (k) { if (cot[k] == null && COT[k].test(gon_(chu[i][j]))) cot[k] = j; });
    if (cot.problem != null && cot.status != null) tieu = i;
  }
  if (tieu < 0) return null;
  var thieu = CAN.filter(function (k) { return cot[k] == null; });
  if (thieu.length) throw new Error('Tab "' + sh.getName() + '" thiếu cột ' + thieu.join(', ') + ', chưa nối gì.');
  var lk = cot.photo != null && n > tieu + 1 ? sh.getRange(tieu + 2, cot.photo + 1, n - tieu - 1, 1).getRichTextValues() : [];
  var dong = [], dai = 0;
  for (i = tieu + 1; i < n; i++) {
    var ten = chu[i][cot.problem].trim(); if (!ten) continue;
    if (/^phần đã xong/i.test(ten)) { dai = i + 1; continue; }
    var o = { dong: i + 1, duoi: !!dai };
    Object.keys(COT).forEach(function (k) { o[k] = cot[k] == null ? '' : String(chu[i][cot[k]]).trim(); });
    o.due = cot.due == null ? '' : ngay_(gt[i][cot.due]); o.updated = ngay_(gt[i][cot.updated]);
    var tien = cot.amount == null ? '' : gt[i][cot.amount]; o.amount = typeof tien === 'number' ? tien : null;
    o.photo = link_(lk[i - tieu - 1] && lk[i - tieu - 1][0]);
    dong.push(o);
  }
  return { sh: sh, ten: sh.getName(), cot: cot, dong: dong, dai: dai, tieu: tieu + 1 };
}
function link_(r) {
  if (!r) return ''; var u = r.getLinkUrl();
  if (!u) { var rs = r.getRuns(); for (var i = 0; i < rs.length && !u; i++) u = rs[i].getLinkUrl(); }
  return /^https:\/\//i.test(u || '') ? u : '';
}
/* Mã dòng nằm ẩn trong bảng (developer metadata): đi theo dòng khi dời, sắp xếp hay đổi tên việc, không thêm cột nào */
function maDong_(ss, tabs) {
  var nhanh = maNhanh_(tabs); if (nhanh) return nhanh;
  var map = {}, co = {}; tabs.forEach(function (t) { map[t.sh.getSheetId()] = {}; });
  ss.createDeveloperMetadataFinder().withKey(KHOA_DONG).find().forEach(function (md) {
    var l = md.getLocation(), r = l && l.getRow(); if (!r) return;
    var g = r.getSheet().getSheetId(), v = String(md.getValue()).split(':');
    if (!map[g]) return;
    if (v[0] !== String(g) || co[v[1]] || map[g][r.getRow()]) { md.remove(); return; } /* tab hoặc dòng được nhân đôi */
    co[v[1]] = 1; map[g][r.getRow()] = v[1];
  });
  return map;
}
/* Cách nhanh: dịch vụ Sheets trả mọi mã trong một lời gọi. Có mã trùng hoặc chưa bật dịch vụ thì trả null, để cách chậm dọn. */
function maNhanh_(tabs) {
  if (typeof Sheets === 'undefined') return null;
  try {
    var map = {}, co = {}, sai = false; tabs.forEach(function (t) { map[t.sh.getSheetId()] = {}; });
    var r = Sheets.Spreadsheets.DeveloperMetadata.search({ dataFilters: [{ developerMetadataLookup: { metadataKey: KHOA_DONG } }] }, BANG);
    (r.matchedDeveloperMetadata || []).forEach(function (x) {
      var d = x.developerMetadata, l = d.location && d.location.dimensionRange; if (!l || l.dimension !== 'ROWS') return;
      var g = l.sheetId || 0, v = String(d.metadataValue).split(':'), so = (l.startIndex || 0) + 1; if (!map[g]) return;
      if (v[0] !== String(g) || co[v[1]] || map[g][so]) { sai = true; return; }
      co[v[1]] = 1; map[g][so] = v[1];
    });
    return sai ? null : map;
  } catch (e) { Logger.log('Đọc mã dòng nhanh không được: ' + (e && e.message || e)); return null; }
}
/* Gắn nhiều mã trong một lời gọi; không được thì gắn từng dòng */
function ganLoat_(ds) {
  if (!ds.length) return;
  if (ds.length > 3 && typeof Sheets !== 'undefined') try {
    SpreadsheetApp.flush();
    Sheets.Spreadsheets.batchUpdate({ requests: ds.map(function (x) { var g = x.t.sh.getSheetId();
      return { createDeveloperMetadata: { developerMetadata: { metadataKey: KHOA_DONG, metadataValue: g + ':' + x.id, visibility: 'DOCUMENT', location: { dimensionRange: { sheetId: g, dimension: 'ROWS', startIndex: x.so - 1, endIndex: x.so } } } } }; }) }, BANG);
    return;
  } catch (e) { Logger.log('Gắn mã theo loạt không được: ' + (e && e.message || e)); if (Object.keys(maDongCham_(ds)).length) return; }
  ds.forEach(function (x) { ganMa_(x.t, x.so, x.id); });
}
function maDongCham_(ds) { var n = maNhanh_(ds.map(function (x) { return x.t; })), o = {}; if (n) ds.forEach(function (x) { if (n[x.t.sh.getSheetId()][x.so] === x.id) o[x.id] = 1; }); return o; }
function ganMa_(t, so, id) { t.sh.getRange(so + ':' + so).addDeveloperMetadata(KHOA_DONG, t.sh.getSheetId() + ':' + id, SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT); }

function noiBang_(ep) {
  var ss = SpreadsheetApp.openById(BANG), P = PropertiesService.getScriptProperties(), kq = { url: ss.getUrl(), ten: ss.getName() };
  var moc = P.getProperty('appMoc') || '', app = loc_(NGAN, [['appAt', 'GREATER_THAN', moc]]);
  /* mỗi giờ so lại toàn bộ một lần, phòng khi đồng hồ điện thoại chạy lệch */
  var gio = Utilities.formatDate(new Date(), MUI, 'yyyyMMddHH'); if (P.getProperty('bangGio') !== gio) ep = true;
  for (var vong = 0; vong < 4; vong++) {
    var tabs = ss.getSheets().filter(function (s) { return BO_TAB.indexOf(s.getName()) < 0 && !s.isSheetHidden(); }).map(docTab_).filter(Boolean);
    var bam = bam_(tabs.map(function (t) { return [t.ten, t.dong, t.dai]; }));
    if (!ep && !vong && !app.length && P.getProperty('bangBam') === bam) return kq;
    var ghi = motVong_(ss, tabs);
    kq.tabs = tabs.map(function (t) { return { ten: t.ten, so: t.dong.length, khop: !!t.mst }; });
    if (!ghi) { P.setProperty('bangBam', bam); break; }
    SpreadsheetApp.flush();
  }
  var m = app.reduce(function (a, x) { return x.appAt > a ? x.appAt : a; }, moc);
  if (m > moc) P.setProperty('appMoc', m);
  P.setProperty('bangLuc', String(Date.now())); P.setProperty('bangGio', gio);
  return kq;
}
function bam_(x) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(x), Utilities.Charset.UTF_8)); }

/* Một vòng: so từng ô Trạng thái, Phản hồi với lần đồng bộ trước. Trả về true nếu có ghi vào bảng (cần đọc lại). */
function motVong_(ss, tabs) {
  var ma = maDong_(ss, tabs), cu = {}, dung = {}, cos = dsach_('companies'), ghi = false, nay = new Date().toISOString();
  dsach_(NGAN).forEach(function (x) { if (x.src === 'gs') cu[x.id] = x; });
  tabs.forEach(function (t) {
    var k = kd_(t.ten), c = cos.filter(function (c) { return [c.short, c.name].some(function (n) { n = kd_(n); return n && (n === k || (' ' + n + ' ').indexOf(' ' + k + ' ') >= 0); }); });
    t.mst = c.length === 1 ? String(c[0].mst || '').replace(/[^0-9]/g, '') : ''; t.cty = c.length === 1 ? c[0].id : '';
    var g = ma[t.sh.getSheetId()];
    t.dong.forEach(function (r) { var id = g[r.dong]; if (id && !dung[id]) { r.id = id; dung[id] = 1; } });
  });
  tabs.forEach(function (t) {
    var g = t.sh.getSheetId(), mo = Object.keys(cu).map(function (id) { return cu[id]; }).filter(function (x) { return x.gid === g && !dung[x.id]; });
    if (!t.dong.length && mo.length) throw new Error('Tab "' + t.ten + '" đang trống, chưa đồng bộ để tránh mất việc.');
    var gan = [];
    t.dong.forEach(function (r) {
      if (r.id) return;
      /* dòng mất mã (bị cắt dán sang chỗ khác): nhận lại theo tên việc và việc chính */
      var h = mo.filter(function (x) { return !dung[x.id] && kd_(x.problem) === kd_(r.problem) && kd_(x.cha) === kd_(r.parent); })[0] || mo.filter(function (x) { return !dung[x.id] && kd_(x.problem) === kd_(r.problem); })[0];
      r.id = h ? h.id : 'gs_' + Utilities.getUuid().replace(/-/g, '').slice(0, 12); dung[r.id] = 1; gan.push({ t: t, so: r.dong, id: r.id });
    });
    ganLoat_(gan);
    var theoTen = {}; t.dong.forEach(function (r) { if (!r.parent) theoTen[kd_(r.problem)] = theoTen[kd_(r.problem)] || r.id; });
    var doiTT = [], themMoi = [];
    t.dong.forEach(function (r, i) {
      var x = cu[r.id], b = x && x.base || {}, moi = { src: 'gs', gid: g, tab: t.ten, company: t.mst, cty: t.cty, tt: r.tt, ord: i, duoi: r.duoi, problem: r.problem, cha: r.parent, parent: r.parent ? theoTen[kd_(r.parent)] || '' : '', level: r.level, due: r.due, ask: r.ask, amount: r.amount, info: r.info, result: r.result, photo: r.photo, updated: r.updated, gone: false };
      var base = { status: b.status == null ? r.status : b.status, decision: b.decision == null ? r.decision : b.decision }, lech = null, ra = {};
      if (!x) { moi.status = base.status = r.status; moi.decision = base.decision = r.decision; }
      else ['status', 'decision'].forEach(function (k) {
        var s = r[k], a = String(x[k] == null ? '' : x[k]), c = base[k];
        if (s === a) { base[k] = s; return; }
        if (a === c) { moi[k] = base[k] = s; return; }                       /* chỉ bảng đổi */
        if (s === c) {                                                       /* chỉ app đổi: ghi vào đúng ô đó */
          var o = t.sh.getRange(r.dong, t.cot[k] + 1);
          if (o.getDisplayValue().trim() !== s || t.sh.getRange(r.dong, t.cot.problem + 1).getDisplayValue().trim() !== r.problem) return; /* vừa có người sửa, để lượt sau */
          /* ghi dạng chữ: "30/12" không thành ngày, "=..." không thành công thức */
          if (k === 'status') o.setValue(a); else o.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(a).build());
          t.sh.getRange(r.dong, t.cot.updated + 1).setValue(homNay_());
          base[k] = a; ra[k] = 1; ghi = true; if (k === 'status') { r.status = a; doiTT.push(r.id); }
          return;
        }
        lech = lech || { at: nay }; lech[k] = a; moi[k] = base[k] = s;         /* cả hai cùng đổi: giữ ô trên bảng, cất bản của app */
      });
      if (lech) moi.lech = lech;
      moi.base = base;
      var khac = {}; Object.keys(moi).forEach(function (k) { if (!x || JSON.stringify(x[k] === undefined ? null : x[k]) !== JSON.stringify(moi[k] === undefined ? null : moi[k])) khac[k] = moi[k]; });
      if (Object.keys(khac).length) {
        khac.syncedAt = nay;
        if (!x) { themMoi.push([NGAN + '/' + r.id, khac]); return; }
        var dung2 = x && ('status' in khac || 'decision' in khac || 'lech' in khac);
        if (!sua_(NGAN + '/' + r.id, khac, dung2 ? x._luc : '')) { /* app vừa đổi tiếp: không đè, chỉ ghi nhận phần đã vào bảng */
          delete khac.status; delete khac.decision; delete khac.lech;
          khac.base = {}; ['status', 'decision'].forEach(function (k) { khac.base[k] = ra[k] ? base[k] : b[k] == null ? '' : b[k]; });
          sua_(NGAN + '/' + r.id, khac); ghi = true;
        }
      }
    });
    themLoat_(themMoi);
    mo.forEach(function (x) { if (!dung[x.id] && !x.gone) sua_(NGAN + '/' + x.id, { gone: true, syncedAt: nay }); });
    if (doiTT.length && doiNhom_(t, doiTT)) ghi = true;
  });
  return ghi;
}
function homNay_() { var p = Utilities.formatDate(new Date(), MUI, 'yyyy-MM-dd').split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

/* Xong hết thì cả nhóm (việc chính và việc con) xuống ngay dưới dải PHẦN ĐÃ XONG; mở lại một việc thì cả nhóm lên cuối phần đang mở */
function doiNhom_(t, ids) {
  if (!t.dai) return false;
  var nhom = [], cua = {};
  t.dong.forEach(function (r) {
    var k = kd_(r.parent), g = r.parent && nhom.filter(function (n) { return n.ten === k; })[0];
    if (!g) { g = { ten: kd_(r.problem), d: [] }; nhom.push(g); }
    g.d.push(r); cua[r.id] = g;
  });
  var can = nhom.filter(function (g) { return ids.some(function (id) { return cua[id] === g; }); }).filter(function (g) {
    var het = g.d.every(function (r) { return r.status === XONG; }); g.len = !het; return het !== g.d[0].duoi;
  });
  if (!can.length) return false;
  /* mỗi vòng dời một nhóm rồi đọc lại bảng, để số dòng luôn đúng */
  var g = can[0], a = g.d[0].dong, n = g.d.length;
  if (g.d.some(function (r, i) { return r.dong !== a + i; })) { Logger.log('Nhóm "' + g.d[0].problem + '" không nằm liền nhau, để nguyên chỗ.'); return false; }
  var dich = t.dai + 1;
  if (g.len) { dich = t.tieu + 1; t.dong.forEach(function (r) { if (!r.duoi) dich = r.dong + 1; }); }
  t.sh.moveRows(t.sh.getRange(a + ':' + (a + n - 1)), dich);
  return true;
}

/* ==================== Phần 2: thông báo đẩy ==================== */
function gioMay_(ms) { return Utilities.formatDate(new Date(ms), MUI, "yyyy-MM-dd'T'HH:mm"); }
/* Dấu của lần nhắc: đã gửi cho đúng dấu này thì không gửi lại */
function dauNhac_(t, now, lai) {
  if (!t || t.done || !t.remindAt) return '';
  var r = String(t.remindAt).slice(0, 16), h = now.slice(0, 10);
  if (r > now) return '';
  if (lai && r.slice(0, 10) < h) { var k = h + r.slice(10); return k <= now ? k : ''; }
  return r >= gioMay_(Date.now() - 12 * 36e5) ? r : '';
}
function guiNhac_(henTruoc) {
  var P = PropertiesService.getScriptProperties(), v = vapid_(), kq = { pub: v.pub };
  var may = dsach_('push'); kq.may = may.length;
  var st = doc1_('meta/push') || {}, rc = doc1_('meta/remind') || {};
  if (!may.length) return kq;
  var luc = Date.now(), now = gioMay_(luc), toi = gioMay_(luc + 5 * 6e4), lai = !!rc.repeatDaily;
  var tu = lai ? '2000' : gioMay_(luc - 12 * 36e5), ds = loc_('todos', [['remindAt', 'GREATER_THAN_OR_EQUAL', tu], ['remindAt', 'LESS_THAN_OR_EQUAL', toi]]);
  var gui = ds.filter(function (t) { var k = dauNhac_(t, now, lai); return k && t.pushFor !== k; });
  var thu = st.test && st.test !== st.tested, loi = '';
  if (gui.length || thu) {
    var hom = now.slice(0, 10), mo = loc_('todos', [['done', 'EQUAL', false]]), so = mo.filter(function (t) { return (t.due && t.due <= hom) || t.myDay === hom || String(t.remindAt || '').slice(0, 10) === hom; }).length;
    var cos = {}; dsach_('companies').forEach(function (c) { cos[c.id] = c.short || String(c.name || '').replace(/^CÔNG TY (TNHH|CỔ PHẦN|CP)\s*/i, ''); });
    gui.forEach(function (t) {
      var ten = t.company === 'me' ? 'Cá nhân' : cos[t.company] || '', han = t.due ? (t.due === hom ? 'Hạn hôm nay' : 'Hạn ' + t.due.split('-').reverse().join('/')) : '';
      var ok = phat_(may, { t: t.title || 'Việc cần làm', b: [ten, han].filter(Boolean).join(' · ') || 'Đến giờ nhắc', id: t.id, n: so }, v);
      if (ok.duoc) sua_('todos/' + t.id, { pushFor: dauNhac_(t, now, lai), pushAt: new Date().toISOString() }); else loi = ok.loi;
    });
    if (thu) { var o = phat_(may, { t: 'Notebook TM', b: 'Thông báo thử đã tới điện thoại này', id: '', n: so }, v); kq.tested = st.test; if (!o.duoc) loi = o.loi; }
  }
  if (loi) kq.err = loi;
  if (henTruoc) ds.filter(function (t) { return !t.done && String(t.remindAt).slice(0, 16) > now && t.pushFor !== String(t.remindAt).slice(0, 16); })
    .map(function (t) { return String(t.remindAt).slice(0, 16); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 5)
    .forEach(function (x) { var p = x.split(/[-T:]/).map(Number); ScriptApp.newTrigger('henGio').timeBased().at(new Date(p[0], p[1] - 1, p[2], p[3], p[4], 2)).create(); });
  return kq;
}
function donHenGio_() { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'henGio') ScriptApp.deleteTrigger(t); }); }
function phat_(may, o, v) {
  var duoc = 0, loi = '';
  may.forEach(function (m) {
    if (!/^https:\/\//.test(m.endpoint || '') || m.chet) return;
    try {
      var g = new URL_(m.endpoint).goc, than = maHoa_(JSON.stringify(o), m.p256dh, m.auth);
      var r = UrlFetchApp.fetch(m.endpoint, { method: 'post', contentType: 'application/octet-stream', payload: than, muteHttpExceptions: true,
        headers: { 'Content-Encoding': 'aes128gcm', TTL: '43200', Urgency: 'high', Authorization: 'vapid t=' + jwt_(g, v) + ', k=' + v.pub } });
      var c = r.getResponseCode();
      if (c >= 200 && c < 300) duoc++;
      else if (c === 404 || c === 410) { m.chet = true; xoa_('push/' + m.id); loi = 'Một điện thoại đã tắt thông báo, cần bật lại trong app.'; }
      else loi = 'Máy chủ thông báo trả lỗi ' + c + ': ' + r.getContentText().slice(0, 120);
    } catch (e) { loi = String(e && e.message || e).slice(0, 200); }
  });
  return { duoc: duoc, loi: loi || (duoc ? '' : 'Chưa có điện thoại nào nhận được.') };
}
function URL_(u) { var m = /^(https:\/\/[^\/]+)/.exec(u); this.goc = m ? m[1] : ''; }

/* ---------- Khoá và mã hoá thông báo đẩy (chuẩn RFC 8291, 8292), viết thẳng vì Apps Script không có sẵn ---------- */
var Pp = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), Nn = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
var G0 = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
var B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3);
function md_(a, m) { var r = a % m; return r < B0 ? r + m : r; }
function nd_(a, m) { var x = md_(a, m), y = m, u = B1, v = B0; while (x > B1) { var q = y / x, t = y - q * x; y = x; x = t; t = v - q * u; v = u; u = t; } return md_(u, m); }
/* nhân điểm theo toạ độ Jacobi, chỉ nghịch đảo một lần */
function dbl_(p) { var X = p[0], Y = p[1], Z = p[2]; if (!Z) return p; var d = md_(Z * Z, Pp), g = md_(Y * Y, Pp), b = md_(X * g, Pp), a = md_(B3 * (X - d) * (X + d), Pp), x = md_(a * a - BigInt(8) * b, Pp);
  return [x, md_(a * (BigInt(4) * b - x) - BigInt(8) * g * g, Pp), md_((Y + Z) * (Y + Z) - g - d, Pp)]; }
function add_(p, q) { if (!p[2]) return q; if (!q[2]) return p; var z1 = md_(p[2] * p[2], Pp), z2 = md_(q[2] * q[2], Pp), u1 = md_(p[0] * z2, Pp), u2 = md_(q[0] * z1, Pp), s1 = md_(p[1] * q[2] * z2, Pp), s2 = md_(q[1] * p[2] * z1, Pp);
  if (u1 === u2) return s1 === s2 ? dbl_(p) : [B1, B1, B0];
  var h = u2 - u1, i = md_(BigInt(4) * h * h, Pp), j = md_(h * i, Pp), r = md_(B2 * (s2 - s1), Pp), v = md_(u1 * i, Pp), x = md_(r * r - j - B2 * v, Pp);
  return [x, md_(r * (v - x) - B2 * s1 * j, Pp), md_(B2 * p[2] * q[2] * h, Pp)]; }
function nhan_(k, P) { var R = [B1, B1, B0], A = [P[0], P[1], B1]; while (k > B0) { if (k & B1) R = add_(R, A); A = dbl_(A); k >>= B1; } var z = nd_(R[2], Pp), z2 = md_(z * z, Pp); return [md_(R[0] * z2, Pp), md_(R[1] * z2 * z, Pp)]; }
function b2n_(b) { var s = '0x'; b.forEach(function (x) { s += ('0' + (x & 255).toString(16)).slice(-2); }); return BigInt(s); }
function n2b_(n) { var s = n.toString(16); while (s.length < 64) s = '0' + s; var o = []; for (var i = 0; i < 64; i += 2) o.push(parseInt(s.substr(i, 2), 16)); return o; }
function kd8_(b) { return b.map(function (x) { return x & 255; }); }
function kd_s_(b) { return b.map(function (x) { x &= 255; return x > 127 ? x - 256 : x; }); } /* Apps Script dùng byte có dấu */
function sha_(b) { return kd8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, kd_s_(b))); }
function hmac_(k, b) { return kd8_(Utilities.computeHmacSha256Signature(kd_s_(b), kd_s_(k))); }
function utf_(s) { return kd8_(Utilities.newBlob(s).getBytes()); }
function b64_(b) { return Utilities.base64EncodeWebSafe(kd_s_(b)).replace(/=+$/, ''); }
function ub64_(s) { s = String(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); while (s.length % 4) s += '='; return kd8_(Utilities.base64DecodeWebSafe(s)); }
/* số ngẫu nhiên: trộn nhiều mã UUID v4 (máy chủ Google sinh bằng bộ ngẫu nhiên an toàn) */
function ngau_(them) { var s = (them || '') + Date.now(); for (var i = 0; i < 6; i++) s += Utilities.getUuid(); return sha_(utf_(s)); }
function khoaMoi_() { var d; do { d = b2n_(ngau_('k')); } while (d <= B0 || d >= Nn); var Q = nhan_(d, G0); return { d: d, pub: [4].concat(n2b_(Q[0]), n2b_(Q[1])) }; }
function vapid_() {
  var P = PropertiesService.getScriptProperties(), d = P.getProperty('vapidD'), p = P.getProperty('vapidP');
  if (!d || !p) { var k = khoaMoi_(); d = b64_(n2b_(k.d)); p = b64_(k.pub); P.setProperty('vapidD', d); P.setProperty('vapidP', p); }
  return { d: b2n_(ub64_(d)), pub: p };
}
function ky_(b, d) {
  var z = b2n_(sha_(b)), k, r, s;
  do { k = md_(b2n_(hmac_(n2b_(d), n2b_(z).concat(ngau_('n')))), Nn); if (!k) continue; r = md_(nhan_(k, G0)[0], Nn); s = md_(nd_(k, Nn) * (z + r * d), Nn); } while (!k || !r || !s);
  return n2b_(r).concat(n2b_(s));
}
function jwt_(aud, v) {
  var a = b64_(utf_(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64_(utf_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://tm01-accounting.web.app' })));
  return a + '.' + b64_(ky_(utf_(a), v.d));
}
function maHoa_(s, p256dh, auth) {
  var U = ub64_(p256dh), A = ub64_(auth), K = khoaMoi_(), muoi = ngau_('s').slice(0, 16);
  if (U.length !== 65 || U[0] !== 4) throw new Error('Khoá của điện thoại không đúng, cần tắt rồi bật lại thông báo.');
  var x = b2n_(U.slice(1, 33)), y = b2n_(U.slice(33)), S = n2b_(nhan_(K.d, [x, y])[0]);
  if (md_(y * y - (x * x * x - B3 * x + BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b')), Pp) !== B0) throw new Error('Khoá của điện thoại không hợp lệ.');
  var ikm = hmac_(hmac_(A, S), utf_('WebPush: info').concat([0], U, K.pub, [1])), prk = hmac_(muoi, ikm);
  var cek = hmac_(prk, utf_('Content-Encoding: aes128gcm').concat([0, 1])).slice(0, 16), nc = hmac_(prk, utf_('Content-Encoding: nonce').concat([0, 1])).slice(0, 12);
  return kd_s_(muoi.concat([0, 0, 16, 0, 65], K.pub, gcm_(cek, nc, utf_(s).concat([2]))));
}
var SB = null;
function sbox_() { if (SB) return SB; SB = []; var p = 1, q = 1; do { p = p ^ ((p << 1) & 255) ^ (p & 128 ? 27 : 0); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; var x = q; x ^= (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4); SB[p] = (x ^ 99) & 255; } while (p !== 1); SB[0] = 99; return SB; }
function aes_(k) {
  var S = sbox_(), w = k.slice(), rc = 1, i, j; for (i = 16; i < 176; i += 4) { var t = w.slice(i - 4, i); if (i % 16 === 0) { t = [S[t[1]] ^ rc, S[t[2]], S[t[3]], S[t[0]]]; rc = rc << 1 ^ (rc & 128 ? 283 : 0); } for (j = 0; j < 4; j++) w[i + j] = w[i + j - 16] ^ t[j]; }
  function x2(a) { return (a << 1 ^ (a & 128 ? 27 : 0)) & 255; }
  return function (b) { var s = b.map(function (x, i) { return x ^ w[i]; }); for (var r = 1; r <= 10; r++) { var n = []; for (var i = 0; i < 16; i++) n[i] = S[s[(i + 4 * (i % 4)) % 16]];
    if (r < 10) for (var c = 0; c < 16; c += 4) { var a = n.slice(c, c + 4), e = a[0] ^ a[1] ^ a[2] ^ a[3]; for (var j = 0; j < 4; j++) n[c + j] = a[j] ^ e ^ x2(a[j] ^ a[(j + 1) % 4]); }
    s = n.map(function (x, i) { return x ^ w[r * 16 + i]; }); } return s; };
}
function gcm_(k, iv, p) {
  var E = aes_(k), Z = []; for (var i = 0; i < 16; i++) Z.push(0);
  var R = BigInt('0xe1000000000000000000000000000000'), H = b2n_(E(Z));
  function mul(x) { var z = B0, v = H; for (var i = 127; i >= 0; i--) { if (x >> BigInt(i) & B1) z ^= v; v = v & B1 ? v >> B1 ^ R : v >> B1; } return z; }
  function ctr(n) { return E(iv.concat([n >> 24 & 255, n >> 16 & 255, n >> 8 & 255, n & 255])); }
  var c = [], y = B0; for (i = 0; i < p.length; i += 16) { var ks = ctr(2 + i / 16), b = p.slice(i, i + 16).map(function (x, j) { return x ^ ks[j]; }); c = c.concat(b); while (b.length < 16) b.push(0); y = mul(y ^ b2n_(b)); }
  y = mul(y ^ BigInt(p.length * 8)); var g = y.toString(16); while (g.length < 32) g = '0' + g; var j0 = ctr(1), tag = []; for (i = 0; i < 16; i++) tag.push(parseInt(g.substr(i * 2, 2), 16) ^ j0[i]);
  return c.concat(tag);
}
