/**
 * Sổ tay kế toán · Đồng bộ trang Vấn đề (thêm vào cùng dự án Apps Script với Code.gs)
 * - Trang tính đầu tiên của bảng đồng bộ: Claude ghi vấn đề, kết quả. Hàm này chép sang Firestore st_root/main/issues.
 * - Tab QuyetDinh: chép hướng xử lý và trạng thái Sếp đổi trong app ra đây để Claude đọc. Không sửa tab này bằng tay.
 * - Không bao giờ ghi đè hướng xử lý trong app, không xóa mục nào.
 * - Trạng thái đổi trên app được giữ; bảng chỉ ghi đè trạng thái khi chính ô trạng thái trong bảng đổi sang giá trị khác.
 * Cài: điền mã bảng vào BANG_VAN_DE, chọn hàm caiDongBo rồi bấm Chạy. Gỡ: chạy goDongBo.
 * Dùng lại list(), patch(), toV(), hdr(), BASE có sẵn trong Code.gs.
 */
var BANG_VAN_DE = '';
var VD_COT = ['no', 'status', 'level', 'problem', 'ask', 'amount', 'proposal', 'result', 'source', 'updated', 'photo'];
var VD_CONG_TY = 12; /* cột M: MST công ty, để app xếp mục vào đúng công ty */

function caiDongBo() {
  goDongBo();
  dongBoVanDe();
  ScriptApp.newTrigger('dongBoVanDe').timeBased().everyMinutes(5).create();
  Logger.log('Đã cài: cứ 5 phút đồng bộ trang Vấn đề một lần.');
}
function goDongBo() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dongBoVanDe') ScriptApp.deleteTrigger(t); });
}

function vdMa_(no) { return ('0000' + no).slice(-4); }
function vdNgay_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
/* Đọc bảng: bỏ dòng không có số thứ tự hợp lệ; số trùng thì dừng, không đoán. */
function vdDoc_(values) {
  var out = [], seen = {};
  values.slice(1).forEach(function (r) {
    var no = Number(r[0]);
    if (!no || no !== Math.floor(no) || no < 1) return;
    if (seen[no]) throw new Error('Số ' + no + ' bị trùng trong bảng đồng bộ, chưa đồng bộ gì.');
    seen[no] = 1;
    var o = {};
    VD_COT.forEach(function (k, i) { o[k] = k === 'updated' ? vdNgay_(r[i]) : String(r[i] == null ? '' : r[i]).trim(); });
    o.no = no;
    o.amount = r[5] === '' || r[5] == null ? null : Number(r[5]);
    if (o.amount !== null && isNaN(o.amount)) throw new Error('Số tiền ở mục ' + no + ' không phải là số, chưa đồng bộ gì.');
    o.company = String(r[VD_CONG_TY] == null ? '' : r[VD_CONG_TY]).replace(/[^0-9]/g, '');
    if (!o.company) throw new Error('Mục ' + no + ' chưa có MST công ty, chưa đồng bộ gì.');
    out.push({ id: vdMa_(no), data: o, oldDecision: String(r[11] == null ? '' : r[11]).trim() });
  });
  return out;
}

function dongBoVanDe() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try { vdChay_(); } finally { lock.releaseLock(); }
}
function vdChay_() {
  var ss = SpreadsheetApp.openById(BANG_VAN_DE), props = PropertiesService.getScriptProperties();
  var values = ss.getSheets()[0].getDataRange().getValues();
  var hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(values), Utilities.Charset.UTF_8));
  var hour = Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH');
  var changed = props.getProperty('vdHash') !== hash;

  /* 1. bảng sang app: chỉ sửa trường nào khác */
  if (changed) {
    var rows = vdDoc_(values), cur = {};
    list('issues').forEach(function (x) { cur[x.id] = x; });
    rows.forEach(function (r) {
      var old = cur[r.id] || {}, diff = {};
      VD_COT.concat(['company']).forEach(function (k) {
        var a = r.data[k], b = old[k] === undefined ? (k === 'amount' ? null : '') : old[k];
        if (k === 'status' && old.statusAt && (old.sheetStatus === undefined || a === old.sheetStatus)) return; /* app đã đổi, bảng chưa đổi: giữ của app */
        if (!cur[r.id] || a !== b) diff[k] = a;
      });
      if (old.sheetStatus !== r.data.status) diff.sheetStatus = r.data.status;
      if (r.oldDecision && !old.decision && !old.decisionAt) diff.decision = r.oldDecision;
      if (Object.keys(diff).length) { diff.syncedAt = new Date().toISOString(); patch('issues/' + r.id, diff); }
    });
    props.setProperty('vdHash', hash);
  }

  /* 2. app sang bảng: 2 ngày gần đây mỗi lần chạy, đủ tất cả mỗi giờ một lần */
  var full = changed || props.getProperty('vdHour') !== hour;
  var since = new Date(Date.now() - 2 * 864e5).toISOString();
  var docs = full ? list('issues') : vdMoi_('decisionAt', since).concat(vdMoi_('statusAt', since));
  vdGhiQuyetDinh_(ss, docs);
  if (full) props.setProperty('vdHour', hour);
}
function vdMoi_(field, since) {
  var url = BASE.replace(/\/$/, '') + ':runQuery';
  var q = { structuredQuery: { from: [{ collectionId: 'issues' }], where: { fieldFilter: { field: { fieldPath: field }, op: 'GREATER_THAN', value: { stringValue: since } } } } };
  var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(q), headers: hdr(), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Đọc ' + field + ' lỗi ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText()).filter(function (x) { return x.document; }).map(function (x) { return docOf(x.document); });
}
function vdGhiQuyetDinh_(ss, docs) {
  var sh = ss.getSheetByName('QuyetDinh') || ss.insertSheet('QuyetDinh', 1);
  var head = ['Số', 'Hướng xử lý', 'Ghi lúc', 'Người ghi', 'Trạng thái trên app', 'Đổi lúc', 'Người đổi'], old = sh.getDataRange().getValues(), map = {};
  old.slice(1).forEach(function (r) { if (r[0]) map[Number(r[0])] = head.map(function (h, i) { return i ? String(r[i] == null ? '' : r[i]) : Number(r[0]); }); });
  var before = JSON.stringify(map);
  docs.forEach(function (x) {
    if (!(x.decision || x.decisionAt || x.statusAt)) return;
    var no = x.no || Number(x.id);
    map[no] = [no, String(x.decision || ''), String(x.decisionAt || ''), String(x.decisionBy || ''), x.statusAt ? String(x.status || '') : '', String(x.statusAt || ''), String(x.statusBy || '')];
  });
  if (JSON.stringify(map) === before && old[0][0] === 'Số' && old[0].length >= head.length) return;
  var rows = [head].concat(Object.keys(map).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return map[k]; }));
  /* định dạng chữ để nội dung bắt đầu bằng dấu = không thành công thức */
  sh.getRange(1, 1, rows.length, head.length).setNumberFormat('@').setValues(rows);
}
