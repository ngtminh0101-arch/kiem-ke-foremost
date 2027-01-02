/*
 * Đọc một câu thành việc: hạn, giờ nhắc, lặp lại, công ty. Chạy ngay trên máy, không gửi chữ đi đâu.
 * docCau('gửi bảng lương mai 9h foremost', {now, cos, bo}) -> {title, due, rem, rep, co, coOpts}
 */
(function () {
  'use strict';
  function z(n) { return ('0' + n).slice(-2); }
  function iso(d) { return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function cong(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  /* bỏ dấu từng chữ một, độ dài không đổi nên vị trí vẫn khớp với câu gốc */
  function bo1(c) { if (c === 'đ' || c === 'Đ') return 'd'; var x = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return x.length === 1 ? x : c; }
  function phang(s) { var o = ''; for (var i = 0; i < s.length; i++) o += bo1(s[i]); return o; }
  var THU = { 'hai': 1, 'ba': 2, 'tu': 3, 'nam': 4, 'sau': 5, 'bay': 6, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6 };
  var AM = /^(b|c|ch|d|g|gh|gi|h|k|kh|l|m|n|ng|ngh|nh|p|ph|qu|r|s|t|th|tr|v|x)?[aeiouy]{1,3}(c|ch|m|n|ng|nh|p|t)?$/;
  function ten(s) { return String(s || '').replace(/^CÔNG TY (TNHH|CỔ PHẦN|CP)\s*/i, '').replace(/\s+/g, ' ').trim(); }
  function rx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  window.docCau = function (cau, o) {
    o = o || {}; var S = String(cau || '').normalize('NFC'), F = phang(S), now = o.now || new Date(), T = new Date(now.getFullYear(), now.getMonth(), now.getDate()), B = o.bo || {};
    var khongDau = /^[\x00-\x7f]*$/.test(S), dung = [], r = { title: S.trim(), due: '', rem: '', rep: '', co: null, coOpts: [] };
    function trong(a, b) { return dung.some(function (x) { return a < x[1] && b > x[0]; }); }
    function lay(a, b) { dung.push([a, b]); }
    /* tìm mẫu trên câu đã bỏ dấu, đúng ranh giới từ; chu: dạng có dấu phải khớp, trừ khi cả câu gõ không dấu */
    function tim(mau, chu) {
      var re = new RegExp('(^|[^a-z0-9/])(' + mau + ')(?![a-z0-9]|/\\d)', 'g'), m;
      while ((m = re.exec(F))) {
        var a = m.index + m[1].length, b = a + m[2].length, g = S.slice(a, b).toLowerCase();
        re.lastIndex = a + 1;
        if (trong(a, b)) continue;
        if (chu && !khongDau && !chu.test(g)) continue;
        return { a: a, b: b, m: m.slice(2), g: g, truoc: F.slice(0, a).replace(/./g, function (c, i) { return trong(i, i + 1) ? '_' : c; }), sau: F.slice(b) };
      }
      return null;
    }
    function buoi(x) { return x === 'sang' ? 's' : x === 'trua' ? 't' : x === 'chieu' ? 'c' : x === 'toi' || x === 'dem' ? 'o' : ''; }
    var GIAY = /(?:^|\s)(hoa don|hd|phieu|chung tu|sao ke|hop dong|bien ban|cong van|so|ky|quy|thang|t)\s*(ngay\s*)?$/;
    var due = null, bu = '', rep = '', x, k;

    /* ---- lặp lại ---- */
    if (!B.rep) {
      if ((x = tim('moi (thu (?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat)', /^mỗi (thứ|chủ nhật)/))) { rep = 'weekly'; lay(x.a, x.a + 3); }
      else if ((x = tim('(?:hang|moi) (ngay|tuan|thang|quy|nam)', /^(hằng|hàng|mỗi) (ngày|tuần|tháng|quý|năm)$/))) { rep = { ngay: 'daily', tuan: 'weekly', thang: 'monthly', quy: 'quarterly', nam: 'yearly' }[x.m[1]]; lay(x.a, x.b); }
    }
    /* ---- hạn ---- */
    if (!B.due) {
      var BU = '(?:(sang|trua|chieu|toi) )?', DAU = '(?:(?:truoc ngay|truoc|han nop|han|den ngay|vao ngay|vao|ngay) )?';
      if ((x = tim(DAU + '(\\d{1,2})[/\\-.](\\d{1,2})(?:[/\\-.](\\d{4}|\\d{2}))?')) && !(!/^(truoc|han|den|vao)/.test(x.m[0]) && GIAY.test(x.truoc)) && !(x.m[0].indexOf('.') >= 0 && !x.m[3])) {
        var D = +x.m[1], M = +x.m[2], Y = x.m[3] ? +x.m[3] + (x.m[3].length === 2 ? 2000 : 0) : T.getFullYear(), d = new Date(Y, M - 1, D);
        if (M >= 1 && M <= 12 && d.getDate() === D && d.getMonth() === M - 1) { if (!x.m[3] && d < T) d = new Date(Y + 1, M - 1, D); due = d; lay(x.a, x.b); }
      }
      if (!due && (x = tim(DAU + '(\\d{1,2}) thang (sau|toi|nay|\\d{1,2})(?: nam (\\d{4}))?', /tháng/)) && /^(truoc|han|den|vao|ngay)/.test(x.m[0]) && !GIAY.test(x.truoc.replace(/thang\s*$/, ''))) {
        var n = +x.m[1], th = /\d/.test(x.m[2]) ? +x.m[2] - 1 : T.getMonth() + (x.m[2] === 'nay' ? 0 : 1), d2 = new Date(x.m[3] ? +x.m[3] : T.getFullYear(), th, n);
        if (d2.getDate() === n && th < 24) { if (/\d/.test(x.m[2]) && !x.m[3] && d2 < T) d2 = new Date(T.getFullYear() + 1, th, n); due = d2; lay(x.a, x.b); }
      }
      if (!due && (x = tim(BU + '(hom nay|nay)', /(hôm nay|(sáng|trưa|chiều|tối) nay)$/)) && (x.m[2] === 'hom nay' || x.m[1])) { due = T; bu = buoi(x.m[1]); lay(x.a, x.b); }
      if (!due) { var re = tim(BU + '(ngay mai|mai)', /(ngày mai|mai)$/);
        if (re && re.m[2] === 'mai' && !re.m[1]) { var ng = S.slice(re.a, re.b); if (/(^|\s)(chi|anh|em|co|chu|bac|ba|ong|ban|ms|mr|thuong|khuyen|hoa|gap|goi) $/.test(re.truoc) || (ng === 'Mai' && re.a > 0)) re = null; }
        if (re) { due = cong(T, 1); bu = buoi(re.m[1]); lay(re.a, re.b); } }
      if (!due && (x = tim(BU + '(ngay kia|ngay mot|ngay mot)', /(ngày kia|ngày mốt)$/))) { due = cong(T, 2); bu = buoi(x.m[1]); lay(x.a, x.b); }
      if (!due && (x = tim('(?:sau )?(\\d{1,3}) (ngay|tuan|thang) nua|sau (\\d{1,3}) (ngay|tuan)', /(ngày|tuần|tháng)/))) { var s = +(x.m[1] || x.m[3]), u = x.m[2] || x.m[4]; due = u === 'ngay' ? cong(T, s) : u === 'tuan' ? cong(T, 7 * s) : new Date(T.getFullYear(), T.getMonth() + s, T.getDate()); lay(x.a, x.b); }
      if (!due && (x = tim(BU + '(?:thu (hai|ba|tu|nam|sau|bay|[2-7])|(chu nhat))(?: (tuan nay|tuan sau|tuan toi|nay|toi))?', /(thứ|chủ nhật)/))) {
        var w = x.m[3] ? 0 : THU[x.m[2]], sau = /tuan (sau|toi)/.test(x.m[4] || ''), t2 = cong(T, -((T.getDay() + 6) % 7)), idx = (w + 6) % 7;
        due = sau ? cong(t2, 7 + idx) : cong(t2, idx); if (!sau && (due < T || (+due === +T && !/nay/.test(x.m[4] || '')))) due = cong(due, 7); bu = buoi(x.m[1]); lay(x.a, x.b);
      }
      if (!due && (x = tim('(dau|cuoi) (tuan|thang|quy)(?: (sau|toi|nay))?', /^(đầu|cuối) (tuần|tháng|quý)/)) && !/^\s*\d/.test(x.sau)) {
        var c = x.m[1] === 'cuoi', kt = /sau|toi/.test(x.m[3] || '') ? 1 : 0, t0 = cong(T, -((T.getDay() + 6) % 7));
        if (x.m[2] === 'tuan') due = cong(t0, 7 * kt + (c ? 5 : 0)); else if (x.m[2] === 'thang') due = c ? new Date(T.getFullYear(), T.getMonth() + 1 + kt, 0) : new Date(T.getFullYear(), T.getMonth() + kt, 1);
        else { var q = Math.floor(T.getMonth() / 3) + kt; due = c ? new Date(T.getFullYear(), q * 3 + 3, 0) : new Date(T.getFullYear(), q * 3, 1); }
        if (due < T) due = null; else lay(x.a, x.b);
      }
      if (!due && (x = tim('tuan (sau|toi)', /^tuần/))) { due = cong(T, 7 - ((T.getDay() + 6) % 7)); lay(x.a, x.b); }
      if (!due && (x = tim('(?:truoc ngay|han ngay|vao ngay|ngay) (\\d{1,2})', /ngày/)) && !GIAY.test(x.truoc) && +x.m[1] >= 1 && +x.m[1] <= 31) { var nn = +x.m[1], i = 0, dd; do { dd = new Date(T.getFullYear(), T.getMonth() + i++, nn); } while (i < 14 && (dd < T || dd.getDate() !== nn)); due = dd; lay(x.a, x.b); }
    }
    /* ---- giờ nhắc ---- */
    if (!B.rem) {
      if ((x = tim('(?:(?:nhac luc|nhac|luc|vao luc) )?(\\d{1,2})(?: ?(?:h|gio) ?([0-5]\\d)?(?: ?phut)?|:([0-5]\\d))(?: (sang|trua|chieu|toi|dem)(?! nay| mai))?')) && +x.m[1] <= 23 && !/(^|\s)(trong|mat|khoang|sau|moi|lam|them|du|tang ca)\s*$/.test(x.truoc)) {
        var h = +x.m[1], p = x.m[2] || x.m[3] || '00', bb = x.m[4] ? buoi(x.m[4]) : bu;
        if (bb === 'c' || bb === 'o') { if (h < 12) h += 12; } else if (bb === 't') { if (h < 4) h += 12; } else if (!bb && !x.m[3] && h >= 1 && h <= 6) h += 12;
        r.rem = z(h) + ':' + p; lay(x.a, x.b);
        if (!due && !B.due && r.rem <= z(now.getHours()) + ':' + z(now.getMinutes()) && !o.coHan) due = cong(T, 1);
      } else if (bu) r.rem = { s: '08:00', t: '11:30', c: '14:00', o: '19:00' }[bu];
    }
    /* ---- công ty ---- */
    if (!B.co && o.cos && o.cos.length) {
      var ds = [];
      o.cos.forEach(function (c) {
        var a = [c.short, c.nick, ten(c.name), String(c.mst || '').length > 8 ? c.mst : ''].filter(Boolean).map(function (v) { return phang(ten(v).normalize('NFC')); });
        a.forEach(function (v) { if (v.length >= 2) ds.push([v, c.id, 1]); });
        a.slice(0).forEach(function (v) { var w = v.split(' ')[0]; if (w !== v && w.length >= 3 && /^[a-z]+$/.test(w) && !AM.test(w)) ds.push([w, c.id, 0]); });
      });
      ds.sort(function (p, q) { return q[0].length - p[0].length || q[2] - p[2]; });
      for (k = 0; k < ds.length; k++) {
        x = tim('(?:(?:cong ty|cty) )?' + rx(ds[k][0]) + (ds[k][2] ? '' : '')); if (!x) continue;
        var ids = []; ds.forEach(function (y) { if (y[0] === ds[k][0] && ids.indexOf(y[1]) < 0) ids.push(y[1]); });
        if (ids.length === 1) r.co = ids[0]; else r.coOpts = ids;
        /* chỉ bỏ tên công ty khỏi tên việc khi nó đứng riêng ở đầu hoặc cuối câu, không phải người nhận */
        var tr = con(0, x.a).trim(), sa = con(x.b, S.length).trim();
        if (ids.length === 1 && ((!sa && !/(^|\s)(cho|cua|voi|tu|ben|gui|den|va|,)$/.test(phang(tr))) || (!tr && /^[:,-]/.test(sa)))) lay(x.a, x.b);
        break;
      }
    }
    function con(a, b) { var s = ''; for (var i = a; i < b; i++) if (!trong(i, i + 1)) s += S[i]; return s; }
    if (due) r.due = iso(due); r.rep = rep;
    if (dung.length) {
      dung.sort(function (p, q) { return p[0] - q[0]; });
      var t = '', v = 0; dung.forEach(function (e) { t += S.slice(v, e[0]) + ' '; v = e[1]; }); t += S.slice(v);
      t = t.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/^[\s,;:.\-]+|[\s,;:\-]+$/g, '');
      t = t.replace(/\s+(vào|lúc|hạn|trước|ngày|nhắc|vào lúc)$/i, '').trim();
      r.title = t || S.trim();
    }
    r.co2 = r.coOpts.length > 1; r.nhan = !!(r.due || r.rem || r.rep || r.co || r.co2);
    return r;
  };
})();
