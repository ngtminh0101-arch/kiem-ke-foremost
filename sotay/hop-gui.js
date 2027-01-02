/*
 * Hộp gửi của Notebook TM: mọi thay đổi về việc và hướng xử lý được ghi vào máy trước, có mạng thì gửi lên.
 * Khi gửi, đọc bản mới nhất trên máy chủ và so từng ô: ô nào máy khác đã đổi từ lúc mình sửa thì KHÔNG đè,
 * cất cả hai bản để người dùng chọn.
 */
(function () {
  'use strict';
  /* ô tự sinh, đi theo ô chính */
  var THEO = { doneAt: 'done', nextMade: 'done', reminded: 'remindAt', lastError: 'remindAt', sentAt: 'remindAt', lastRemindDate: 'remindAt', statusAt: 'status', statusBy: 'status', decisionAt: 'decision', decisionBy: 'decision' };
  var LUON = { updatedAt: 1, kind: 1, appAt: 1 };
  function gon(v) {
    if (v === undefined || v === null || v === '' || v === false) return null;
    if (Array.isArray(v)) return v.length ? v.map(gon) : null;
    if (typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { var x = gon(v[k]); if (x !== null) o[k] = x; }); return o; }
    return typeof v === 'string' ? v : v;
  }
  function bang(a, b) { return JSON.stringify(gon(a)) === JSON.stringify(gon(b)); }
  /* các bước: gộp theo từng bước, chỉ báo khác khi cùng một bước bị sửa khác nhau */
  function gopBuoc(goc, toi, ho) {
    goc = goc || []; toi = toi || []; ho = ho || [];
    function tim(a, id) { return a.filter(function (x) { return x.id === id; })[0]; }
    var out = [], sai = false;
    toi.forEach(function (x) {
      var g = tim(goc, x.id), h = tim(ho, x.id);
      if (!g) { out.push(x); return; }
      if (!h) { if (bang(g, x)) return; out.push(x); return; }
      if (bang(g, x)) out.push(h); else if (bang(g, h) || bang(x, h)) out.push(x);
      else { var m = { id: x.id, title: bang(g.title, x.title) ? h.title : x.title, done: bang(g.done, x.done) ? h.done : x.done }; if ((!bang(g.title, x.title) && !bang(g.title, h.title)) || (!bang(g.done, x.done) && !bang(g.done, h.done) && !bang(x.done, h.done))) sai = true; out.push(m); }
    });
    ho.forEach(function (h) { if (!tim(goc, h.id) && !tim(toi, h.id)) out.push(h); });
    return sai ? null : out;
  }
  /* Một lần gửi: nhận bản trên máy chủ, trả về việc cần ghi và phần khác nhau */
  function soSanh(op, cur) {
    if (op.t === 'new') return cur ? { bo: true } : { set: op.data };
    if (op.t === 'del') return !cur ? { bo: true } : bang(cur.updatedAt, op.base.updatedAt) ? { del: true } : { lech: [{ f: '_xoa', toi: null, ho: null }] };
    if (!cur) return { lech: [{ f: '_mat', toi: null, ho: null }] };
    var ghi = {}, lech = [], hong = {};
    Object.keys(op.patch).forEach(function (f) {
      if (LUON[f] || THEO[f]) return;
      var a = op.patch[f], g = op.base[f], h = cur[f];
      if (bang(h, a)) return;
      if (bang(h, g)) { ghi[f] = a; return; }
      if (f === 'steps') { var m = gopBuoc(g, a, h); if (m) { ghi[f] = m; return; } }
      lech.push({ f: f, toi: a === undefined ? null : a, ho: h === undefined ? null : h }); hong[f] = 1;
    });
    Object.keys(op.patch).forEach(function (f) { if (THEO[f] && !hong[THEO[f]] && !bang(cur[f], op.patch[f])) ghi[f] = op.patch[f]; });
    if (Object.keys(ghi).length) Object.keys(LUON).forEach(function (f) { if (f in op.patch && !(f === 'kind' && (hong.due || hong.repeat))) ghi[f] = op.patch[f]; });
    return { merge: Object.keys(ghi).length ? ghi : null, lech: lech };
  }
  window.hopGui = function (o) {
    var K = o.key, mem = { ops: [], lech: [] }, dang = null, hen = 0, cho = 4000, chet = false;
    function doc() { try { var x = JSON.parse(o.store.getItem(K) || 'null'); if (x && Array.isArray(x.ops)) mem = { ops: x.ops, lech: x.lech || [] }; } catch (e) {} return mem; }
    function luu(fn) { doc(); fn(mem); try { if (mem.ops.length || mem.lech.length) o.store.setItem(K, JSON.stringify(mem)); else o.store.removeItem(K); } catch (e) { o.loi && o.loi('Máy hết chỗ lưu, thay đổi này có thể mất khi đóng app.'); } }
    function J(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
    function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    function them(op) {
      op.k = uid(); op.at = new Date().toISOString(); op = J(op);
      luu(function (m) {
        var cu = m.ops.filter(function (x) { return x.col === op.col && x.id === op.id && x.k !== dang; }), c = cu[cu.length - 1];
        if (c && op.t === 'patch' && c.t === 'new') { Object.keys(op.patch).forEach(function (f) { c.data[f] = op.patch[f]; }); return; }
        if (c && op.t === 'patch' && c.t === 'patch') { Object.keys(op.patch).forEach(function (f) { if (!(f in c.patch)) c.base[f] = op.base[f]; c.patch[f] = op.patch[f]; }); c.ten = op.ten || c.ten; return; }
        if (c && op.t === 'del' && c.t === 'new') { m.ops = m.ops.filter(function (x) { return x !== c; }); return; }
        if (c && op.t === 'del' && c.t === 'patch') { op.base = { updatedAt: 'updatedAt' in c.base ? c.base.updatedAt : op.base.updatedAt }; m.ops = m.ops.filter(function (x) { return x !== c; }); }
        if (c && op.t === 'new' && c.t === 'del') { m.ops = m.ops.filter(function (x) { return x !== c; }); return; }
        m.ops.push(op);
      });
      o.doi(); gui();
    }
    function gui() {
      clearTimeout(hen); if (chet || dang || !o.on()) return;
      var op = doc().ops[0]; if (!op) return;
      dang = op.k;
      var xong = false, kq = null, cuoi;
      function het(loi) {
        if (xong) return; xong = true; var k = dang; dang = null;
        if (loi) {
          var c = String(loi && loi.code || '');
          if (/permission-denied|invalid-argument|unauthenticated/.test(c)) { luu(function (m) { m.ops = m.ops.filter(function (x) { return x.k !== k; }); m.lech.push({ k: k, op: op, loi: c, ds: [{ f: '_loi', toi: null, ho: null }], at: new Date().toISOString() }); }); o.doi(); gui(); return; }
          o.doi(); hen = setTimeout(gui, cho); cho = Math.min(60000, cho * 2); return;
        }
        cho = 4000;
        luu(function (m) {
          var tiep = m.ops.filter(function (x) { return x.col === op.col && x.id === op.id && x.k !== k; });
          m.ops = m.ops.filter(function (x) { return x.k !== k; });
          if (kq.lech && kq.lech.length) m.lech.push({ k: k, op: op, ds: kq.lech, at: new Date().toISOString() });
          /* lần sửa tiếp theo tính từ bản vừa ghi xong */
          if (cuoi) tiep.forEach(function (x) { if (x.t === 'del' && !(kq.lech && kq.lech.length)) x.base.updatedAt = cuoi.updatedAt; });
        });
        o.xong && o.xong(op, kq, cuoi); o.doi(); gui();
      }
      var t = setTimeout(function () { het({ code: 'timeout' }); }, 15000);
      var path = op.col + '/' + op.id;
      o.change(path, function (cur) {
        if (cur && o.norm) cur = o.norm(op.col, J(cur));
        kq = soSanh(op, cur); cuoi = kq.del ? null : kq.set ? J(kq.set) : cur ? Object.assign(J(cur), J(kq.merge || {})) : undefined;
        return kq.set ? { set: kq.set } : kq.del ? { del: true } : kq.merge ? { merge: kq.merge } : null;
      }).then(function () { clearTimeout(t); het(); }, function (e) { clearTimeout(t); het(e || { code: 'unknown' }); });
    }
    doc();
    return {
      patch: function (col, id, cu, patch, ten) { var b = { updatedAt: cu && cu.updatedAt }; Object.keys(patch).forEach(function (f) { b[f] = cu ? cu[f] : undefined; }); them({ t: 'patch', col: col, id: id, base: b, patch: patch, ten: ten }); },
      add: function (col, id, data, ten) { them({ t: 'new', col: col, id: id, data: data, ten: ten }); },
      del: function (col, id, cu, ten) { them({ t: 'del', col: col, id: id, base: { updatedAt: cu && cu.updatedAt }, cu: cu, ten: ten }); },
      /* chồng các thay đổi chưa gửi lên bản đọc từ máy chủ, để màn hình luôn hiện đúng cái vừa ghi */
      phu: function (col, store, norm) { mem.ops.forEach(function (x) { if (x.col !== col) return; if (x.t === 'del') { delete store[x.id]; return; } if (x.t === 'new') { if (!store[x.id]) { var n = J(x.data); n.id = x.id; store[x.id] = norm ? norm(n) : n; } return; } var c = store[x.id]; if (!c) return; var m = J(c); Object.keys(x.patch).forEach(function (f) { m[f] = J(x.patch[f]); }); store[x.id] = m; }); },
      so: function () { return mem.ops.length; },
      cho: function (col, id) { return mem.ops.some(function (x) { return x.col === col && x.id === id; }); },
      lech: function () { return mem.lech.slice(); },
      /* chọn bản: 'toi' gửi lại bản của máy này, 'ho' giữ bản trên máy chủ */
      chon: function (k, f, ai) {
        var L = mem.lech.filter(function (x) { return x.k === k; })[0]; if (!L) return; var d = L.ds.filter(function (x) { return x.f === f; })[0], op = L.op; if (!d) return;
        luu(function (m) { m.lech.forEach(function (x) { if (x.k === k) x.ds = x.ds.filter(function (y) { return y.f !== f; }); }); m.lech = m.lech.filter(function (x) { return x.ds.length; }); });
        if (ai === 'toi') {
          if (f === '_xoa') { var r = o.ban(op.col, op.id); them({ t: 'del', col: op.col, id: op.id, base: { updatedAt: r && r.updatedAt }, ten: op.ten }); return; }
          if (f === '_mat') { var g = Object.assign({}, op.goc || {}, op.patch); if (g.title) { them({ t: 'new', col: op.col, id: op.id, data: g, ten: op.ten }); return; } o.doi(); return; }
          if (f === '_loi') { op = J(op); op.at = new Date().toISOString(); luu(function (m) { m.ops.push(op); }); o.doi(); gui(); return; }
          var p = {}, b = {}; p[f] = d.toi; b[f] = d.ho; Object.keys(op.patch).forEach(function (x) { if (THEO[x] === f || LUON[x]) { p[x] = op.patch[x]; b[x] = undefined; } }); p.updatedAt = new Date().toISOString(); if (op.col === 'issues') p.appAt = p.updatedAt;
          them({ t: 'patch', col: op.col, id: op.id, base: b, patch: p, ten: op.ten }); return;
        }
        o.doi();
      },
      gui: function () { cho = 4000; gui(); }, nap: function () { doc(); o.doi(); }, dung: function () { chet = true; }, xoa: function () { mem = { ops: [], lech: [] }; try { o.store.removeItem(K); } catch (e) {} }
    };
  };
  window.hopGui.soSanh = soSanh; window.hopGui.bang = bang; window.hopGui.gopBuoc = gopBuoc;
})();
