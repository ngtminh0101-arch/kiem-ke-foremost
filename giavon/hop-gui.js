/*
 * HỘP GỬI (28/12/2026): giữ từng ô vừa sửa cho tới khi máy chủ nhận.
 * - Mỗi ô sửa được cất ngay trên máy (localStorage), nên mất mạng hay đóng trang cũng không mất; có mạng thì tự gửi.
 * - Khi gửi, đọc số đang có trên máy chủ rồi mới ghi, trong cùng một giao dịch, và chỉ ghi đúng những ô đã sửa.
 * - Mỗi ô nhớ số cũ lúc người dùng bắt đầu sửa. Nếu trên máy chủ đã là một số khác (máy khác vừa ghi) thì KHÔNG ghi đè:
 *   giữ số của máy khác và hỏi người dùng (hộp hỏi nằm ở index.html).
 * Bọc quanh lớp db của bridge.js; số đang chờ được phủ lên dữ liệu đọc ra nên mọi bảng đều thấy.
 */
(function () {
  'use strict';
  var TT = 'gvhop|';
  function chuan(v) { /* so sánh hai giá trị, không phụ thuộc thứ tự khoá; trống = null */
    if (v === undefined || v === null) return 'null';
    if (typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(chuan).join(',') + ']';
    return '{' + Object.keys(v).filter(function (k) { return v[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ':' + chuan(v[k]); }).join(',') + '}';
  }
  function sao(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v)); }
  function lay(d, fp) { for (var i = 0; i < fp.length; i++) { if (d === null || typeof d !== 'object') return null; d = Object.prototype.hasOwnProperty.call(d, fp[i]) ? d[fp[i]] : undefined; } return d === undefined ? null : d; }
  function dat(d, fp, v) { /* trả bản mới, chỉ sao các tầng trên đường đi */
    if (!fp.length) return v;
    var o = d && typeof d === 'object' && !Array.isArray(d) ? Object.assign({}, d) : {};
    o[fp[0]] = dat(o[fp[0]], fp.slice(1), v); return o;
  }
  function cha(p) { return p.slice(0, p.lastIndexOf('/')); }
  function ten(p) { return p.slice(p.lastIndexOf('/') + 1); }

  window.GVHop = function (raw, giaoDich) {
    var H = {}, HEN = {}, BAY = {}, LAN = 0, LUI = {}, bat = false, mat = false, loi = '', NGOAI = new Map(), LD = [], LC = [], VER = {};
    var khoa = function (p, fp) { return p + '|' + JSON.stringify(fp); };
    var so = 0, ma = function () { return Date.now().toString(36) + (++so).toString(36) + Math.random().toString(36).slice(2, 7); };
    var offline = function () { return navigator.onLine === false; };

    function luu(k) { var e = H[k]; try { localStorage.setItem(TT + k, JSON.stringify(e)); e.mem = 0; } catch (x) { e.mem = 1; } }
    function bo(k) { var e = H[k]; delete H[k]; if (e) VER[e.path] = (VER[e.path] || 0) + 1; try { localStorage.removeItem(TT + k); } catch (x) {} }
    function cua(p) { var r = []; for (var k in H) if (H[k].path === p) r.push(k); return r; }
    (function () { /* các ô còn chờ từ lần mở trước */
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(TT) !== 0) continue; try { var e = JSON.parse(localStorage.getItem(k)); if (e && e.path && Array.isArray(e.fp)) H[k.slice(TT.length)] = e; } catch (x) {} } } catch (x) {}
    })();

    /* ---------- phủ số đang chờ lên dữ liệu đọc ra ---------- */
    var NHO = {};
    function phu(p, d) {
      var L = cua(p).filter(function (k) { return !H[k].k; }); if (!L.length) return d;
      var n = NHO[p]; if (n && n.d === d && n.v === VER[p]) return n.o;
      var o = d;
      L.forEach(function (k) { var e = H[k]; if (!e.fp.length) { o = e.val === null ? undefined : sao(e.val); return; } if (o === undefined) o = Object.assign({}, e.init || {}); o = dat(o, e.fp, sao(e.val)); });
      NHO[p] = { d: d, v: VER[p], o: o }; return o;
    }
    /* máy chủ đã trả về đúng số vừa gửi thì thôi phủ; ô đang chờ người dùng chọn thì cập nhật số của máy khác */
    function doi(p, d) {
      cua(p).forEach(function (k) { var e = H[k], v = lay(d === undefined ? null : d, e.fp);
        if (e.done) { if (chuan(v) === chuan(e.val)) bo(k); return; }
        if (e.k && chuan(v) !== chuan(e.k.v)) { if (chuan(v) === chuan(e.val)) bo(k); else { e.k.v = sao(v); luu(k); } bao(); } });
    }
    function goiS(p, s) { if (!cua(p).length) return s; var d = phu(p, s ? s.data() : undefined), g = d !== undefined;
      return { id: ten(p), exists: g, metadata: s ? s.metadata : { fromCache: true, hasPendingWrites: true }, ref: s ? s.ref : null, data: function () { return d; } }; }
    function goiQ(c, q) {
      var cho = {}, co = false; for (var k in H) if (cha(H[k].path) === c) { cho[H[k].path] = 1; co = true; }
      if (!co) return q;
      var docs = []; q.docs.forEach(function (s) { var p = c + '/' + s.id; if (cho[p]) { delete cho[p]; s = goiS(p, s); if (!s.exists) return; } docs.push(s); });
      for (var p in cho) { var s = goiS(p, null); if (s.exists) docs.push(s); }
      return { docs: docs, size: docs.length, empty: !docs.length, metadata: q.metadata, forEach: function (f) { docs.forEach(f); }, docChanges: q.docChanges };
    }
    var PHAT = null;
    function phat(p) { if (PHAT) { PHAT[p] = 1; return; } PHAT = {}; PHAT[p] = 1; setTimeout(function () { var L = PHAT; PHAT = null; var cs = {};
      for (var p in L) { cs[cha(p)] = 1; LD.slice().forEach(function (l) { if (l.p === p && l.s) try { l.ok(goiS(p, l.s)); } catch (x) { console.error(x); } }); }
      LC.slice().forEach(function (l) { if (cs[l.c] && l.q) try { l.ok(goiQ(l.c, l.q)); } catch (x) { console.error(x); } }); }, 0); }

    /* ---------- tình trạng, báo cho thanh trạng thái ---------- */
    var BAO = 0, HB = 0;
    function bao() { if (!BAO) BAO = setTimeout(function () { BAO = 0; clearTimeout(HB); var s = state(); if (s.n || s.ng) HB = setTimeout(bao, 1500); try { window.dispatchEvent(new CustomEvent('gv:hop', { detail: s })); } catch (x) {} }, 0); }
    function state() {
      var n = 0, c = {}, t0 = 0, ng = 0, now = Date.now();
      for (var k in H) { var e = H[k]; if (e.done) continue; if (e.k) { c[e.path + '|' + (e.g || k)] = 1; continue; } n++; if (!t0 || e.t < t0) t0 = e.t; }
      NGOAI.forEach(function (t) { ng++; if (!t0 || t < t0) t0 = t; });
      return { n: n, c: Object.keys(c).length, ng: ng, off: offline() || mat, loi: loi, cu: t0 ? now - t0 : 0 };
    }
    function theo(pr) { var id = {}; NGOAI.set(id, Date.now()); bao(); var x = function () { NGOAI.delete(id); bao(); }; Promise.resolve(pr).then(x, x); return pr; }

    /* ---------- nhận ô vừa sửa ----------
       cells(đường dẫn, [{fp:[khoá…], val, base, lb, g}], {init, top})
       base = số người dùng thấy lúc sửa · lb = tên ô để hỏi lại · g = nhóm phải đi cùng nhau
       init = trường cần có khi tài liệu chưa tồn tại · top = trường kèm theo mỗi lần ghi */
    function cells(p, list, opt) {
      opt = opt || {}; var co = false;
      list.forEach(function (x) {
        var k = khoa(p, x.fp), e = H[k], v = sao(x.val), b = sao(x.base);
        if (e && !e.k && !e.done) {
          if (chuan(e.val) === chuan(v)) return;
          if (!e.s.length && chuan(v) === chuan(e.base)) { bo(k); co = true; return; } /* trả về số cũ, chưa gửi lần nào */
          e.val = v; e.id = ma(); if (x.lb) e.lb = x.lb;
        } else {
          if (chuan(v) === chuan(b)) { if (e) bo(k); return; }
          e = H[k] = { id: ma(), path: p, fp: x.fp.slice(), val: v, base: b, s: [], t: Date.now(), lb: x.lb || '', g: x.g || '', init: opt.init || null, src: opt.src || '' };
        }
        e.top = opt.top || null; VER[p] = (VER[p] || 0) + 1; luu(k); co = true;
      });
      if (co) { hen(p, 350); bao(); }
    }
    function hen(p, ms) { clearTimeout(HEN[p]); HEN[p] = setTimeout(function () { gui(p); }, ms); }
    function guiHet(ms) { var P = {}; for (var k in H) if (!H[k].k && !H[k].done) P[H[k].path] = 1; for (var p in P) hen(p, ms || 0); }

    /* ---------- gửi mọi ô đang chờ của một tài liệu ---------- */
    function gui(p) {
      clearTimeout(HEN[p]); delete HEN[p]; if (!bat || BAY[p]) return;
      var L = [];
      cua(p).forEach(function (k) { var e = H[k]; if (e.k || e.done) return;
        if (!e.mem) { var t = null; try { t = localStorage.getItem(TT + k); } catch (x) { t = undefined; } /* thẻ khác của cùng trình duyệt đã gửi hoặc đã chọn xong */
          if (t === null) { bo(k); phat(p); return; }
          if (t) { try { var m = JSON.parse(t); if (m.id !== e.id) { H[k] = e = m; VER[p]++; if (e.k) return; } } catch (x) {} } }
        L.push({ k: k, id: e.id, fp: e.fp, val: sao(e.val), base: e.base, s: e.s.slice(), g: e.g || k, init: e.init, top: e.top }); });
      if (!L.length) { bao(); return; }
      if (offline()) { mat = false; phat(p); bao(); return; } /* có mạng lại sẽ tự gửi */
      var lan = BAY[p] = ++LAN, xong = false;
      L.forEach(function (x) { var e = H[x.k], c = chuan(x.val); if (e.s.indexOf(c) < 0) { e.s.push(c); if (e.s.length > 20) e.s.shift(); luu(x.k); } });
      var viec = giaoDich(p, function (d) {
        if (BAY[p] !== lan) return null; /* lần gửi này đã bị bỏ vì quá lâu */
        var hong = {}, kq = { ok: [], bad: [] }, moi = d, doiGi = false, va = {};
        L.forEach(function (x) { x.sv = lay(d === undefined ? null : d, x.fp); x.c = chuan(x.sv); if (!(x.c === chuan(x.base) || x.c === chuan(x.val) || x.s.indexOf(x.c) >= 0)) hong[x.g] = 1; });
        L.forEach(function (x) { if (hong[x.g]) { kq.bad.push(x); return; } kq.ok.push(x); if (x.c === chuan(x.val)) return; doiGi = true; va = dat(va, x.fp, x.val); });
        if (!doiGi) return { kq: kq };
        if (L[0].fp.length === 0) return L[0].val === null ? { kq: kq, xoa: true } : { kq: kq, set: L[0].val };
        return { kq: kq, gop: Object.assign({}, d === undefined ? L[0].init : null, L[0].top, va) };
      });
      var het = new Promise(function (_, r) { setTimeout(function () { r({ code: 'qua-lau' }); }, 15000); });
      Promise.race([viec, het]).then(function (r) {
        if (BAY[p] !== lan) return; delete BAY[p]; mat = false; loi = ''; LUI[p] = 0; if (!r || !r.kq) { hen(p, 500); return; }
        r.kq.ok.forEach(function (x) { var e = H[x.k]; if (!e) return;
          if (e.id === x.id) { e.done = Date.now(); try { localStorage.removeItem(TT + x.k); } catch (y) {} setTimeout(function () { if (H[x.k] === e && e.done) { bo(x.k); phat(p); } }, 4500); }
          else if (!e.k) { e.base = x.val; e.s = []; luu(x.k); } });
        var hoi = false;
        r.kq.bad.forEach(function (x) { var e = H[x.k]; if (!e || e.id !== x.id) return; e.k = { v: sao(x.sv) }; VER[p]++; luu(x.k); hoi = true; });
        if (hoi) phat(p);
        window.__hopLuc = new Date(); bao();
        if (cua(p).some(function (k) { return !H[k].k && !H[k].done; })) hen(p, 50);
      }).catch(function (x) {
        if (BAY[p] !== lan) return; delete BAY[p];
        var c = String(x && x.code || ''), cam = /permission|unauth|invalid|argument|exhausted|too-large/.test(c);
        if (cam) loi = (x && x.message) || c; else mat = true;
        if (cam) console.error('hộp gửi', p, x);
        LUI[p] = Math.min((LUI[p] || 0) + 1, 5); phat(p); bao();
        hen(p, cam ? 60000 : Math.min(30000, 1500 * Math.pow(2, LUI[p])));
      });
      bao();
    }

    /* ---------- ô máy khác đã sửa: chờ người dùng chọn ---------- */
    function hoi() { var r = []; for (var k in H) { var e = H[k]; if (e.k && !e.done) r.push({ k: k, path: e.path, fp: e.fp, g: e.path + '|' + (e.g || k), lb: e.lb, val: sao(e.val), sv: sao(e.k.v), src: e.src, t: e.t }); } return r; }
    function chon(k, cuaToi) { var e = H[k]; if (!e || !e.k) return; var p = e.path;
      if (cuaToi) { e.base = e.k.v; e.s = []; delete e.k; e.id = ma(); e.t = Date.now(); VER[p]++; luu(k); hen(p, 0); } else bo(k);
      phat(p); bao(); }

    window.addEventListener('online', function () { mat = false; LUI = {}; bao(); guiHet(200); });
    window.addEventListener('offline', bao);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') guiHet(0); });
    window.addEventListener('storage', function (ev) { /* thẻ khác của cùng trình duyệt */
      if (!ev.key || ev.key.indexOf(TT) !== 0) return; var k = ev.key.slice(TT.length), e = H[k];
      if (!ev.newValue) { if (!e) return; if (e.k) bo(k); else { e.done = Date.now(); setTimeout(function () { if (H[k] === e && e.done) { bo(k); phat(e.path); } }, 4500); } phat(e.path); bao(); return; }
      try { var m = JSON.parse(ev.newValue); if (e && e.id === m.id && !!e.k === !!m.k) { e.s = m.s; return; } H[k] = m; VER[m.path] = (VER[m.path] || 0) + 1; phat(m.path); bao(); if (!m.k && !HEN[m.path]) hen(m.path, 20000); } catch (x) {} });

    /* ---------- lớp db đưa cho app ---------- */
    function doc(p) {
      var r = raw.doc(p);
      return {
        id: r.id, path: r.path,
        get: function () { return r.get().then(function (s) { return goiS(p, s); }); },
        set: function (d, o) { return theo(r.set(d, o)); },
        update: function (d) { return theo(r.update(d)); },
        replace: function (d) { return theo(r.replace(d)); },
        delete: function () { cua(p).forEach(bo); bao(); return theo(r.delete()); },
        onSnapshot: function (ok, err) { var l = { p: p, s: null, ok: ok }; LD.push(l); var off = r.onSnapshot(function (s) { l.s = s; doi(p, s.exists ? s.data() : undefined); ok(goiS(p, s)); }, err); return function () { LD = LD.filter(function (x) { return x !== l; }); off(); }; },
        collection: function (c) { return collection(p + '/' + c); }
      };
    }
    function collection(c) {
      var r = raw.collection(c);
      return {
        get: function () { return r.get().then(function (q) { return goiQ(c, q); }); },
        onSnapshot: function (ok, err) { var l = { c: c, q: null, ok: ok }; LC.push(l);
          var off = r.onSnapshot(function (q) { l.q = q; var co = {}; for (var k in H) if (cha(H[k].path) === c) co[H[k].path] = 1;
            q.docs.forEach(function (s) { var p = c + '/' + s.id; if (co[p]) { delete co[p]; doi(p, s.data()); } }); for (var p in co) doi(p, undefined);
            ok(goiQ(c, q)); }, err);
          return function () { LC = LC.filter(function (x) { return x !== l; }); off(); }; },
        orderBy: function (f, d) { return r.orderBy(f, d); }, limit: function (n) { return r.limit(n); }, where: function (f, op, v) { return r.where(f, op, v); },
        doc: function (id) { return doc(c + '/' + id); },
        add: function (d) { return theo(r.add(d)); }
      };
    }
    var api = { doc: doc, collection: collection, cells: cells,
      flush: function () { guiHet(0); }, cho: function (p) { return cua(p).some(function (k) { return !H[k].done; }); },
      state: state, hoi: hoi, chon: chon, start: function () { bat = true; bao(); guiHet(300); } };
    window.__hop = api; return api;
  };
})();
