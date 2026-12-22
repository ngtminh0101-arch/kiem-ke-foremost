/* Đọc "tồn cuối ngày" từ Google Sheet báo cáo của cửa hàng (22/12/2026).
   Chỉ xử lý bảng số đã đọc về (mảng 2 chiều), không đọc ghi kho dữ liệu, không vẽ giao diện:
   phần lưu số (Firebase hay OneDrive) nằm ở app, nên đổi nơi lưu không ảnh hưởng tới phần này.

   Các kiểu sheet đang dùng (tự dò, không cần cấu hình cột):
   - Mỗi ngày một cụm cột; dòng tiêu đề có số ngày ("17") hoặc ngày dạng "17/12 · T5".
   - Trong cụm, cột lấy số là "Tồn cuối ngày" / "Tồn sổ sách"; nếu cụm có cột "Kiểm kê thực tế" và ngày đó có số thì lấy cột kiểm kê.
   - Cột mã có tiêu đề bắt đầu bằng "Mã" (Mã, Mã bánh), cột tên là "Sản phẩm" hoặc "Tên ...".
   - Dòng không có mã: ghép theo tên với danh mục của app (bánh Noel chưa có mã); dòng nhóm (VD "BÁNH LẠNH") và dòng tổng bị bỏ qua. */
(function (root) {
  'use strict';
  var norm = function (s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  };
  var firstLine = function (s) { return String(s == null ? '' : s).split(/\r?\n/)[0].trim(); };
  var cell = function (rows, r, c) { var a = rows[r]; return a && c < a.length ? a[c] : ''; };
  var isBlank = function (v) { return v == null || (typeof v === 'string' && v.trim() === ''); };
  /* số trong ô: số thật, hoặc chữ "12", "1.234", "-3"; chữ khác coi là không có số */
  function toNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (isBlank(v)) return null;
    var t = String(v).trim().replace(/\s/g, '');
    if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    else t = t.replace(/,/g, '.');
    return /^-?\d+(\.\d+)?$/.test(t) ? +t : null;
  }

  /* Link Google Sheet -> mã file và gid */
  function parseUrl(u) {
    u = String(u || '').trim();
    var m = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(u) || /^([A-Za-z0-9_-]{30,})$/.exec(u);
    if (!m) return null;
    var g = /[#?&]gid=(\d+)/.exec(u);
    return { id: m[1], gid: g ? +g[1] : null };
  }

  /* Chọn tab của tháng: "Tháng 12", "THÁNG 12", "T12/2026"...; bỏ các tab sao lưu / cũ / bản in */
  function pickTab(tabs, ym) {
    var y = +ym.slice(0, 4), mo = +ym.slice(5, 7), best = null;
    (tabs || []).forEach(function (t) {
      var n = norm(t.title);
      if (/backup|cu\b|ban in|raw|log|sm\b|promt|prompt|doi chieu/.test(n)) return;
      var m = /^(?:thang|t)\s*0?(\d{1,2})(?:\s+(\d{2,4}))?$/.exec(n);
      if (!m || +m[1] !== mo) return;
      if (m[2]) { var yy = +m[2]; if (yy < 100) yy += 2000; if (yy !== y) return; }
      var score = m[2] ? 2 : 1;
      if (!best || score > best.score) best = { title: t.title, sheetId: t.sheetId, score: score };
    });
    return best;
  }

  /* Dòng có số ngày: tìm chuỗi 1, 2, 3… cách đều nhau */
  function dayOf(v, mo) {
    if (typeof v === 'number') return (v >= 1 && v <= 31 && v === Math.floor(v)) ? v : 0;
    var s = firstLine(v), m = /^(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?:\D|$)/.exec(s);
    if (m) return (+m[2] === mo && +m[1] >= 1 && +m[1] <= 31) ? +m[1] : 0;
    m = /^(\d{1,2})$/.exec(s);
    return m && +m[1] >= 1 && +m[1] <= 31 ? +m[1] : 0;
  }
  function findDays(rows, mo, maxR) {
    var best = null;
    for (var r = 0; r < maxR; r++) {
      var a = rows[r] || [], hits = [];
      for (var c = 0; c < a.length; c++) { var d = dayOf(a[c], mo); if (d) hits.push([c, d]); }
      for (var i = 0; i < hits.length; i++) {
        if (hits[i][1] !== 1) continue;
        var chain = [hits[i]], gap = 0;
        for (var j = i + 1; j < hits.length; j++) {
          var p = chain[chain.length - 1], h = hits[j];
          if (h[1] !== p[1] + 1) continue;
          var g = h[0] - p[0];
          if (!gap) gap = g;
          if (g !== gap) break;
          chain.push(h);
        }
        if (chain.length >= 2 && gap >= 2 && (!best || chain.length > best.chain.length)) best = { row: r, chain: chain, gap: gap };
      }
    }
    return best;
  }

  /* Đọc một tháng: trả về số từng ngày.
     values: mảng các dòng; ym: '2026-12'; days: ['2026-12-17', ...] (bỏ trống = mọi ngày có trong sheet)
     opts.match(name) -> mã sản phẩm của app theo tên (hoặc null); opts.known(code) -> mã có trong app không */
  function parse(values, ym, days, opts) {
    opts = opts || {};
    var rows = values || [], mo = +ym.slice(5, 7), maxR = Math.min(rows.length, 14);
    var D = findDays(rows, mo, maxR);
    if (!D) throw new Error('Không thấy dòng tiêu đề có các ngày 1, 2, 3… của tháng ' + mo + '.');
    /* cột mã, cột tên */
    var codeC = -1, nameC = -1, hdrEnd = D.row;
    for (var r = 0; r < maxR; r++) {
      var a = rows[r] || [];
      for (var c = 0; c < Math.min(a.length, D.chain[0][0]); c++) {
        var n = norm(firstLine(a[c]));
        if (codeC < 0 && (n === 'ma' || /^ma (banh|hang|sp|san pham|code)\b/.test(n))) { codeC = c; hdrEnd = Math.max(hdrEnd, r); }
        if (nameC < 0 && (/^san pham\b/.test(n) || /^ten\b/.test(n))) { nameC = c; hdrEnd = Math.max(hdrEnd, r); }
      }
    }
    if (codeC < 0) throw new Error('Không thấy cột "Mã" ở phần tiêu đề.');
    /* nhãn cột trong cụm của từng ngày */
    var lab = function (c) { var t = ''; for (var r = 0; r < maxR; r++) if (r !== D.row) { var x = cell(rows, r, c); if (typeof x === 'string' && x.trim()) t += ' ' + norm(firstLine(x)); } return t; };
    var start = {};
    D.chain.forEach(function (h) { start[h[1]] = h[0]; });
    var lastDay = D.chain[D.chain.length - 1][1];
    var groups = {};
    for (var d = 1; d <= lastDay; d++) {
      if (start[d] == null) continue;
      var g = { close: -1, kk: -1 };
      for (var k = start[d]; k < start[d] + D.gap; k++) {
        var L = lab(k);
        if (g.kk < 0 && /kiem ke/.test(L)) g.kk = k;
        if (g.close < 0 && /ton cuoi|ton so sach/.test(L)) g.close = k;
      }
      groups[d] = g;
    }
    /* dòng tiêu đề kết thúc ở dòng có nhãn "Tồn cuối" */
    for (var r2 = 0; r2 < maxR; r2++) if (r2 !== D.row) {
      var a2 = rows[r2] || [];
      for (var c2 = D.chain[0][0]; c2 < Math.min(a2.length, D.chain[0][0] + D.gap); c2++) if (/ton cuoi|ton so sach/.test(norm(firstLine(a2[c2])))) hdrEnd = Math.max(hdrEnd, r2);
    }
    var want = (days && days.length ? days : Object.keys(groups).map(function (x) { return ym + '-' + String(x).padStart(2, '0'); }))
      .filter(function (s) { return s.slice(0, 7) === ym; });
    var out = { ym: ym, codeCol: codeC, nameCol: nameC, days: {} };
    want.forEach(function (ds) {
      var dd = +ds.slice(8, 10), g = groups[dd];
      if (!g) { out.days[ds] = { missing: true }; return; }
      /* có cột kiểm kê và ngày đó có số kiểm kê thì lấy kiểm kê, không thì lấy tồn cuối */
      var useKk = false;
      if (g.kk >= 0) for (var r = hdrEnd + 1; r < rows.length; r++) if (toNum(cell(rows, r, g.kk)) !== null && !isBlank(cell(rows, r, codeC))) { useKk = true; break; }
      var col = useKk ? g.kk : g.close;
      var res = { col: col, kind: useKk ? 'kk' : 'close', v: {}, total: 0, sheetTotal: null, byName: [], unmatched: [], unknown: [], dup: [], rows: 0 };
      if (col < 0) { res.error = 'Không thấy cột "Tồn cuối ngày" của ngày ' + dd + '.'; out.days[ds] = res; return; }
      var seen = {};
      for (var r3 = hdrEnd + 1; r3 < rows.length; r3++) {
        var code = String(cell(rows, r3, codeC) == null ? '' : cell(rows, r3, codeC)).trim();
        var name = nameC >= 0 ? firstLine(cell(rows, r3, nameC)) : '';
        var val = toNum(cell(rows, r3, col));
        /* dòng tổng: "TỔNG", "Cộng" ở các cột đầu */
        var lead = '';
        for (var q = 0; q <= Math.max(codeC, nameC); q++) { var z = norm(firstLine(cell(rows, r3, q))); if (z) { lead = z; break; } }
        if (!code && /^(tong|cong|tong cong)$/.test(lead)) { if (res.sheetTotal === null && val !== null) res.sheetTotal = val; continue; }
        if (!code && !name) { if (res.sheetTotal === null && r3 <= hdrEnd + 3 && val !== null) res.sheetTotal = val; continue; }
        var target = null, how = '';
        if (code && (!opts.known || opts.known(code))) { target = code; how = 'code'; }
        else {
          var m = name && opts.match ? opts.match(name) : null;
          if (m) { target = m; how = code ? 'fix' : 'name'; }
          else if (!code && name === name.toUpperCase() && /[A-ZÀ-Ỹ]/.test(name)) continue; /* dòng nhóm */
        }
        if (!target) {
          if (val) (code ? res.unknown : res.unmatched).push({ code: code, name: name, v: val });
          continue;
        }
        if (how !== 'code' && val) res.byName.push({ code: code, name: name, to: target, v: val });
        res.rows++;
        if (seen[target]) res.dup.push(target);
        seen[target] = 1;
        res.v[target] = (res.v[target] || 0) + (val || 0);
        res.total += val || 0;
      }
      Object.keys(res.v).forEach(function (k) { if (!res.v[k]) delete res.v[k]; });
      out.days[ds] = res;
    });
    return out;
  }
  /* tên cột kiểu A, B, …, AA */
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  root.TonLink = { parseUrl: parseUrl, pickTab: pickTab, parse: parse, norm: norm, colName: colName, toNum: toNum };
})(typeof window !== 'undefined' ? window : globalThis);
