/*
 * Cầu nối Firebase cho app Notebook TM (chuyển từ artifact Claude lên web, trang riêng tm01-accounting.web.app).
 * - Đăng nhập Google, chỉ tài khoản trong danh sách st_roles/main (hoặc chủ sở hữu dự án) mới vào được.
 * - Dữ liệu nằm trong Cloud Firestore dưới st_root/main/<đường dẫn cũ>, tách hẳn khỏi app kiểm kê và giá vốn.
 * - Cung cấp window.claude.use('db' | 'user' | 'downloads' | 'permissions' | 'mcp') giống môi trường artifact cũ,
 *   nên phần còn lại của app gần như không phải sửa.
 * - 'mcp' thay cho kết nối Gmail / Google Calendar của claude.ai: gọi thẳng Gmail API và Calendar API bằng quyền Google
 *   của người đang đăng nhập (xin thêm quyền qua cửa sổ Google khi bấm "Cho phép", nhớ 55 phút).
 * - Khoá (acquire) để hai tab không gửi trùng một email nhắc: dùng giao dịch Firestore trên st_locks/<đường dẫn>.
 */
(function () {
  'use strict';
  var ROOT = 'st_root/main/';
  var ROLES = 'st_roles/main';
  var USERS = 'st_users/';
  var LOCKS = 'st_locks/';
  var cfg = window.KK_FIREBASE_CONFIG;
  var pending = new Promise(function () {});
  var UA = navigator.userAgent || '';
  var IOS = /iPhone|iPad|iPod/i.test(UA);
  var IN_APP = /Zalo|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|TikTok|; wv\)/i.test(UA) || (IOS && !/Safari\//.test(UA));

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- màn hình đăng nhập và màn chờ: thẻ kính trên nền chủ đề, theo app Giá vốn ---------- */
  var GVT = {
    sang: { bg: '#86A3C8 url(kinh-sang-bg.jpg) center/cover no-repeat', card: 'rgba(241,245,250,.80)', edge: 'rgba(255,255,255,.75)', tx: '#16202B', mu: '#5B6876', btn: 'linear-gradient(180deg,#3E83DB,#1F5FBE)', ink: '#fff', bar: '#2B6FD4', tr: 'rgba(20,40,70,.1)', logo: 'logo-tm-xanh-sang-lon.webp', err: '#B42318' , foot: 'rgba(255,255,255,.9)' },
    toi: { bg: '#050B14 url(kinh-toi-bg.jpg) center/cover no-repeat', card: 'rgba(8,15,27,.70)', edge: 'rgba(150,200,255,.18)', tx: '#E4ECF6', mu: '#8FA3BA', btn: 'linear-gradient(180deg,#5ED0FF,#1F9BEA)', ink: '#04121E', bar: '#38BDF8', tr: 'rgba(150,200,255,.14)', logo: 'logo-tm-xanh-toi-lon.webp', err: '#FF8A7E' , foot: 'rgba(220,235,255,.75)' },
    dongsang: { bg: '#e9ded3 url(kd-sang.webp) center/cover no-repeat', card: 'rgba(255,253,251,.84)', edge: '#fff', tx: '#17110E', mu: '#5F534B', btn: 'linear-gradient(170deg,#cf5c22,#a03c0d)', ink: '#fff', bar: '#D2561B', tr: 'rgba(60,35,20,.1)', logo: 'logo-tm-dong-sang-lon.webp', err: '#B42318' , foot: '#5F534B' },
    dongtoi: { bg: '#120d0b url(kd-toi.webp) center/cover no-repeat', card: 'rgba(22,16,13,.78)', edge: 'rgba(255,238,226,.22)', tx: '#FCF8F3', mu: '#C9BEB5', btn: 'linear-gradient(170deg,#d8672b,#a9400f)', ink: '#fff', bar: '#FF9A5F', tr: 'rgba(255,238,226,.12)', logo: 'logo-tm-dong-toi-lon.webp', err: '#FF8A7E', foot: 'rgba(252,248,243,.7)' }
  };
  function TH() { var t = document.documentElement.getAttribute('data-gv'); return GVT[t] || GVT.sang; }
  var BTN, BTN2, MU, ERR;
  function styles() {
    var t = TH();
    MU = t.mu; ERR = t.err;
    BTN = 'display:block;width:100%;box-sizing:border-box;text-align:center;text-decoration:none;border:0;border-radius:999px;background:' + t.btn + ';color:' + t.ink + ';font:600 14px inherit;padding:12px 14px;cursor:pointer;margin-top:16px;box-shadow:0 10px 22px -10px rgba(10,15,25,.6)';
    BTN2 = 'display:block;width:100%;box-sizing:border-box;text-align:center;border:1px solid ' + t.edge + ';border-radius:999px;background:transparent;color:' + t.tx + ';font:600 14px inherit;padding:11px 14px;cursor:pointer;margin-top:10px';
  }
  styles();
  function gate(html, boot) {
    styles();
    var t = TH(), g = document.getElementById('st-gate');
    if (!g) {
      g = document.createElement('div');
      g.id = 'st-gate';
      (document.body || document.documentElement).appendChild(g);
    }
    g.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:' + t.bg + ';display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;font:14px/1.5 "Lexend",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:' + t.tx;
    g.innerHTML = '<div style="background:' + t.card + ';-webkit-backdrop-filter:blur(26px) saturate(1.2);backdrop-filter:blur(26px) saturate(1.2);border:1px solid ' + t.edge + ';box-shadow:0 30px 70px -30px rgba(0,0,0,.6);border-radius:28px;max-width:400px;width:100%;box-sizing:border-box;padding:28px 26px 26px;text-align:center">' +
      '<div style="width:72px;height:72px;margin:0 auto 14px;border-radius:20px;background:url(' + t.logo + ') center/100% 100% no-repeat;box-shadow:0 12px 26px -12px rgba(0,0,0,.55)" role="img" aria-label="TM"></div>' +
      '<div style="font-size:11px;font-weight:600;letter-spacing:.14em;color:' + t.mu + ';margin:0 0 4px">NOTEBOOK TM</div>' +
      html + '</div>' +
      '<div style="font-size:12px;color:' + t.foot + '">Notebook TM</div>';
    if (boot) {
      var bar = g.querySelector('[data-bar]'), pc = g.querySelector('[data-pc]'), v = 8;
      clearInterval(gate._t);
      gate._t = setInterval(function () { if (!bar.isConnected) { clearInterval(gate._t); return; } v = Math.min(92, v + (92 - v) * 0.12); bar.style.width = v + '%'; pc.textContent = Math.round(v) + '%'; }, 120);
    }
    return g;
  }
  function bootCard(msg) {
    var t = TH();
    return '<h2 style="margin:0 0 14px;font-size:18px;font-weight:700">' + msg + '</h2>' +
      '<div style="height:6px;border-radius:3px;background:' + t.tr + ';overflow:hidden"><div data-bar style="height:100%;width:8%;border-radius:3px;background:' + t.bar + ';transition:width .2s"></div></div>' +
      '<div data-pc style="margin-top:8px;font-size:12px;font-weight:600;color:' + t.mu + ';font-variant-numeric:tabular-nums">8%</div>';
  }
  function gateOff() { var g = document.getElementById('st-gate'); if (!g) return; clearInterval(gate._t); var b = g.querySelector('[data-bar]'); if (b) { b.style.width = '100%'; g.querySelector('[data-pc]').textContent = '100%'; } g.style.transition = 'opacity .28s'; g.style.opacity = '0'; g.style.pointerEvents = 'none'; setTimeout(function () { g.remove(); }, 300); }

  function whenBody(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  if (!window.firebase || !firebase.initializeApp || !cfg) {
    window.claude = { use: function () { return pending; } };
    whenBody(function () { gate('<h2 style="margin:0 0 6px;font-size:17px">Chưa tải được Firebase</h2><p style="margin:0">Kiểm tra kết nối mạng rồi tải lại trang.</p>'); });
    return;
  }

  var HOST = location.host || 'tm01-accounting.web.app';
  var HOME = 'https://' + HOST + '/';
  var ESCAPE = IOS ? 'x-safari-' + HOME
    : 'intent://' + HOST + '/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(HOME) + ';end';
  if (IN_APP) {
    try { if (!sessionStorage.getItem('stEsc')) { sessionStorage.setItem('stEsc', '1'); setTimeout(function () { location.href = ESCAPE; }, 150); } } catch (e) {}
  }

  firebase.initializeApp(cfg);
  var auth = firebase.auth(), fs = firebase.firestore();
  try { fs.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}

  /* ---------- mã hoá / giải mã mảng lồng nhau (Firestore không cho mảng trong mảng) ---------- */
  function enc(v) {
    if (Array.isArray(v)) return v.map(function (x) { return Array.isArray(x) ? { $a: enc(x) } : enc(x); });
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = enc(v[k]); }); return o; }
    return v;
  }
  function dec(v) {
    if (Array.isArray(v)) return v.map(dec);
    if (v && typeof v === 'object') {
      var ks = Object.keys(v);
      if (ks.length === 1 && ks[0] === '$a' && Array.isArray(v.$a)) return dec(v.$a);
      var o = {}; ks.forEach(function (k) { o[k] = dec(v[k]); }); return o;
    }
    return v;
  }
  function clean(x) { try { return enc(JSON.parse(JSON.stringify(x))); } catch (e) { return enc(x); } }

  /* ---------- lớp db giống artifact ---------- */
  function wSnap(s) {
    var memo, got = false;
    return {
      id: s.id, exists: s.exists, metadata: s.metadata,
      data: function () { if (!got) { got = true; memo = s.exists ? dec(s.data()) : undefined; } return memo; }
    };
  }
  function wQS(q) {
    var docs = q.docs.map(wSnap);
    return { docs: docs, size: q.size, empty: q.empty, metadata: q.metadata, forEach: function (f) { docs.forEach(f); }, docChanges: function () { return q.docChanges().map(function (c) { return { type: c.type, doc: wSnap(c.doc) }; }); } };
  }
  function lockId(path) { return path.replace(/\//g, '__'); }
  function wDoc(r, rel) {
    return {
      id: r.id, path: rel,
      get: function () { return r.get().then(wSnap); },
      set: function (d, o) { return r.set(clean(d), o || {}); },
      /* Ghi gộp sâu giống db artifact: chỉ đổi đúng các ô gửi lên. */
      update: function (d) { return r.set(clean(d), { merge: true }); },
      delete: function () { return r.delete(); },
      onSnapshot: function (ok, err) { return r.onSnapshot(function (s) { ok(wSnap(s)); }, err); },
      collection: function (p) { return wQuery(r.collection(p), rel + '/' + p); },
      /* Khoá ngắn hạn: chỉ một tab được giữ trong ttlMs. */
      acquire: function (o) {
        o = o || {};
        var holder = String(o.holder || 'tab'), ttl = Math.max(1000, Number(o.ttlMs) || 60000);
        var lr = fs.doc(LOCKS + lockId(rel));
        return fs.runTransaction(function (tx) {
          return tx.get(lr).then(function (s) {
            var now = Date.now(), cur = s.exists ? s.data() : null;
            if (cur && cur.holder !== holder && Number(cur.until) > now) return { acquired: false };
            tx.set(lr, { holder: holder, until: now + ttl });
            return { acquired: true };
          });
        }).catch(function () { return { acquired: false }; });
      },
      release: function (o) {
        var lr = fs.doc(LOCKS + lockId(rel)), holder = String(o && o.holder || 'tab');
        return lr.get().then(function (s) { if (s.exists && s.data().holder === holder) return lr.delete(); }).catch(function () {});
      }
    };
  }
  function wQuery(q, rel) {
    return {
      get: function () { return q.get().then(wQS); },
      onSnapshot: function (ok, err) { return q.onSnapshot(function (s) { ok(wQS(s)); }, err); },
      orderBy: function (f, d) { return wQuery(q.orderBy(f, d), rel); },
      limit: function (n) { return wQuery(q.limit(n), rel); },
      where: function (f, op, v) { return wQuery(q.where(f, op === '==' || op === 'eq' ? '==' : op === 'ne' ? '!=' : op, v), rel); },
      doc: function (id) { return wDoc(q.doc(id), rel + '/' + id); },
      add: function (d) { return q.add(clean(d)).then(function (r) { return wDoc(r, rel + '/' + r.id); }); }
    };
  }
  var dbApi = {
    doc: function (p) { return wDoc(fs.doc(ROOT + p), p); },
    collection: function (p) { return wQuery(fs.collection(ROOT + p), p); }
  };

  /* ---------- tài khoản ---------- */
  var st = { user: null, admin: false, started: false };
  var resolveReady, ready = new Promise(function (r) { resolveReady = r; });
  var userApi = {
    me: function () { var u = st.user; return Promise.resolve(u ? { id: u.uid, name: u.displayName || u.email, email: u.email } : null); },
    id: function () { return Promise.resolve(st.user ? st.user.uid : null); },
    name: function () { return Promise.resolve(st.user ? (st.user.displayName || st.user.email || '') : ''); },
    isOwner: function () { return Promise.resolve(st.admin); },
    can: function () { return Promise.resolve(true); },
    profiles: function (ids) {
      return Promise.all(ids.map(function (id) {
        return fs.doc(USERS + id).get().then(function (s) { return [id, s.exists ? s.data() : null]; }, function () { return [id, null]; });
      })).then(function (rows) { var m = {}; rows.forEach(function (r) { if (r[1]) m[r[0]] = r[1]; }); return m; });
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

  function showLogin(err) {
    var h = '';
    if (IN_APP) {
      h += '<p style="color:'+MU+';margin:0">Google không cho đăng nhập ngay trong Zalo, Messenger, Facebook. Bấm nút dưới để mở bằng ' + (IOS ? 'Safari' : 'Chrome') + '.</p><a style="' + BTN + '" href="' + esc(ESCAPE) + '">Mở bằng ' + (IOS ? 'Safari' : 'Chrome') + '</a>';
    } else {
      h += '<h2 style="margin:0 0 6px;font-size:20px;font-weight:700">Đăng nhập</h2><p style="color:'+MU+';margin:0">Đăng nhập bằng tài khoản Google (Gmail) đã được cấp quyền.</p><button id="stLogin" type="button" style="' + BTN + '">Đăng nhập bằng Google</button>';
    }
    if (err) h += '<p role="alert" style="color:' + ERR + ';margin:12px 0 0">' + esc(err) + '</p>';
    gate(h);
    var b = document.getElementById('stLogin');
    if (b) b.onclick = function () {
      b.disabled = true;
      var p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      auth.signInWithPopup(p).catch(function (e) {
        var c = e && e.code || '';
        if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') return auth.signInWithRedirect(p);
        if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') { b.disabled = false; return; }
        showLogin(c === 'auth/unauthorized-domain' ? 'Tên miền này chưa được thêm vào Firebase (Authentication → Settings → Authorized domains).' : 'Không đăng nhập được (' + c + ').');
      });
    };
  }
  function showDenied(u) {
    gate('<h2 style="margin:0 0 6px;font-size:17px">Tài khoản chưa được cấp quyền</h2><p style="margin:0 0 6px">Đang đăng nhập bằng <b>' + esc(u.email || '') + '</b>.</p><p style="color:'+MU+';margin:0">Notebook TM chỉ mở cho tài khoản trong danh sách được phép. Gửi email này cho quản trị rồi tải lại trang.</p><button type="button" style="' + BTN + '" onclick="location.reload()">Tải lại</button><button type="button" id="stOut" style="' + BTN2 + '">Đăng nhập tài khoản khác</button>');
    document.getElementById('stOut').onclick = function () { auth.signOut(); };
  }

  auth.getRedirectResult().catch(function (e) { if (e && e.code) showLogin('Không đăng nhập được (' + e.code + ').'); });
  whenBody(function () { if (!st.user && !st.started) showLogin(); });

  auth.onAuthStateChanged(function (u) {
    if (st.started) { if (!u || !st.user || u.uid !== st.user.uid) location.reload(); return; }
    st.user = u;
    if (!u) { whenBody(function () { showLogin(); }); return; }
    whenBody(function () { gate(bootCard('Đang mở Notebook TM…'), true); });
    fs.doc(ROLES).get().then(function (s) {
      var r = s.exists ? s.data() : {}, em = (u.email || '').toLowerCase();
      /* chưa có danh sách mà đọc được tức là chủ sở hữu (theo quy tắc Firestore): cho làm quản trị để khởi tạo */
      st.admin = !s.exists || (r.owner || '').toLowerCase() === em || (r.admins || []).map(function (x) { return String(x).toLowerCase(); }).indexOf(em) >= 0;
      st.email = em;
      st.started = true;
      fs.doc(USERS + u.uid).set({ name: u.displayName || u.email || 'Người dùng', email: em, at: new Date().toISOString() }, { merge: true }).catch(function () {});
      gateOff();
      resolveReady();
    }).catch(function (e) {
      if (e && e.code === 'permission-denied') { showDenied(u); return; }
      gate('<h2 style="margin:0 0 6px;font-size:17px">Lỗi kết nối</h2><p style="margin:0">Không kết nối được máy chủ' + (e && e.code ? ' (' + esc(e.code) + ')' : '') + '. Kiểm tra mạng rồi tải lại trang.</p><button type="button" style="' + BTN + '" onclick="location.reload()">Tải lại</button>');
    });
  });

  /* ---------- Gmail + Google Calendar: thay cho kết nối của claude.ai ---------- */
  var G_SCOPES = ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/calendar.events'];
  var GTK = 'st_gtok', gtok = null;
  /* giữ quyền trong localStorage để thoát app rồi mở lại (kể cả app ở màn hình chính iPhone) vẫn còn, cho đến khi Google hết hạn (khoảng 1 giờ) */
  var GWAS = 'st_gwas';
  try { sessionStorage.removeItem(GTK); var gc = JSON.parse(localStorage.getItem(GTK) || 'null'); if (gc && gc.u && gc.exp > Date.now() + 60000) gtok = gc; else localStorage.removeItem(GTK); } catch (e) {}
  function gErr(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  function tokOk() { var u = auth.currentUser; return !!(u && gtok && gtok.u === u.uid && gtok.exp > Date.now() + 60000); }
  /* Mở cửa sổ Google xin quyền: chỉ gọi khi người dùng vừa bấm nút, để trình duyệt không chặn. */
  function askToken() {
    var u = auth.currentUser;
    if (!u) return Promise.reject(gErr('consent_required', 'Chưa đăng nhập.'));
    if (tokOk()) return Promise.resolve(gtok.t);
    var p = new firebase.auth.GoogleAuthProvider();
    G_SCOPES.forEach(function (s) { p.addScope(s); });
    p.setCustomParameters({ login_hint: u.email || '' });
    return u.reauthenticateWithPopup(p).then(function (r) {
      var t = r && r.credential && r.credential.accessToken;
      if (!t) throw gErr('consent_required', 'Google không trả quyền.');
      gtok = { t: t, u: u.uid, exp: Date.now() + 55 * 60000 };
      try { localStorage.setItem(GTK, JSON.stringify(gtok)); localStorage.setItem(GWAS, u.uid); } catch (e) {}
      return t;
    }, function (e) {
      var c = e && e.code || '';
      if (c === 'auth/user-mismatch') throw gErr('consent_required', 'Hãy chọn đúng tài khoản Google đang đăng nhập Notebook TM.');
      throw gErr('consent_required', 'Chưa cấp quyền Google' + (c ? ' (' + c + ')' : '') + '.');
    });
  }
  function dropToken() { gtok = null; try { localStorage.removeItem(GTK); } catch (e) {} }
  function gFetch(url, opt) {
    if (!tokOk()) return Promise.reject(gErr('consent_required', 'Quyền Google đã hết hạn, bấm "Cho phép" để cấp lại.'));
    opt = opt || {};
    opt.headers = Object.assign({ Authorization: 'Bearer ' + gtok.t }, opt.body ? { 'Content-Type': 'application/json' } : {});
    return fetch(url, opt).then(function (r) {
      return r.text().then(function (x) {
        var j = null; try { j = x ? JSON.parse(x) : {}; } catch (e) { j = { raw: x }; }
        if (r.ok) return j;
        var m = j && j.error && j.error.message || ('HTTP ' + r.status);
        if (r.status === 401) { dropToken(); throw gErr('consent_required', 'Quyền Google đã hết hạn.'); }
        if (r.status === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(m)) throw gErr('tool_error', 'API chưa được bật trong dự án Firebase (Google Cloud → APIs): ' + m);
        if (r.status === 403 && /insufficient|scope/i.test(m)) { dropToken(); throw gErr('consent_required', m); }
        if (r.status === 404 || r.status === 410) throw gErr('tool_error', 'not found: ' + m);
        if (r.status === 429 || r.status >= 500) throw gErr('server_unavailable', m);
        throw gErr('tool_error', m);
      });
    }, function (e) { throw gErr('server_unavailable', e && e.message || 'Lỗi mạng'); });
  }

  function b64utf8(s) { return btoa(unescape(encodeURIComponent(s))); }
  function b64url(s) { return s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function wrap76(s) { return s.replace(/(.{76})/g, '$1\r\n'); }
  function sendMail(inp) {
    var to = Array.isArray(inp.to) ? inp.to : String(inp.to || '').split(/[,;\s]+/);
    to = to.map(function (x) { return String(x).trim(); }).filter(function (x) { return /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(x); });
    if (!to.length) return Promise.reject(gErr('tool_error', 'Không có địa chỉ nhận hợp lệ.'));
    var html = inp.htmlBody || ('<pre>' + esc(inp.body || '') + '</pre>');
    var mime = [
      'To: ' + to.join(', '),
      'Subject: =?UTF-8?B?' + b64utf8(String(inp.subject || '').replace(/[\r\n]+/g, ' ')) + '?=',
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      wrap76(b64utf8(html))
    ].join('\r\n');
    return gFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', body: JSON.stringify({ raw: b64url(btoa(mime)) }) });
  }

  var CAL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
  var TZ = (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh'; } catch (e) { return 'Asia/Ho_Chi_Minh'; } })();
  function calBody(inp, partial) {
    var b = {};
    if (inp.summary != null) b.summary = inp.summary;
    if (inp.description != null) b.description = inp.description;
    if (inp.location != null) b.location = inp.location;
    if (inp.startTime) b.start = { dateTime: inp.startTime, timeZone: TZ };
    if (inp.endTime) b.end = { dateTime: inp.endTime, timeZone: TZ };
    if (inp.overrideReminders) b.reminders = { useDefault: false, overrides: inp.overrideReminders };
    if (inp.recurrenceData) b.recurrence = inp.recurrenceData;
    else if (!partial) delete b.recurrence;
    return b;
  }
  var mcpApi = {
    callTool: function (srv, tool, inp) {
      inp = inp || {};
      var run;
      if (srv === 'Gmail' && tool === 'send_message') run = sendMail(inp);
      else if (tool === 'create_event') run = gFetch(CAL + '?sendUpdates=none', { method: 'POST', body: JSON.stringify(calBody(inp)) });
      else if (tool === 'update_event') run = gFetch(CAL + '/' + encodeURIComponent(inp.eventId) + '?sendUpdates=none', { method: 'PATCH', body: JSON.stringify(calBody(inp, true)) });
      else if (tool === 'delete_event') run = gFetch(CAL + '/' + encodeURIComponent(inp.eventId) + '?sendUpdates=none', { method: 'DELETE' });
      else run = Promise.reject(gErr('tool_error', 'Bản web chưa hỗ trợ ' + srv + ' / ' + tool + '.'));
      return run.then(function (j) { return { payload: j }; });
    }
  };
  /* Quyền: "granted" khi còn quyền Google trong 55 phút; request() mở cửa sổ Google (cần gọi ngay khi bấm nút). */
  var permApi = {
    state: function () { return Promise.resolve(tokOk() ? 'granted' : 'prompt'); },
    request: function () { return askToken().then(function () { return 'granted'; }, function () { return 'prompt'; }); }
  };

  window.ST = { auth: auth, fs: fs, root: ROOT, roles: ROLES, enc: enc, dec: dec, ready: ready, isAdmin: function () { return st.admin; }, gExp: function () { return tokOk() ? gtok.exp : 0; }, gWas: function () { try { var u = auth.currentUser; return !!(u && localStorage.getItem(GWAS) === u.uid); } catch (e) { return false; } }, email: function () { return st.email || ''; }, signOut: function () { dropToken(); return auth.signOut(); } };
  window.claude = {
    use: function (name) {
      return ready.then(function () {
        return name === 'db' ? dbApi : name === 'user' ? userApi : name === 'downloads' ? downloads : name === 'mcp' ? mcpApi : name === 'permissions' ? permApi : null;
      });
    }
  };
})();
