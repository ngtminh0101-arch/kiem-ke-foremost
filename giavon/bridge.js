/*
 * Cầu nối Firebase cho app Giá vốn bánh (chuyển từ artifact Claude lên web).
 * - Đăng nhập Google, chỉ tài khoản trong danh sách gv_roles/main mới vào được.
 * - Dữ liệu nằm trong Cloud Firestore dưới gv_root/main/<đường dẫn cũ>, tách hẳn khỏi app kiểm kê.
 * - Cung cấp window.claude.use('db' | 'user' | 'downloads') giống môi trường artifact cũ,
 *   nên phần còn lại của app không phải sửa.
 * - Firestore không cho mảng nằm trong mảng: mảng con được bọc {"$a":[...]} khi ghi và gỡ ra khi đọc.
 */
(function () {
  'use strict';
  var ROOT = 'gv_root/main/';
  var ROLES = 'gv_roles/main';
  var cfg = window.KK_FIREBASE_CONFIG;
  var pending = new Promise(function () {});
  var UA = navigator.userAgent || '';
  var IOS = /iPhone|iPad|iPod/i.test(UA);
  var MOBILE = IOS || /Android/i.test(UA);
  var IN_APP = /Zalo|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|TikTok|; wv\)/i.test(UA) || (IOS && !/Safari\//.test(UA));

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- màn hình đăng nhập (phủ lên trên màn hình mở app) ---------- */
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
  var BTN = 'display:block;width:100%;box-sizing:border-box;text-align:center;text-decoration:none;border:0;border-radius:6px;background:#0E7490;color:#fff;font:600 14px inherit;padding:10px 12px;cursor:pointer;margin-top:12px';
  var BTN2 = BTN.replace('background:#0E7490;color:#fff', 'background:#fff;color:#161C20;border:1px solid #CBCFD1');

  function whenBody(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  if (!window.firebase || !firebase.initializeApp || !cfg) {
    window.claude = { use: function () { return pending; } };
    whenBody(function () { gate('<h2 style="margin:0 0 6px;font-size:18px">Chưa tải được Firebase</h2><p>Kiểm tra kết nối mạng rồi tải lại trang.</p>'); });
    return;
  }

  var HOME = 'https://' + cfg.authDomain + '/giavon/';
  var ESCAPE = IOS ? 'x-safari-' + HOME
    : 'intent://' + cfg.authDomain + '/giavon/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(HOME) + ';end';
  if (IN_APP) {
    try { if (!sessionStorage.getItem('gvEsc')) { sessionStorage.setItem('gvEsc', '1'); setTimeout(function () { location.href = ESCAPE; }, 150); } } catch (e) {}
  }
  if (MOBILE && !IN_APP && location.hostname !== cfg.authDomain && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    location.replace(HOME + location.search + location.hash);
    return;
  }

  firebase.initializeApp(cfg);
  var auth = firebase.auth(), fs = firebase.firestore();
  try { fs.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}

  /* ---------- mã hoá / giải mã mảng lồng nhau ---------- */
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

  /* ---------- lớp db giống artifact: doc / collection / orderBy / limit / where ---------- */
  function wSnap(s) {
    return { id: s.id, exists: s.exists, metadata: s.metadata, ref: s.ref ? wDoc(s.ref) : null, data: function () { return s.exists ? dec(s.data()) : undefined; } };
  }
  function wQS(q) {
    var docs = q.docs.map(wSnap);
    return { docs: docs, size: q.size, empty: q.empty, metadata: q.metadata, forEach: function (f) { docs.forEach(f); }, docChanges: function () { return q.docChanges().map(function (c) { return { type: c.type, doc: wSnap(c.doc) }; }); } };
  }
  function wDoc(r) {
    return {
      id: r.id, path: r.path,
      get: function () { return r.get().then(wSnap); },
      set: function (d, o) { return r.set(clean(d), o); },
      update: function (d) {
        var c = clean(d);
        return r.update(c).catch(function (e) { if (e && e.code === 'not-found') return r.set(c, { merge: true }); throw e; });
      },
      delete: function () { return r.delete(); },
      onSnapshot: function (ok, err) { return r.onSnapshot(function (s) { ok(wSnap(s)); }, err); },
      collection: function (p) { return wQuery(r.collection(p)); }
    };
  }
  function wQuery(q) {
    return {
      get: function () { return q.get().then(wQS); },
      onSnapshot: function (ok, err) { return q.onSnapshot(function (s) { ok(wQS(s)); }, err); },
      orderBy: function (f, d) { return wQuery(q.orderBy(f, d)); },
      limit: function (n) { return wQuery(q.limit(n)); },
      where: function (f, op, v) { return wQuery(q.where(f, op === '==' || op === 'eq' ? '==' : op === 'ne' ? '!=' : op, v)); },
      doc: function (id) { return wDoc(q.doc(id)); },
      add: function (d) { return q.add(clean(d)).then(wDoc); }
    };
  }
  var dbApi = {
    doc: function (p) { return wDoc(fs.doc(ROOT + p)); },
    collection: function (p) { return wQuery(fs.collection(ROOT + p)); }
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
        return fs.doc('users/' + id).get().then(function (s) { return [id, s.exists ? s.data() : null]; }, function () { return [id, null]; });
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
    var h = '<h2 style="margin:0 0 6px;font-size:18px">Giá vốn bánh Foremost</h2>';
    if (IN_APP) {
      h += '<p style="color:#616A70;margin:0">Google không cho đăng nhập ngay trong Zalo, Messenger, Facebook. Bấm nút dưới để mở bằng ' + (IOS ? 'Safari' : 'Chrome') + '.</p><a style="' + BTN + '" href="' + esc(ESCAPE) + '">Mở bằng ' + (IOS ? 'Safari' : 'Chrome') + '</a>';
    } else {
      h += '<p style="color:#616A70;margin:0">Dùng tài khoản Google (Gmail) đã được quản trị cấp quyền.</p><button id="gvLogin" type="button" style="' + BTN + '">Đăng nhập bằng Google</button>';
    }
    if (err) h += '<p role="alert" style="color:#B42318;margin:12px 0 0">' + esc(err) + '</p>';
    gate(h);
    var b = document.getElementById('gvLogin');
    if (b) b.onclick = function () {
      b.disabled = true;
      var p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      if (MOBILE) { auth.signInWithRedirect(p).catch(function (e) { showLogin('Không đăng nhập được (' + (e.code || '') + ').'); }); return; }
      auth.signInWithPopup(p).catch(function (e) {
        var c = e && e.code || '';
        if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') return auth.signInWithRedirect(p);
        if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') { b.disabled = false; return; }
        showLogin(c === 'auth/unauthorized-domain' ? 'Tên miền này chưa được thêm vào Firebase (Authentication → Settings → Authorized domains).' : 'Không đăng nhập được (' + c + ').');
      });
    };
  }
  function showDenied(u) {
    gate('<h2 style="margin:0 0 6px;font-size:18px">Tài khoản chưa được cấp quyền</h2><p>Bạn đang đăng nhập bằng <b>' + esc(u.email || '') + '</b>.</p><p style="color:#616A70">Gửi địa chỉ email này cho quản trị để được thêm vào danh sách, rồi tải lại trang.</p><button type="button" style="' + BTN + '" onclick="location.reload()">Tải lại</button><button type="button" id="gvOut" style="' + BTN2 + '">Đăng nhập tài khoản khác</button>');
    document.getElementById('gvOut').onclick = function () { auth.signOut(); };
  }

  auth.getRedirectResult().catch(function (e) { if (e && e.code) showLogin('Không đăng nhập được (' + e.code + ').'); });
  whenBody(function () { if (!st.user && !st.started) showLogin(); });

  auth.onAuthStateChanged(function (u) {
    if (st.started) { if (!u || !st.user || u.uid !== st.user.uid) location.reload(); return; }
    st.user = u;
    if (!u) { whenBody(function () { showLogin(); }); return; }
    whenBody(function () { gate('<p style="margin:0;color:#616A70">Đang kiểm tra quyền…</p>'); });
    fs.doc(ROLES).get().then(function (s) {
      var r = s.exists ? s.data() : {}, em = (u.email || '').toLowerCase();
      /* chưa có danh sách mà đọc được tức là chủ sở hữu (theo quy tắc Firestore): cho làm quản trị để khởi tạo */
      st.admin = !s.exists || (r.owner || '').toLowerCase() === em || (r.admins || []).map(function (x) { return String(x).toLowerCase(); }).indexOf(em) >= 0;
      st.email = em;
      st.started = true;
      fs.doc('users/' + u.uid).set({ name: u.displayName || u.email || 'Nhân viên', email: em, at: new Date().toISOString() }, { merge: true }).catch(function () {});
      gateOff();
      resolveReady();
    }).catch(function (e) {
      if (e && e.code === 'permission-denied') { showDenied(u); return; }
      gate('<h2 style="margin:0 0 6px;font-size:18px">Lỗi kết nối</h2><p>Không kết nối được máy chủ' + (e && e.code ? ' (' + esc(e.code) + ')' : '') + '. Kiểm tra mạng rồi tải lại trang.</p><button type="button" style="' + BTN + '" onclick="location.reload()">Tải lại</button>');
    });
  });

  window.GV = { auth: auth, fs: fs, root: ROOT, roles: ROLES, enc: enc, dec: dec, ready: ready, isAdmin: function () { return st.admin; }, email: function () { return st.email || ''; }, signOut: function () { return auth.signOut(); } };
  window.claude = {
    use: function (name) {
      return ready.then(function () { return name === 'db' ? dbApi : name === 'user' ? userApi : name === 'downloads' ? downloads : null; });
    }
  };
})();
