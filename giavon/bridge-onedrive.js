/*
 * Cầu nối OneDrive cho app Giá vốn bánh (thay cho bridge.js dùng Firebase).
 * - Đăng nhập tài khoản Microsoft (OAuth 2.0 mã + PKCE, không cần thư viện ngoài).
 * - Mỗi tài liệu của app là một file JSON trong thư mục OneDrive (mặc định "FOREMOST GiaVon"),
 *   đường dẫn giữ nguyên như Firestore cũ: master/muahang -> master/muahang.json,
 *   ky/<kỳ>/data/dm0 -> ky/<kỳ>/data/dm0.json. Bộ sưu tập là thư mục.
 * - Giữ bản sao trên máy (IndexedDB) để mở app nhanh; lấy thay đổi bằng Microsoft Graph delta mỗi vài giây.
 * - Ghi: áp ngay trên máy, gửi lên OneDrive với If-Match (eTag). Nếu người khác vừa sửa cùng file (412),
 *   đọc lại bản mới nhất và áp lại đúng thao tác của mình (gộp, thay trường, xoá) rồi gửi lại, nên không ghi đè mất số của người khác.
 *   Thao tác chưa gửi được (mất mạng, phải đăng nhập lại) nằm trong hàng chờ trên máy và tự gửi tiếp.
 * - Cung cấp window.claude.use('db' | 'user' | 'downloads' | 'mcp') giống bridge.js cũ, nên phần còn lại của app không phải sửa.
 * Cấu hình: window.GV_OD = { clientId, folder, tenant } trong config.js.
 */
(function () {
  'use strict';
  var CFG = window.GV_OD || {};
  var FOLDER = CFG.folder || 'FOREMOST GiaVon';
  var TENANT = CFG.tenant || 'consumers';
  var AUTH = 'https://login.microsoftonline.com/' + TENANT + '/oauth2/v2.0/';
  var SCOPES = 'openid profile offline_access User.Read Files.ReadWrite.All';
  var GRAPH = 'https://graph.microsoft.com/v1.0';
  var REDIRECT = CFG.redirect || (location.origin + '/');
  var SYSU = '_users', SYSR = '_roles';   // tài liệu riêng của cầu nối (tài khoản, quyền), không phải dữ liệu app
  var LSK = 'gv_od_tok', LSR = 'gv_od_root';
  var pending = new Promise(function () {});

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function whenBody(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function jclone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  /* ---------- màn hình chờ / đăng nhập (phủ lên app) ---------- */
  var BTN = 'display:block;width:100%;box-sizing:border-box;text-align:center;text-decoration:none;border:0;border-radius:6px;background:#0E7490;color:#fff;font:600 14px inherit;padding:10px 12px;cursor:pointer;margin-top:12px';
  var BTN2 = BTN.replace('background:#0E7490;color:#fff', 'background:#fff;color:#161C20;border:1px solid #CBCFD1');
  function gate(html) {
    var g = document.getElementById('gv-gate');
    if (!g) {
      g = document.createElement('div');
      g.id = 'gv-gate';
      g.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#F3F4F5;display:flex;align-items:center;justify-content:center;padding:16px;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#161C20';
      (document.body || document.documentElement).appendChild(g);
    }
    g.innerHTML = '<div style="background:#fff;border:1px solid #DCE0E3;border-radius:6px;max-width:460px;width:100%;padding:20px">' + html + '</div>';
    return g;
  }
  function gateOff() { var g = document.getElementById('gv-gate'); if (g) g.remove(); }
  var H2 = '<h2 style="margin:0 0 6px;font-size:18px">';
  var MUT = '<p style="color:#616A70;margin:0">';

  if (!CFG.clientId) {
    window.claude = { use: function () { return pending; } };
    whenBody(function () { gate(H2 + 'Chưa cấu hình đăng nhập Microsoft</h2>' + MUT + 'Bản này cần mã ứng dụng Microsoft (Application ID) trong config.js.</p>'); });
    return;
  }

  /* ===================== Đăng nhập Microsoft (mã + PKCE) ===================== */
  function b64u(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64u(a); }
  function tokLoad() { try { return JSON.parse(localStorage.getItem(LSK) || 'null'); } catch (e) { return null; } }
  function tokSave(t) { try { if (t) localStorage.setItem(LSK, JSON.stringify(t)); else localStorage.removeItem(LSK); } catch (e) {} }
  var TOK = tokLoad();

  function login(prompt, hint) {
    var v = rnd(48), st = rnd(16);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)).then(function (h) {
      try { sessionStorage.setItem('gv_od_pkce', JSON.stringify({ v: v, s: st, ret: location.pathname + location.search + location.hash, p: prompt || '' })); } catch (e) {}
      var q = { client_id: CFG.clientId, response_type: 'code', redirect_uri: REDIRECT, response_mode: 'query', scope: SCOPES, state: st, code_challenge: b64u(h), code_challenge_method: 'S256' };
      if (prompt) q.prompt = prompt;
      if (hint) q.login_hint = hint;
      location.assign(AUTH + 'authorize?' + new URLSearchParams(q).toString());
      return pending;
    });
  }
  function tokenCall(body) {
    body.client_id = CFG.clientId; body.scope = SCOPES;
    return fetch(AUTH + 'token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw err(j.error || 'auth', j.error_description || ('HTTP ' + r.status)); return j; }); })
      .then(function (j) {
        var now = Date.now(), old = TOK || {};
        TOK = { at: j.access_token, atExp: now + (j.expires_in || 3600) * 1000, rt: j.refresh_token || old.rt, acct: old.acct || null,
          /* trang đơn (SPA): mã làm mới của Microsoft chỉ dùng được 24 giờ kể từ lần đăng nhập, các mã sau giữ nguyên hạn đó */
          rtExp: body.grant_type === 'authorization_code' ? now + 23.5 * 3600e3 : (old.rtExp || now + 23.5 * 3600e3) };
        tokSave(TOK);
        return TOK;
      });
  }
  /* xử lý lúc quay về từ trang đăng nhập Microsoft */
  function handleRedirect() {
    var u = new URL(location.href), code = u.searchParams.get('code'), e = u.searchParams.get('error'), st = u.searchParams.get('state');
    if (!code && !e) return Promise.resolve(null);
    var k = null; try { k = JSON.parse(sessionStorage.getItem('gv_od_pkce') || 'null'); sessionStorage.removeItem('gv_od_pkce'); } catch (x) {}
    var clean = function (ret) { history.replaceState(null, '', ret || (u.pathname)); };
    if (!k || k.s !== st) { clean(); return Promise.resolve(null); }
    if (e) { clean(k.ret); return Promise.resolve({ error: e, silent: k.p === 'none', desc: u.searchParams.get('error_description') || '' }); }
    return tokenCall({ grant_type: 'authorization_code', code: code, redirect_uri: REDIRECT, code_verifier: k.v }).then(function () {
      var ret = k.ret || '/';
      if (ret.split('?')[0] !== u.pathname) { location.replace(ret); return pending; }
      clean(ret); return { ok: true };
    }, function (x) { clean(k.ret); return { error: x.code || 'auth', desc: x.message }; });
  }
  var refreshing = null;
  function accessToken() {
    if (TOK && TOK.at && TOK.atExp > Date.now() + 120000) return Promise.resolve(TOK.at);
    if (!TOK || !TOK.rt) return Promise.reject(err('login_required'));
    if (!refreshing) refreshing = tokenCall({ grant_type: 'refresh_token', refresh_token: TOK.rt }).then(function (t) { refreshing = null; return t.at; }, function (x) { refreshing = null; throw err('login_required', x.message); });
    return refreshing;
  }
  /* Hết hạn đăng nhập giữa chừng: đưa sang Microsoft với prompt=none (thường quay về ngay, không phải gõ gì). Thao tác chưa gửi nằm trong hàng chờ trên máy. */
  var reauthing = false;
  function reauth() {
    if (reauthing) return pending;
    reauthing = true;
    var hint = TOK && TOK.acct && TOK.acct.email || '';
    var tried = 0; try { tried = +sessionStorage.getItem('gv_od_silent') || 0; } catch (e) {}
    if (Date.now() - tried > 60000) { try { sessionStorage.setItem('gv_od_silent', String(Date.now())); } catch (e) {} return login('none', hint); }
    showLogin('Phiên đăng nhập Microsoft đã hết. Đăng nhập lại để tiếp tục, số chưa gửi vẫn được giữ trên máy này.');
    return pending;
  }

  /* ===================== Gọi Microsoft Graph ===================== */
  function gfetch(url, opt, raw) {
    opt = opt || {};
    var tries = 0;
    function go() {
      return accessToken().then(function (t) {
        var h = Object.assign({ Authorization: 'Bearer ' + t }, opt.headers || {});
        return fetch(/^https?:/.test(url) ? url : GRAPH + url, { method: opt.method || 'GET', headers: h, body: opt.body });
      }).then(function (r) {
        if (r.status === 401 && tries < 1) { tries++; if (TOK) TOK.atExp = 0; return go(); }
        if ((r.status === 429 || r.status === 503 || r.status === 504) && tries < 6) {
          tries++; var ra = +(r.headers.get('Retry-After') || 0); return sleep((ra || Math.min(30, 2 * tries)) * 1000).then(go);
        }
        if (raw) return r;
        if (r.status === 204) return null;
        return r.text().then(function (x) {
          var j = null; try { j = x ? JSON.parse(x) : null; } catch (e) { j = null; }
          if (r.ok) return j;
          var m = j && j.error && (j.error.message || j.error.code) || ('HTTP ' + r.status);
          var c = r.status === 404 ? 'not-found' : r.status === 412 ? 'conflict' : r.status === 403 ? 'permission-denied' : r.status === 401 ? 'login_required' : 'unavailable';
          var e2 = err(c, m); e2.status = r.status; throw e2;
        });
      }, function (e) { if (e && e.code === 'login_required') throw e; throw err('unavailable', e && e.message); });
    }
    return go();
  }

  /* ===================== Tên file <-> mã tài liệu ===================== */
  var RESV = /^(con|prn|aux|nul|com\d|lpt\d|desktop\.ini|_vti_.*|\.lock)$/i;
  function encName(id) {
    var s = String(id).replace(/[%"*:<>?\\|#\u0000-\u001f]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); });
    s = s.replace(/^[ ~]/, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }).replace(/[ .]$/, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); });
    if (RESV.test(s)) s = '%' + s.charCodeAt(0).toString(16).toUpperCase() + s.slice(1);
    return s;
  }
  function decName(n) { return n.replace(/%([0-9A-Fa-f]{2})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }); }
  function segs(p) { return String(p).split('/').filter(Boolean); }
  function normPath(p) { return segs(p).join('/'); }
  function colOf(p) { var s = segs(p); s.pop(); return s.join('/'); }
  function idOf(p) { var s = segs(p); return s[s.length - 1]; }
  function filePath(p) { var s = segs(p).map(encName); s[s.length - 1] += '.json'; return s.map(encodeURIComponent).join('/'); }

  /* ===================== Kho trên máy (IndexedDB) ===================== */
  var IDB = null;
  function idbOpen(name) {
    return new Promise(function (res) {
      if (!window.indexedDB) return res(null);
      var rq; try { rq = indexedDB.open(name, 1); } catch (e) { return res(null); }
      rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = rq.onblocked = function () { res(null); };
    });
  }
  function idbAll() {
    return new Promise(function (res) {
      if (!IDB) return res([]);
      var out = [], tx = IDB.transaction('kv', 'readonly'), os = tx.objectStore('kv'), rq = os.openCursor();
      rq.onsuccess = function () { var c = rq.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); };
      rq.onerror = function () { res(out); };
    });
  }
  var idbBuf = new Map(), idbT = 0;
  function idbPut(k, v) { idbBuf.set(k, v); if (!idbT) idbT = setTimeout(idbFlush, 300); }
  function idbFlush() {
    idbT = 0; if (!IDB || !idbBuf.size) { idbBuf.clear(); return Promise.resolve(); }
    var b = idbBuf; idbBuf = new Map();
    return new Promise(function (res) {
      var tx; try { tx = IDB.transaction('kv', 'readwrite'); } catch (e) { return res(); }
      var os = tx.objectStore('kv');
      b.forEach(function (v, k) { if (v === undefined) os.delete(k); else os.put(v, k); });
      tx.oncomplete = tx.onerror = tx.onabort = function () { res(); };
    });
  }
  window.addEventListener('pagehide', function () { try { idbFlush(); } catch (e) {} });

  /* ===================== Trạng thái đồng bộ ===================== */
  var ROOT = null;            // { driveId, id, own }
  var DOCS = new Map();       // đường dẫn -> { sv: dữ liệu máy chủ (undefined = chưa có), etag, iid, lv: dữ liệu đang thấy, ver }
  var ITEMS = new Map();      // mã mục OneDrive -> { n: tên, p: mã thư mục cha, f: là thư mục }
  var IID = new Map();        // mã mục file -> đường dẫn tài liệu
  var QUEUE = [];             // { q, path, op } theo thứ tự
  var QSEQ = 0;
  var WAIT = new Map();       // q -> {res, rej}
  var deltaLink = null, synced = false, lastSync = 0;
  var VER = 0;

  function D(path) { var d = DOCS.get(path); if (!d) { d = { sv: undefined, etag: null, iid: null, lv: undefined, ver: 0 }; DOCS.set(path, d); } return d; }
  function pend(path) { for (var i = 0; i < QUEUE.length; i++) if (QUEUE[i].path === path) return true; return false; }
  function saveDoc(path) { var d = DOCS.get(path); idbPut('d:' + path, d && (d.etag || d.sv !== undefined) ? { sv: d.sv, etag: d.etag, iid: d.iid } : undefined); }

  /* ---------- áp thao tác (giống Firestore) ---------- */
  /* set gộp (merge): bản đồ con được gộp sâu, mảng và giá trị khác thay hẳn; bản đồ rỗng thay hẳn như Firestore */
  function deepMerge(dst, src) {
    var o = isObj(dst) ? dst : {};
    Object.keys(src).forEach(function (k) {
      var v = src[k];
      if (isObj(v) && Object.keys(v).length && isObj(o[k])) o[k] = deepMerge(o[k], v);
      else o[k] = jclone(v);
    });
    return o;
  }
  function applyOp(cur, op) {
    if (op.t === 'del') return undefined;
    if (op.t === 'set') return op.merge ? deepMerge(jclone(cur) || {}, op.d) : jclone(op.d);
    if (op.t === 'rep') {
      if (cur === undefined) { op.fail = 'not-found'; return cur; }
      var o = jclone(cur);
      Object.keys(op.d).forEach(function (k) {
        /* như Firestore update(): "a.b" là đường dẫn trường */
        var ks = k.split('.'), t = o;
        for (var i = 0; i < ks.length - 1; i++) { if (!isObj(t[ks[i]])) t[ks[i]] = {}; t = t[ks[i]]; }
        t[ks[ks.length - 1]] = jclone(op.d[k]);
      });
      return o;
    }
    return cur;
  }
  /* trả true nếu dữ liệu đang thấy thay đổi (khi đó mới báo cho người nghe) */
  function recompute(path) {
    var d = D(path), v = d.sv;
    QUEUE.forEach(function (x) { if (x.path === path) { var o = { t: x.op.t, d: x.op.d, merge: x.op.merge }; v = applyOp(v, o); } });
    if (d.ver && (v === d.lv || JSON.stringify(v) === JSON.stringify(d.lv))) { d.lv = v; return false; }
    d.lv = v; d.ver = ++VER; return true;
  }
  function upd(path) { if (recompute(path)) touch(path); }

  /* ---------- người nghe ---------- */
  var DL = new Map();   // đường dẫn tài liệu -> Set(hàm)
  var CL = [];          // { col, q, fn, cache: Map(id -> {ver, obj}), prev: Map(id -> ver) }
  var dirty = new Set(), notT = 0, metaDirty = false;
  function touch(path) { dirty.add(path); schedNotify(); }
  function schedNotify() { if (!notT) notT = setTimeout(notify, 0); }
  function notify() {
    notT = 0;
    var ps = dirty, all = metaDirty; dirty = new Set(); metaDirty = false;
    DL.forEach(function (set, p) { if (all || ps.has(p)) set.forEach(function (fn) { safe(fn, docSnap(p)); }); });
    var cols = new Set(); ps.forEach(function (p) { cols.add(colOf(p)); });
    CL.slice().forEach(function (l) { if (all || cols.has(l.col)) emitCol(l); });
  }
  function safe(fn, a) { try { fn(a); } catch (e) { console.error(e); } }

  /* ---------- ảnh chụp ---------- */
  function meta(hp) { return { hasPendingWrites: !!hp, fromCache: !synced }; }
  function docSnap(path) {
    var d = DOCS.get(path), v = d ? d.lv : undefined, memo, got = false;
    return {
      id: idOf(path), exists: v !== undefined, metadata: meta(pend(path)), ref: wDoc(path),
      data: function () { if (!got) { got = true; memo = jclone(v); } return memo; }
    };
  }
  function colDocs(col) {
    var n = segs(col).length + 1, out = [];
    DOCS.forEach(function (d, p) { if (d.lv !== undefined && colOf(p) === col && segs(p).length === n) out.push(p); });
    return out;
  }
  function fieldOf(o, f) { if (f === '__name__') return undefined; var s = String(f).split('.'), v = o; for (var i = 0; i < s.length; i++) { if (!isObj(v)) return undefined; v = v[s[i]]; } return v; }
  function cmpV(a, b) { if (a === b) return 0; if (a === undefined || a === null) return -1; if (b === undefined || b === null) return 1; return a < b ? -1 : a > b ? 1 : 0; }
  function runQuery(col, q) {
    var ps = colDocs(col);
    var rows = ps.map(function (p) { return { p: p, id: idOf(p), v: DOCS.get(p).lv }; });
    (q.w || []).forEach(function (w) {
      rows = rows.filter(function (r) {
        var x = fieldOf(r.v, w[0]), v = w[2];
        switch (w[1]) {
          case '==': return x === v; case '!=': return x !== v && x !== undefined;
          case '<': return x < v; case '<=': return x <= v; case '>': return x > v; case '>=': return x >= v;
          case 'in': return Array.isArray(v) && v.indexOf(x) >= 0; case 'not-in': return Array.isArray(v) && v.indexOf(x) < 0;
          case 'array-contains': return Array.isArray(x) && x.indexOf(v) >= 0;
          case 'array-contains-any': return Array.isArray(x) && Array.isArray(v) && x.some(function (y) { return v.indexOf(y) >= 0; });
        }
        return true;
      });
    });
    var ob = q.o || [];
    if (ob.length) rows = rows.filter(function (r) { return ob.every(function (o) { return fieldOf(r.v, o[0]) !== undefined; }); });
    rows.sort(function (a, b) {
      for (var i = 0; i < ob.length; i++) { var c = cmpV(fieldOf(a.v, ob[i][0]), fieldOf(b.v, ob[i][0])); if (c) return ob[i][1] === 'desc' ? -c : c; }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    if (q.l != null) rows = rows.slice(0, q.l);
    return rows;
  }
  function qSnap(col, q, l) {
    var rows = runQuery(col, q), cache = l && l.cache, prev = l && l.prev, cur = new Map(), anyPend = false;
    var docs = rows.map(function (r) {
      var d = DOCS.get(r.p), hp = pend(r.p); if (hp) anyPend = true;
      cur.set(r.id, d.ver);
      var memo, got = false;
      return {
        id: r.id, exists: true, metadata: meta(hp), ref: wDoc(r.p),
        data: function () {
          if (got) return memo; got = true;
          /* tài liệu không đổi giữa hai lần báo: trả lại đúng đối tượng cũ (app dựa vào để bỏ qua phần không đổi) */
          if (cache) { var c = cache.get(r.id); if (c && c.ver === d.ver) return (memo = c.obj); memo = jclone(d.lv); cache.set(r.id, { ver: d.ver, obj: memo }); return memo; }
          return (memo = jclone(d.lv));
        }
      };
    });
    var changes = null;
    function docChanges() {
      if (changes) return changes;
      changes = [];
      docs.forEach(function (s) { var pv = prev && prev.get(s.id); if (!prev || pv === undefined) changes.push({ type: 'added', doc: s }); else if (pv !== cur.get(s.id)) changes.push({ type: 'modified', doc: s }); });
      if (prev) prev.forEach(function (v, id) { if (!cur.has(id)) changes.push({ type: 'removed', doc: { id: id, exists: false, data: function () { return undefined; } } }); });
      return changes;
    }
    if (l) { l.prevNext = cur; if (cache) cache.forEach(function (v, id) { if (!cur.has(id)) cache.delete(id); }); }
    return { docs: docs, size: docs.length, empty: !docs.length, metadata: meta(anyPend), forEach: function (f) { docs.forEach(f); }, docChanges: docChanges };
  }
  function emitCol(l) {
    var s = qSnap(l.col, l.q, l);
    /* Firestore chỉ báo khi có thay đổi trong kết quả hoặc khi chuyển từ bản trên máy sang bản máy chủ */
    var same = l.prev && l.prev.size === l.prevNext.size && l.lastSynced === synced;
    if (same) l.prevNext.forEach(function (v, id) { if (l.prev.get(id) !== v) same = false; });
    var fn = l.fn; l.prev = l.prevNext; l.lastSynced = synced;
    if (!same || l.first) { l.first = false; safe(fn, s); }
  }

  /* ---------- lớp db giống bridge cũ ---------- */
  function wDoc(path) {
    path = normPath(path);
    return {
      id: idOf(path), path: path,
      get: function () { return fresh().then(function () { return docSnap(path); }); },
      set: function (d, o) { return write(path, { t: 'set', d: jclone(d), merge: !!(o && o.merge) }); },
      /* ghi gộp sâu như bridge cũ: chỉ đổi đúng các ô gửi lên */
      update: function (d) { return write(path, { t: 'set', d: jclone(d), merge: true }); },
      /* thay hẳn từng trường cấp 1 được gửi lên, giữ các trường khác (như Firestore update()) */
      replace: function (d) { return write(path, { t: 'rep', d: jclone(d) }); },
      delete: function () { return write(path, { t: 'del' }); },
      onSnapshot: function (ok, bad) {
        var set = DL.get(path); if (!set) DL.set(path, set = new Set());
        var fn = function (s) { ok(s); }; set.add(fn);
        ready.then(function () { if (set.has(fn)) safe(fn, docSnap(path)); });
        return function () { set.delete(fn); };
      },
      collection: function (p) { return wQuery(path + '/' + normPath(p), {}); }
    };
  }
  function wQuery(col, q) {
    col = normPath(col);
    function ext(k, v) { var n = { w: (q.w || []).slice(), o: (q.o || []).slice(), l: q.l }; if (k === 'w') n.w.push(v); else if (k === 'o') n.o.push(v); else n.l = v; return wQuery(col, n); }
    return {
      get: function () { return fresh().then(function () { return qSnap(col, q, null); }); },
      onSnapshot: function (ok, bad) {
        var l = { col: col, q: q, fn: ok, cache: new Map(), prev: null, first: true };
        ready.then(function () { if (CL.indexOf(l) < 0 && l.dead) return; CL.push(l); emitCol(l); });
        return function () { l.dead = true; var i = CL.indexOf(l); if (i >= 0) CL.splice(i, 1); };
      },
      orderBy: function (f, d) { return ext('o', [f, d === 'desc' ? 'desc' : 'asc']); },
      limit: function (n) { return ext('l', n); },
      where: function (f, op, v) { return ext('w', [f, op === 'eq' ? '==' : op === 'ne' ? '!=' : op, v]); },
      doc: function (id) { return wDoc(col + '/' + (id || autoId())); },
      add: function (d) { var r = wDoc(col + '/' + autoId()); return r.set(d).then(function () { return r; }); }
    };
  }
  function autoId() { var c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', a = new Uint8Array(20), s = ''; crypto.getRandomValues(a); for (var i = 0; i < 20; i++) s += c[a[i] % 62]; return s; }
  var dbApi = { doc: function (p) { return wDoc(p); }, collection: function (p) { return wQuery(p, {}); } };

  /* ---------- ghi ---------- */
  function write(path, op) {
    return ready.then(function () {
      if (!segs(path).length || segs(path).length % 2) return Promise.reject(err('invalid-argument', 'Đường dẫn tài liệu không hợp lệ: ' + path));
      var d = D(path);
      if (op.t === 'rep') { var probe = { t: 'rep', d: op.d }; applyOp(d.lv, probe); if (probe.fail) return Promise.reject(err('not-found', 'Chưa có tài liệu ' + path)); }
      var q = ++QSEQ;
      var item = { q: q, path: path, op: op };
      QUEUE.push(item);
      idbPut('q:' + String(q).padStart(10, '0'), item);
      recompute(path); touch(path);
      kick();
      return new Promise(function (res, rej) { WAIT.set(q, { res: res, rej: rej }); });
    });
  }
  var flushing = new Set(), kickT = 0, backoff = 0, active = 0, MAXW = 6, holdT = 0;
  function kick() { if (!kickT && !holdT) kickT = setTimeout(flushAll, 30); }
  function flushAll() {
    kickT = 0;
    if (!ROOT) return;
    var paths = []; QUEUE.forEach(function (x) { if (paths.indexOf(x.path) < 0 && !flushing.has(x.path)) paths.push(x.path); });
    paths.slice(0, Math.max(0, MAXW - active)).forEach(function (p) { active++; flushPath(p); });
  }
  function done(items, e) {
    items.forEach(function (x) {
      var i = QUEUE.indexOf(x); if (i >= 0) QUEUE.splice(i, 1);
      idbPut('q:' + String(x.q).padStart(10, '0'), undefined);
      var w = WAIT.get(x.q); if (w) { WAIT.delete(x.q); if (e) w.rej(e); else w.res(); }
    });
  }
  function fetchOne(path) {
    return gfetch(itemUrl(path) + '?$select=id,eTag,parentReference,name,file,@microsoft.graph.downloadUrl').then(function (it) {
      return download(it).then(function (v) { return { v: v, etag: it.eTag, iid: it.id, it: it }; });
    }, function (e) { if (e.code === 'not-found') return { v: undefined, etag: null, iid: null }; throw e; });
  }
  function itemUrl(path) { return '/drives/' + ROOT.driveId + '/items/' + ROOT.id + ':/' + filePath(path) + ':'; }
  function download(it) {
    var u = it['@microsoft.graph.downloadUrl'];
    var p = u ? fetch(u).then(function (r) { if (!r.ok) throw err('unavailable', 'HTTP ' + r.status); return r.text(); })
      : gfetch('/drives/' + ROOT.driveId + '/items/' + it.id + '/content', {}, true).then(function (r) { if (!r.ok) throw err(r.status === 404 ? 'not-found' : 'unavailable', 'HTTP ' + r.status); return r.text(); });
    return p.then(function (t) {
      t = t.replace(/^\uFEFF/, '');
      if (!t.trim()) return {};
      try { var v = JSON.parse(t); return isObj(v) ? v : { value: v }; } catch (e) { console.warn('File JSON hỏng, bỏ qua: ' + it.name); return { $hong: true }; }
    });
  }
  function flushPath(path) {
    if (flushing.has(path)) { active--; return; }
    var items = QUEUE.filter(function (x) { return x.path === path; });
    if (!items.length) { active--; return; }
    flushing.add(path);
    var d = D(path), attempt = 0;
    function once(base, etag) {
      var cur = base, failed = [];
      items.forEach(function (x) { var o = { t: x.op.t, d: x.op.d, merge: x.op.merge }; cur = applyOp(cur, o); if (o.fail) failed.push(x); });
      var req;
      if (cur === undefined) {
        req = etag || base !== undefined ? gfetch(itemUrl(path), { method: 'DELETE', headers: etag ? { 'If-Match': etag } : {} }).then(function () { return null; }, function (e) { if (e.code === 'not-found') return null; throw e; }) : Promise.resolve(null);
      } else {
        req = gfetch(itemUrl(path) + '/content?@microsoft.graph.conflictBehavior=replace', {
          method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }),
          body: JSON.stringify(cur)
        });
      }
      return req.then(function (it) {
        if (d.iid && (!it || it.id !== d.iid)) IID.delete(d.iid);
        d.sv = cur; d.etag = it ? it.eTag : null; d.iid = it ? it.id : null;
        if (it) { IID.set(it.id, path); if (it.parentReference && it.parentReference.id) ITEMS.set(it.id, { n: it.name, p: it.parentReference.id, f: false }); }
        saveDoc(path);
        done(failed, err('not-found', 'Chưa có tài liệu ' + path));
        done(items.filter(function (x) { return failed.indexOf(x) < 0; }));
        backoff = 0;
      }, function (e) {
        if ((e.code === 'conflict' || (e.status === 409)) && attempt < 8) {
          /* người khác vừa sửa cùng file: đọc bản mới nhất rồi áp lại thao tác của mình */
          attempt++;
          return fetchOne(path).then(function (f) {
            if (d.iid && d.iid !== f.iid) IID.delete(d.iid);
            d.sv = f.v; d.etag = f.etag; d.iid = f.iid; if (f.iid) IID.set(f.iid, path);
            return once(f.v, f.etag);
          });
        }
        throw e;
      });
    }
    once(d.sv, d.etag).then(function () {
      flushing.delete(path); upd(path); active--;
      kick();
    }, function (e) {
      flushing.delete(path); active--;
      if (e && e.code === 'login_required') { reauth(); return; }
      if (e && (e.code === 'permission-denied' || e.code === 'invalid-argument')) { done(items, e); upd(path); kick(); return; }
      /* mất mạng / máy chủ bận: giữ trong hàng chờ, thử lại sau */
      backoff = Math.min(60000, (backoff || 1000) * 2);
      clearTimeout(holdT); holdT = setTimeout(function () { holdT = 0; kick(); }, backoff);
    });
  }

  /* ---------- lấy thay đổi (delta) ---------- */
  function pathOfItem(id) {
    var parts = [], cur = id, guard = 0;
    while (cur && cur !== ROOT.id && guard++ < 64) { var it = ITEMS.get(cur); if (!it) return null; parts.unshift(it.n); cur = it.p; }
    if (cur !== ROOT.id) return null;
    var last = parts[parts.length - 1];
    if (!/\.json$/i.test(last)) return null;
    parts[parts.length - 1] = last.replace(/\.json$/i, '');
    return parts.map(decName).join('/');
  }
  var syncing = null, saveItemsT = 0;
  function saveItems() { if (!saveItemsT) saveItemsT = setTimeout(function () { saveItemsT = 0; var o = {}; ITEMS.forEach(function (v, k) { o[k] = v; }); idbPut('items', o); idbPut('delta', deltaLink); }, 500); }
  function sync(progress) {
    if (syncing) return syncing;
    syncing = (function () {
      var url = deltaLink || ('/drives/' + ROOT.driveId + '/items/' + ROOT.id + '/delta');
      var changed = [], gone = [];
      function page(u) {
        return gfetch(u).then(function (j) {
          (j.value || []).forEach(function (it) {
            if (it.id === ROOT.id) return;
            if (it.deleted) { gone.push(it.id); return; }
            ITEMS.set(it.id, { n: it.name, p: it.parentReference && it.parentReference.id, f: !!it.folder });
            if (it.file) changed.push(it);
          });
          if (j['@odata.nextLink']) { if (progress) progress('list', ITEMS.size); return page(j['@odata.nextLink']); }
          return j['@odata.deltaLink'];
        });
      }
      return page(url).catch(function (e) {
        if (e && (e.status === 410 || /resync/i.test(e.message || ''))) { deltaLink = null; ITEMS.clear(); return page('/drives/' + ROOT.driveId + '/items/' + ROOT.id + '/delta'); }
        throw e;
      }).then(function (link) {
        /* mục bị xoá: file -> tài liệu mất; thư mục -> mọi tài liệu bên trong mất */
        gone.forEach(function (id) {
          var it = ITEMS.get(id);
          var p = IID.get(id);
          if (p) dropDoc(p, id);
          if (it && it.f) {
            var pre = null; try { pre = folderPath(id); } catch (e) {}
            if (pre != null) DOCS.forEach(function (d, dp) { if (dp.indexOf(pre + '/') === 0 && d.etag && !pend(dp)) dropDoc(dp, d.iid); });
          }
          ITEMS.delete(id);
        });
        var todo = [];
        changed.forEach(function (it) {
          var p = pathOfItem(it.id);
          var old = IID.get(it.id);
          if (old && old !== p) dropDoc(old, it.id);
          if (!p) return;
          var d = D(p);
          if (d.etag === it.eTag && d.iid === it.id) return;
          todo.push({ p: p, it: it });
        });
        var i = 0, n = todo.length, fin = 0;
        function worker() {
          if (i >= n) return Promise.resolve();
          var t = todo[i++];
          return download(t.it).then(function (v) {
            var d = D(t.p);
            if (d.iid && d.iid !== t.it.id) IID.delete(d.iid);
            d.sv = v; d.etag = t.it.eTag; d.iid = t.it.id; IID.set(t.it.id, t.p);
            saveDoc(t.p); upd(t.p);
          }, function (e) {
            if (e && e.code === 'not-found') return;
            /* link tải hết hạn: lấy lại qua Graph */
            return fetchOne(t.p).then(function (f) { var d = D(t.p); d.sv = f.v; d.etag = f.etag; d.iid = f.iid; if (f.iid) IID.set(f.iid, t.p); saveDoc(t.p); upd(t.p); });
          }).then(function () { fin++; if (progress) progress('get', fin, n); return worker(); });
        }
        var ws = []; for (var k = 0; k < Math.min(8, n); k++) ws.push(worker());
        return Promise.all(ws).then(function () { deltaLink = link; saveItems(); });
      }).then(function () {
        lastSync = Date.now();
        if (!synced) { synced = true; metaDirty = true; schedNotify(); }
      });
    })().then(function (x) { syncing = null; return x; }, function (e) { syncing = null; throw e; });
    return syncing;
  }
  function folderPath(id) {
    var parts = [], cur = id, g = 0;
    while (cur && cur !== ROOT.id && g++ < 64) { var it = ITEMS.get(cur); if (!it) return null; parts.unshift(decName(it.n)); cur = it.p; }
    return cur === ROOT.id ? parts.join('/') : null;
  }
  function dropDoc(p, iid) {
    var d = DOCS.get(p); if (!d) return;
    if (iid && d.iid && d.iid !== iid) return;
    IID.delete(d.iid);
    d.sv = undefined; d.etag = null; d.iid = null;
    saveDoc(p); upd(p);
  }
  /* get(): như Firestore khi có mạng, đọc bản mới (lấy thay đổi nếu lần lấy gần nhất cũ hơn 2 giây) */
  function fresh() {
    return ready.then(function () {
      if (Date.now() - lastSync < 2000) return;
      return sync().catch(function (e) { if (e && e.code === 'login_required') reauth(); });
    });
  }
  var pollT = 0;
  function poll() {
    clearTimeout(pollT);
    var wait = document.visibilityState === 'hidden' ? 60000 : 8000;
    pollT = setTimeout(function () {
      sync().then(poll, function (e) { if (e && e.code === 'login_required') { reauth(); return; } pollT = setTimeout(poll, 15000); });
    }, Math.max(0, wait - (Date.now() - lastSync)));
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && ROOT && synced) { if (Date.now() - lastSync > 3000) sync().then(poll, poll); kick(); } });
  window.addEventListener('online', function () { if (ROOT && synced) { sync().then(poll, poll); kick(); } });

  /* ===================== Tài khoản, quyền ===================== */
  var ME = null, ADMIN = false;
  function locateRoot() {
    try { var c = JSON.parse(localStorage.getItem(LSR) || 'null'); if (c && c.acct === ME.id && c.driveId && c.id) return gfetch('/drives/' + c.driveId + '/items/' + c.id + '?$select=id,name,folder,remoteItem').then(function () { return c; }, function () { localStorage.removeItem(LSR); return locateRoot(); }); } catch (e) {}
    var enc = encodeURIComponent(FOLDER);
    return gfetch('/me/drive/root:/' + enc + '?$select=id,name,folder,remoteItem,parentReference').then(function (it) {
      if (it.remoteItem) return { driveId: it.remoteItem.parentReference.driveId, id: it.remoteItem.id, own: false };
      return { driveId: it.parentReference.driveId, id: it.id, own: true };
    }, function (e) {
      if (e.code !== 'not-found') throw e;
      return gfetch('/me/drive/sharedWithMe').then(function (j) {
        var hit = (j.value || []).filter(function (x) { var r = x.remoteItem || {}; return (x.name === FOLDER || r.name === FOLDER) && (x.folder || r.folder); })[0];
        if (!hit) return null;
        var r = hit.remoteItem || hit;
        return { driveId: r.parentReference.driveId, id: r.id, own: false };
      }, function () { return null; });
    }).then(function (r) {
      if (!r && CFG.createFolder) {
        return gfetch('/me/drive/root/children', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }) })
          .then(function (it) { return { driveId: it.parentReference.driveId, id: it.id, own: true }; });
      }
      return r;
    }).then(function (r) { if (r) { r.acct = ME.id; try { localStorage.setItem(LSR, JSON.stringify(r)); } catch (e) {} } return r; });
  }
  function userKey(email) { return String(email || '').toLowerCase(); }
  var userApi = {
    me: function () { return Promise.resolve(ME ? { id: ME.uid, name: ME.name, email: ME.email } : null); },
    id: function () { return Promise.resolve(ME ? ME.uid : null); },
    name: function () { return Promise.resolve(ME ? ME.name : ''); },
    isOwner: function () { return Promise.resolve(ADMIN); },
    can: function () { return Promise.resolve(true); },
    profiles: function (ids) {
      var m = {};
      colDocs(SYSU).forEach(function (p) { var v = DOCS.get(p).lv || {}; var o = { name: v.name, email: v.email, at: v.at }; if (v.uid) m[v.uid] = o; (v.uids || []).forEach(function (u) { m[u] = o; }); m[userKey(v.email)] = o; });
      var out = {}; (ids || []).forEach(function (id) { if (m[id]) out[id] = m[id]; });
      return Promise.resolve(out);
    }
  };
  var downloads = {
    save: function (o) {
      return new Promise(function (res) {
        var blob = o.data instanceof Blob ? o.data : new Blob([o.data]);
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = o.filename || 'tai-ve'; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); res(); }, 400);
      });
    }
  };

  function showLogin(msg) {
    var h = H2 + 'Giá vốn bánh Foremost</h2>' + MUT + 'Đăng nhập bằng tài khoản Microsoft có quyền mở thư mục dữ liệu "' + esc(FOLDER) + '" trên OneDrive.</p>' +
      '<button id="gvLogin" type="button" style="' + BTN + '">Đăng nhập bằng Microsoft</button>';
    if (msg) h += '<p role="alert" style="color:#B42318;margin:12px 0 0">' + esc(msg) + '</p>';
    whenBody(function () {
      gate(h);
      var b = document.getElementById('gvLogin');
      if (b) b.onclick = function () { b.disabled = true; login('select_account', TOK && TOK.acct && TOK.acct.email); };
    });
  }
  function showNoFolder() {
    gate(H2 + 'Chưa thấy thư mục dữ liệu</h2>' + MUT + 'Tài khoản <b>' + esc(ME.email) + '</b> chưa có thư mục "' + esc(FOLDER) + '" trên OneDrive.</p>' +
      '<p style="color:#616A70;margin:8px 0 0">Nếu bạn là người dùng được chia sẻ: mở link chia sẻ thư mục, bấm "Thêm vào Tệp của tôi", rồi tải lại trang.</p>' +
      '<button type="button" style="' + BTN + '" onclick="location.reload()">Tải lại</button><button type="button" id="gvOut" style="' + BTN2 + '">Đăng nhập tài khoản khác</button>');
    document.getElementById('gvOut').onclick = signOut;
  }
  function signOut() { tokSave(null); TOK = null; try { localStorage.removeItem(LSR); } catch (e) {} login('select_account'); }

  var resolveReady, ready = new Promise(function (r) { resolveReady = r; });
  var startT = Date.now();
  function fail(e) {
    if (e && e.code === 'login_required') return reauth();
    whenBody(function () {
      gate(H2 + 'Lỗi kết nối OneDrive</h2>' + MUT + 'Không kết nối được OneDrive' + (e && e.message ? ' (' + esc(e.message) + ')' : '') + '. Kiểm tra mạng rồi tải lại trang.</p><button type="button" style="' + BTN + '" onclick="location.reload()">Tải lại</button>');
    });
  }

  function boot() {
    handleRedirect().then(function (r) {
      if (r && r.error) {
        if (r.silent && (r.error === 'login_required' || r.error === 'interaction_required' || r.error === 'consent_required')) { showLogin(); return pending; }
        if (r.error !== 'access_denied') { showLogin('Không đăng nhập được (' + r.error + ').'); return pending; }
        showLogin(); return pending;
      }
      if (!TOK || !TOK.rt || (TOK.rtExp && TOK.rtExp < Date.now() && !(TOK.atExp > Date.now() + 120000))) {
        if (TOK && TOK.acct) return reauth();
        showLogin(); return pending;
      }
      whenBody(function () { if (!synced) gate(MUT + 'Đang mở dữ liệu…</p>'); });
      return (TOK.acct ? Promise.resolve(TOK.acct) : gfetch('/me?$select=id,displayName,userPrincipalName,mail').then(function (u) {
        var a = { id: u.id, name: u.displayName || u.userPrincipalName || '', email: userKey(u.mail || u.userPrincipalName) };
        TOK.acct = a; tokSave(TOK); return a;
      })).then(function (a) {
        ME = { id: a.id, uid: a.email || a.id, name: a.name || a.email, email: a.email };
        return locateRoot();
      }).then(function (r) {
        if (!r) { whenBody(showNoFolder); return pending; }
        ROOT = r;
        return idbOpen('gv-od:' + r.driveId + ':' + r.id).then(function (db) { IDB = db; return idbAll(); });
      }).then(function (rows) {
        var items = null;
        rows.forEach(function (kv) {
          var k = kv[0], v = kv[1];
          if (k === 'items') items = v;
          else if (k === 'delta') deltaLink = v || null;
          else if (k.slice(0, 2) === 'd:') { var p = k.slice(2), d = D(p); d.sv = v.sv; d.etag = v.etag; d.iid = v.iid; if (v.iid) IID.set(v.iid, p); }
          else if (k.slice(0, 2) === 'q:') { QUEUE.push(v); QSEQ = Math.max(QSEQ, v.q); }
        });
        if (items) Object.keys(items).forEach(function (k) { ITEMS.set(k, items[k]); }); else deltaLink = null;
        QUEUE.sort(function (a, b) { return a.q - b.q; });
        DOCS.forEach(function (d, p) { recompute(p); });
        var first = !deltaLink;
        var s = sync(function (k, a, b) {
          if (!first) return;
          whenBody(function () { gate(H2 + 'Đang tải dữ liệu lần đầu</h2>' + MUT + (k === 'list' ? 'Đang liệt kê ' + a + ' mục trên OneDrive…' : 'Đã tải ' + a + ' / ' + b + ' file. Lần sau mở app sẽ nhanh hơn nhiều.') + '</p>'); });
        });
        /* có bản trên máy: mở app ngay (fromCache), rồi báo lại khi đã lấy xong thay đổi */
        if (!first) { s.catch(function (e) { if (e && e.code === 'login_required') reauth(); }); return null; }
        return s;
      }).then(function () {
        ADMIN = ROOT.own;
        var roles = DOCS.get(SYSR + '/main'); var rv = roles && roles.lv;
        if (!ADMIN && rv && (rv.admins || []).map(userKey).indexOf(ME.email) >= 0) ADMIN = true;
        /* hồ sơ người dùng (tên hiện trong lịch sử); giữ mã Firebase cũ nếu bản chép dữ liệu đã ghi lại */
        var up = SYSU + '/' + ME.email, u0 = DOCS.get(up), uv = u0 && u0.lv;
        if (uv && uv.uid) ME.uid = uv.uid;
        gateOff();
        resolveReady();
        try { sessionStorage.removeItem('gv_od_silent'); } catch (e) {}
        wDoc(up).update({ name: ME.name, email: ME.email, msid: ME.id, at: new Date().toISOString() }).catch(function () {});
        kick(); poll();
      }).catch(fail);
    }).catch(fail);
  }

  /* ===================== Google Sheets (nút cập nhật Google Sheet) =====================
     Chỉ dùng đăng nhập Google của Firebase để lấy quyền Sheets khi bấm nút; dữ liệu app không còn ở Firebase. */
  var GS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets', GTK = 'gv_gtok', gtok = null, fbAuth = null;
  try { var gc = JSON.parse(sessionStorage.getItem(GTK) || 'null'); if (gc && gc.exp > Date.now() + 60000) gtok = gc; } catch (e) {}
  function gErr(code, msg) { return err(code, msg); }
  function gToken() {
    if (gtok && gtok.exp > Date.now() + 60000) return Promise.resolve(gtok.t);
    if (!window.firebase || !firebase.initializeApp || !window.KK_FIREBASE_CONFIG) return Promise.reject(gErr('not_granted', 'Chưa tải được thư viện đăng nhập Google.'));
    if (!fbAuth) { var app = firebase.apps && firebase.apps.length ? firebase.app() : firebase.initializeApp(window.KK_FIREBASE_CONFIG); fbAuth = app.auth(); }
    var p = new firebase.auth.GoogleAuthProvider();
    p.addScope(GS_SCOPE);
    p.setCustomParameters({ prompt: 'select_account' });
    return fbAuth.signInWithPopup(p).then(function (r) {
      var t = r && r.credential && r.credential.accessToken;
      if (!t) throw gErr('not_granted', 'Google không trả quyền Sheets.');
      gtok = { t: t, exp: Date.now() + 55 * 60000 };
      try { sessionStorage.setItem(GTK, JSON.stringify(gtok)); } catch (e) {}
      return t;
    }, function (e) {
      var c = e && e.code || '';
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') throw gErr('consent_declined', 'Đã đóng cửa sổ cấp quyền Google.');
      if (c === 'auth/popup-blocked') throw gErr('not_granted', 'Trình duyệt chặn cửa sổ cấp quyền Google. Bấm lại nút cập nhật.');
      throw gErr(c || 'not_granted', e && e.message);
    });
  }
  function gsFetch(url, opt) {
    return gToken().then(function (t) {
      opt = opt || {};
      opt.headers = Object.assign({ Authorization: 'Bearer ' + t }, opt.body ? { 'Content-Type': 'application/json' } : {});
      return fetch(url, opt);
    }).then(function (r) {
      return r.text().then(function (x) {
        var j = null; try { j = x ? JSON.parse(x) : {}; } catch (e) { j = { raw: x }; }
        if (r.ok) return j;
        if (r.status === 401) { gtok = null; try { sessionStorage.removeItem(GTK); } catch (e) {} }
        var m = j && j.error && j.error.message || ('HTTP ' + r.status);
        throw gErr(r.status === 429 ? 'rate_limited' : r.status === 401 || r.status === 403 ? 'not_granted' : 'upstream_error', m);
      });
    });
  }
  var SH = 'https://sheets.googleapis.com/v4/spreadsheets';
  var mcpApi = {
    callTool: function (srv, tool, inp) {
      inp = inp || {};
      var run;
      if (tool === 'get_spreadsheet') {
        var f = inp.fields ? (Array.isArray(inp.fields) ? inp.fields.join(',') : String(inp.fields)) : '';
        run = gsFetch(SH + '/' + encodeURIComponent(inp.spreadsheetId) + (f ? '?fields=' + encodeURIComponent(f) : ''));
      } else if (tool === 'update_spreadsheet') {
        run = gsFetch(SH + '/' + encodeURIComponent(inp.spreadsheetId) + ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: inp.requests || [] }) });
      } else if (tool === 'create_file' && /spreadsheet/.test(inp.contentMimeType || '')) {
        run = gsFetch(SH, { method: 'POST', body: JSON.stringify({ properties: { title: inp.title || 'Báo cáo' } }) }).then(function (j) { return { id: j.spreadsheetId, url: j.spreadsheetUrl }; });
      } else {
        run = Promise.reject(gErr('upstream_error', 'Bản web chưa hỗ trợ ' + srv + ' / ' + tool + '.'));
      }
      return run.then(function (j) { return { payload: j }; });
    }
  };

  /* dùng cho trang quản trị / chép dữ liệu */
  window.GVOD = {
    ready: ready, root: function () { return ROOT; }, me: function () { return ME; }, isAdmin: function () { return ADMIN; },
    folder: FOLDER, sysUsers: SYSU, sysRoles: SYSR, db: dbApi, graph: gfetch, sync: sync, signOut: signOut,
    pendingCount: function () { return QUEUE.length; },
    flushed: function () { return new Promise(function (res) { (function w() { if (!QUEUE.length) res(); else setTimeout(w, 300); })(); }); },
    paths: function () { var a = []; DOCS.forEach(function (d, p) { if (d.lv !== undefined) a.push(p); }); return a.sort(); },
    read: function (p) { var d = DOCS.get(normPath(p)); return d ? jclone(d.lv) : undefined; }
  };
  window.claude = {
    use: function (name) {
      if (name === 'mcp') return ready.then(function () { return gToken().then(function () { return mcpApi; }, function () { return mcpApi; }); });
      return ready.then(function () { return name === 'db' ? dbApi : name === 'user' ? userApi : name === 'downloads' ? downloads : null; });
    }
  };
  boot();
})();
