/*
 * Cầu nối Firebase cho app Giá vốn bánh (chuyển từ artifact Claude lên web).
 * - Đăng nhập Google, chỉ tài khoản trong danh sách gv_roles/main mới vào được.
 * - Dữ liệu nằm trong Cloud Firestore dưới gv_root/main/<đường dẫn cũ>, tách hẳn khỏi app kiểm kê.
 * - Cung cấp window.claude.use('db' | 'user' | 'downloads') giống môi trường artifact cũ,
 *   nên phần còn lại của app không phải sửa.
 * - update() ghi gộp sâu (set merge) như artifact: Firestore update() thay cả bản đồ con nên từng làm mất số liệu cùng ngày.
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
  var IN_APP = /Zalo|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|TikTok|; wv\)/i.test(UA) || (IOS && !/Safari\//.test(UA));

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- màn hình đăng nhập (phủ lên trên màn hình mở app) ----------
     23/12/2026: theo giao diện kiểu D (nền xám nhạt, thẻ nổi, nút chính xanh đen), sáng/tối theo lựa chọn đã lưu của app. */
  var GCSS = '#gv-gate{--g-bg:#ECEDEA;--g-card:#F4F5F2;--g-sunk:#EDEEEA;--g-tx:#1D2125;--g-mu:#6A7079;--g-ac:#2D3A4B;--g-ink:#fff;--g-red:#B3362B;--g-line:rgba(30,35,40,.08);'
    + '--g-sh:rgba(160,164,155,.36);--g-hi:rgba(255,255,255,.92);--g-pri:0 6px 14px rgba(45,58,75,.28),inset 0 1px 0 rgba(255,255,255,.14);'
    + 'position:fixed;inset:0;z-index:2147483000;background:var(--g-bg);color:var(--g-tx);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px 16px;box-sizing:border-box;overflow:auto;'
    + 'font:14px/1.5 "Lexend",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;color-scheme:light}'
    + '#gv-gate[data-pd=dark]{--g-bg:#141618;--g-card:#1B1D20;--g-sunk:#17191B;--g-tx:#E7E9EB;--g-mu:#9AA1A9;--g-ac:#B9C7D8;--g-ink:#11161C;--g-red:#FF9F94;--g-line:rgba(255,255,255,.07);'
    + '--g-sh:rgba(0,0,0,.55);--g-hi:rgba(255,255,255,.035);--g-pri:0 6px 16px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.25);color-scheme:dark}'
    + '#gv-gate *{box-sizing:border-box}'
    + '#gv-gate .gg-card{width:100%;max-width:400px;background:var(--g-card);border-radius:24px;padding:28px 28px 24px;box-shadow:10px 10px 26px var(--g-sh),-8px -8px 22px var(--g-hi)}'
    + '#gv-gate .gg-brand{display:flex;align-items:center;gap:12px;margin:0 0 26px}'
    + '#gv-gate .gg-mark{width:44px;height:44px;border-radius:14px;background:var(--g-card);display:grid;place-items:center;flex:none;box-shadow:3px 3px 8px var(--g-sh),-3px -3px 8px var(--g-hi)}'
    + '#gv-gate .gg-mark img{width:26px;height:26px;border-radius:6px;display:block}'
    + '#gv-gate .gg-lg{display:block;width:30px;height:30px;background:var(--g-ac);-webkit-mask:var(--lg) center/contain no-repeat;mask:var(--lg) center/contain no-repeat}'
    + '#gv-gate[data-pd=dark] .gg-lg{background:var(--g-tx)}'
    + '#gv-gate .gg-co{font-weight:700;font-size:13px;letter-spacing:.06em}'
    + '#gv-gate .gg-app{color:var(--g-mu);font-size:12.5px}'
    + '#gv-gate h1{font-size:21px;line-height:1.25;font-weight:650;margin:0 0 6px;letter-spacing:-.01em}'
    + '#gv-gate p{margin:0 0 4px;color:var(--g-mu)}'
    + '#gv-gate p b{color:var(--g-tx);font-weight:600;word-break:break-all}'
    + '#gv-gate .gg-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:46px;margin:20px 0 0;border:0;border-radius:14px;padding:11px 16px;font-family:inherit;font-size:14.5px;font-weight:600;line-height:1.2;text-decoration:none;cursor:pointer;background:var(--g-ac);color:var(--g-ink);box-shadow:var(--g-pri);transition:filter .12s}'
    + '#gv-gate .gg-btn:hover{filter:brightness(1.12)}#gv-gate .gg-btn:active{filter:brightness(.95)}'
    + '#gv-gate .gg-btn:disabled{opacity:.6;cursor:default;filter:none}'
    + '#gv-gate .gg-btn:focus-visible{outline:2px solid var(--g-ac);outline-offset:3px}'
    + '#gv-gate .gg-btn.sec{background:var(--g-card);color:var(--g-tx);box-shadow:3px 3px 8px var(--g-sh),-3px -3px 8px var(--g-hi);margin-top:12px}'
    + '#gv-gate .gg-g{width:22px;height:22px;border-radius:50%;background:#fff;display:grid;place-items:center;flex:none}'
    + '#gv-gate .gg-ico{width:52px;height:52px;border-radius:50%;background:var(--g-sunk);display:grid;place-items:center;margin:0 0 16px;color:var(--g-mu);box-shadow:inset 3px 3px 9px var(--g-sh),inset -3px -3px 9px var(--g-hi)}'
    + '#gv-gate .gg-ico.bad{color:var(--g-red)}'
    + '#gv-gate .gg-err{color:var(--g-red);margin:14px 0 0}'
    + '#gv-gate .gg-wait{display:flex;align-items:center;gap:12px;color:var(--g-mu)}'
    + '#gv-gate .gg-spin{width:18px;height:18px;border-radius:50%;border:2px solid var(--g-line);border-top-color:var(--g-ac);animation:ggspin .8s linear infinite;flex:none}'
    + '@keyframes ggspin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){#gv-gate .gg-spin{animation-duration:2.4s}}'
    + '#gv-gate .gg-foot{font-size:12px;color:var(--g-mu);text-align:center;max-width:400px;margin:0}'
    + '#gv-gate .gg-code{font-size:11.5px;margin:16px 0 0;opacity:.8}'
    + '@media (max-width:480px){#gv-gate{justify-content:flex-start;padding-top:12vh}#gv-gate .gg-card{padding:24px 20px 20px;border-radius:22px}}';
  var GLOGO = '<svg width="14" height="14" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';
  var ICO_LOCK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
  var ICO_WARN = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8.5v5"/><path d="M12 16.8v.2"/><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>';
  function gTheme() { try { return localStorage.getItem('giavonbanh:pdtheme') === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; } }
  /* logo: dùng cùng hình với màn chờ (apboot) nếu có, để màn đăng nhập và màn chờ cùng một nhận diện */
  var LOGO_URL = null;
  function gLogo() {
    if (LOGO_URL === null) { LOGO_URL = ''; try { var l = document.querySelector('#apboot .lg'); if (l) LOGO_URL = getComputedStyle(l).getPropertyValue('--lg').trim(); } catch (e) {} }
    return LOGO_URL ? '<i class="gg-lg" style="--lg:' + LOGO_URL.replace(/"/g, '&quot;') + '"></i>' : '<img src="favicon.png" alt="">';
  }
  function gate(html, foot) {
    if (!document.getElementById('gv-gate-css')) {
      var css = document.createElement('style'); css.id = 'gv-gate-css'; css.textContent = GCSS;
      (document.head || document.documentElement).appendChild(css);
    }
    var g = document.getElementById('gv-gate');
    if (!g) {
      g = document.createElement('div');
      g.id = 'gv-gate';
      g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-labelledby', 'gg-h');
      (document.body || document.documentElement).appendChild(g);
    }
    g.setAttribute('data-pd', gTheme());
    g.innerHTML = '<div class="gg-card"><div class="gg-brand"><span class="gg-mark">' + gLogo() + '</span><div><div class="gg-co">FOREMOST VN</div><div class="gg-app">Giá vốn và tồn kho</div></div></div>' + html + '</div>'
      + (foot === false ? '' : '<p class="gg-foot">' + (foot || 'Chỉ tài khoản có trong danh sách quản trị mới mở được ứng dụng.') + '</p>');
    return g;
  }
  function gateOff() { var g = document.getElementById('gv-gate'); if (g) g.remove(); }
  /* màn chờ: nếu trang có màn "Đang mở ứng dụng" (apboot) thì chỉ đổi dòng chữ trên đó, để chỉ có một màn chờ */
  function bootText(t) { var b = document.getElementById('apboot'), x = document.getElementById('apboot-t'); if (!b || !x || b.classList.contains('out')) return false; x.textContent = t; return true; }
  function gWait(t) { if (bootText(t)) { gateOff(); return; } gate('<div class="gg-wait" role="status"><span class="gg-spin"></span><span id="gg-h">' + esc(t) + '</span></div>', false); }

  function whenBody(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  if (!window.firebase || !firebase.initializeApp || !cfg || !window.GVHop) {
    window.claude = { use: function () { return pending; } };
    whenBody(function () { gate('<div class="gg-ico bad">' + ICO_WARN + '</div><h1 id="gg-h">Chưa tải được trang</h1><p>Kiểm tra kết nối mạng rồi tải lại trang.</p><button type="button" class="gg-btn" onclick="location.reload()">Tải lại</button>', false); });
    return;
  }

  var HOST = 'giavon-foremost.web.app';
  var HOME = 'https://' + HOST + '/';
  var ESCAPE = IOS ? 'x-safari-' + HOME
    : 'intent://' + HOST + '/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(HOME) + ';end';
  if (IN_APP) {
    try { if (!sessionStorage.getItem('gvEsc')) { sessionStorage.setItem('gvEsc', '1'); setTimeout(function () { location.href = ESCAPE; }, 150); } } catch (e) {}
  }
  /* Trang riêng nên khác tên miền đăng nhập (authDomain): điện thoại cũng dùng cửa sổ bật lên, không chuyển trang. */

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
  /* data() giải mã một lần cho mỗi bản chụp. Với bộ nghe cả nhóm tài liệu (onSnapshot của collection), tài liệu không đổi
     giữa hai lần báo được trả lại ĐÚNG đối tượng cũ như db artifact trước đây: app dựa vào điều này để bỏ qua phần không đổi
     (VD 8 phần định mức dm0..dm7 ~1 MB), không phải giải mã, gộp và vẽ lại cả kỳ sau mỗi lần lưu. */
  function wSnap(s, cache) {
    var memo, got = false;
    return {
      id: s.id, exists: s.exists, metadata: s.metadata, ref: s.ref ? wDoc(s.ref) : null,
      data: function () {
        if (got) return memo;
        got = true;
        if (!s.exists) return (memo = undefined);
        if (cache && cache.has(s.id)) return (memo = cache.get(s.id));
        memo = dec(s.data());
        if (cache) cache.set(s.id, memo);
        return memo;
      }
    };
  }
  function wQS(q, cache) {
    if (cache) q.docChanges().forEach(function (c) { cache.delete(c.doc.id); });
    var docs = q.docs.map(function (s) { return wSnap(s, cache); });
    return { docs: docs, size: q.size, empty: q.empty, metadata: q.metadata, forEach: function (f) { docs.forEach(f); }, docChanges: function () { return q.docChanges().map(function (c) { return { type: c.type, doc: wSnap(c.doc, cache) }; }); } };
  }
  function wDoc(r) {
    return {
      id: r.id, path: r.path,
      get: function () { return r.get().then(wSnap); },
      set: function (d, o) { return r.set(clean(d), o); },
      /* Ghi gộp sâu giống db artifact cũ: chỉ đổi đúng các ô gửi lên, giữ nguyên các ô khác trong cùng bản đồ (rows, items…). */
      update: function (d) { return r.set(clean(d), { merge: true }); },
      /* Thay hẳn từng trường cấp 1 được gửi lên (VD cả bản đồ items/rows), giữ nguyên các trường khác của tài liệu.
         Dùng khi khoá bị bỏ đi phải mất thật (gộp mã, đổi mã, hoàn tác gộp): update() gộp sâu không xoá được khoá cũ. */
      replace: function (d) { return r.update(clean(d)); },
      delete: function () { return r.delete(); },
      onSnapshot: function (ok, err) { return r.onSnapshot(function (s) { ok(wSnap(s)); }, err); },
      collection: function (p) { return wQuery(r.collection(p)); }
    };
  }
  function wQuery(q) {
    return {
      get: function () { return q.get().then(wQS); },
      onSnapshot: function (ok, err) { var cache = new Map(); return q.onSnapshot(function (s) { ok(wQS(s, cache)); }, err); },
      orderBy: function (f, d) { return wQuery(q.orderBy(f, d)); },
      limit: function (n) { return wQuery(q.limit(n)); },
      where: function (f, op, v) { return wQuery(q.where(f, op === '==' || op === 'eq' ? '==' : op === 'ne' ? '!=' : op, v)); },
      doc: function (id) { return wDoc(q.doc(id)); },
      add: function (d) { return q.add(clean(d)).then(wDoc); }
    };
  }
  /* 28/12/2026: giao dịch cho hộp gửi (hop-gui.js): đọc số đang có trên máy chủ rồi mới ghi; máy khác ghi chen giữa thì Firestore tự đọc lại */
  function giaoDich(p, xet) {
    var r = fs.doc(ROOT + p);
    return fs.runTransaction(function (tx) {
      return tx.get(r).then(function (s) {
        var x = xet(s.exists ? dec(s.data()) : undefined);
        if (!x) return null;
        if (x.xoa) tx.delete(r); else if (x.set) tx.set(r, clean(x.set)); else if (x.gop) tx.set(r, clean(x.gop), { merge: true });
        return x;
      });
    });
  }
  var dbApi = window.GVHop({
    doc: function (p) { return wDoc(fs.doc(ROOT + p)); },
    collection: function (p) { return wQuery(fs.collection(ROOT + p)); }
  }, giaoDich);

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
        return fs.doc('gv_users/' + id).get().then(function (s) { return [id, s.exists ? s.data() : null]; }, function () { return [id, null]; });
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

  /* ---------- 23/12/2026: chỉ tài khoản có trong danh sách quản trị (gv_roles/main) mới mở được app ----------
     - App tự so email đăng nhập với chủ sở hữu, quản trị, nhân viên (trước đây chỉ dựa vào quy tắc Firestore).
     - Chỉ nhận tài khoản Google có email đã xác minh.
     - Nhớ đăng nhập như cũ trên mỗi máy (người dùng chọn 23/12/2026), nên máy văn phòng lấy số iPOS không phải đăng nhập lại.
     - Quản trị gỡ một tài khoản khỏi danh sách thì máy đang mở của tài khoản đó tự khoá lại. */
  function lower(a) { return (a || []).map(function (x) { return String(x).trim().toLowerCase(); }); }
  /* 'admin' | 'staff': vai trò trong danh sách; false: không có trong danh sách */
  function roleOf(snap, em) {
    if (!snap.exists) return 'admin'; /* chưa có danh sách mà đọc được tức là chủ sở hữu (theo quy tắc Firestore): cho làm quản trị để khởi tạo */
    var r = snap.data() || {};
    if (String(r.owner || '').trim().toLowerCase() === em || lower(r.admins).indexOf(em) >= 0) return 'admin';
    if (lower(r.staff).indexOf(em) >= 0) return 'staff';
    return false;
  }
  function googleOk(u) {
    return !!(u && u.email && u.emailVerified && (u.providerData || []).some(function (p) { return p && p.providerId === 'google.com'; }));
  }

  function showLogin(err) {
    var h = '<h1 id="gg-h">Đăng nhập</h1>';
    if (IN_APP) {
      h += '<p>Google không cho đăng nhập ngay trong Zalo, Messenger, Facebook. Mở trang này bằng ' + (IOS ? 'Safari' : 'Chrome') + ' để đăng nhập.</p><a class="gg-btn" href="' + esc(ESCAPE) + '">Mở bằng ' + (IOS ? 'Safari' : 'Chrome') + '</a>';
    } else {
      h += '<p>Dùng tài khoản Google đã được quản trị thêm vào danh sách.</p>'
        + '<button id="gvLogin" type="button" class="gg-btn"><span class="gg-g">' + GLOGO + '</span>Đăng nhập bằng Google</button>';
    }
    if (err) h += '<p class="gg-err" role="alert">' + esc(err) + '</p>';
    gate(h);
    var b = document.getElementById('gvLogin');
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
  /* by: 'app' = app chặn vì email không có trong danh sách; 'server' = máy chủ Firestore chặn; 'google' = không phải tài khoản Google đã xác minh */
  function showDenied(u, by) {
    var em = (u && u.email) || '';
    gate('<div class="gg-ico bad">' + ICO_LOCK + '</div><h1 id="gg-h">Tài khoản chưa được cấp quyền</h1>'
      + (em ? '<p>Bạn đang đăng nhập bằng <b>' + esc(em) + '</b>.</p>' : '')
      + '<p>' + (by === 'google' ? 'Ứng dụng chỉ nhận tài khoản Google. Đăng nhập lại bằng tài khoản Google đã được thêm vào danh sách.' : 'Gửi email này cho quản trị để được thêm vào danh sách, rồi tải lại trang.') + '</p>'
      + '<button type="button" id="gvOut" class="gg-btn">Đăng nhập tài khoản khác</button>'
      + '<button type="button" class="gg-btn sec" onclick="location.reload()">Tải lại</button>'
      + '<p class="gg-code">Mã: ' + (by === 'server' ? 'MC' : by === 'google' ? 'GG' : 'UD') + '</p>');
    document.getElementById('gvOut').onclick = function () { auth.signOut(); };
  }
  function showErr(e) {
    gate('<div class="gg-ico bad">' + ICO_WARN + '</div><h1 id="gg-h">Lỗi kết nối</h1><p>Không kết nối được máy chủ' + (e && e.code ? ' (' + esc(e.code) + ')' : '') + '. Kiểm tra mạng rồi tải lại trang.</p><button type="button" class="gg-btn" onclick="location.reload()">Tải lại</button>', false);
  }

  auth.getRedirectResult().catch(function (e) { if (e && e.code) showLogin('Không đăng nhập được (' + e.code + ').'); });
  whenBody(function () { if (!st.user && !st.started) gWait('Đang mở…'); });

  /* sau khi đã vào app: nghe danh sách tài khoản, bị gỡ thì tải lại trang (sẽ hiện màn chưa được cấp quyền) */
  function watchRoles(em) {
    try {
      fs.doc(ROLES).onSnapshot(function (s) {
        if (s.metadata && s.metadata.fromCache) return; /* bỏ qua bản lưu trên máy, chỉ tin số từ máy chủ */
        if (roleOf(s, em) === false && !window.__iposBusy) location.reload();
      }, function (e) { if (e && e.code === 'permission-denied' && !window.__iposBusy) location.reload(); });
    } catch (e) {}
  }

  auth.onAuthStateChanged(function (u) {
    if (st.started) { if (!u || !st.user || u.uid !== st.user.uid) location.reload(); return; }
    st.user = u;
    if (!u) { whenBody(function () { showLogin(); }); return; }
    if (!googleOk(u)) { whenBody(function () { showDenied(u, 'google'); }); return; }
    whenBody(function () { gWait('Đang kiểm tra quyền…'); });
    var em = (u.email || '').toLowerCase();
    fs.doc(ROLES).get().then(function (s) {
      var role = roleOf(s, em);
      if (role === false) { whenBody(function () { showDenied(u, 'app'); }); return; }
      st.admin = role === 'admin';
      st.email = em;
      st.started = true;
      fs.doc('gv_users/' + u.uid).set({ name: u.displayName || u.email || 'Nhân viên', email: em, at: new Date().toISOString() }, { merge: true }).catch(function () {});
      whenBody(function () { gateOff(); bootText('Đang tải số liệu…'); });
      watchRoles(em);
      resolveReady();
      dbApi.start();
    }).catch(function (e) {
      if (e && e.code === 'permission-denied') { whenBody(function () { showDenied(u, 'server'); }); return; }
      whenBody(function () { showErr(e); });
    });
  });

  /* ---------- Google Sheets: thay cho kết nối Google Drive/Sheets của claude.ai ----------
     App gọi mcp.callTool('Google Sheets'|'Google Drive', tool, input); ở đây gọi thẳng Sheets API
     bằng quyền Google của người đang đăng nhập (xin thêm quyền "spreadsheets" qua cửa sổ Google, nhớ 55 phút). */
  var GS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets', GTK = 'gv_gtok', gtok = null;
  try { var gc = JSON.parse(sessionStorage.getItem(GTK) || 'null'); if (gc && gc.u && gc.exp > Date.now() + 60000) gtok = gc; } catch (e) {}
  function gErr(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  function gToken() {
    var u = auth.currentUser;
    if (!u) return Promise.reject(gErr('auth_required', 'Chưa đăng nhập.'));
    if (gtok && gtok.u === u.uid && gtok.exp > Date.now() + 60000) return Promise.resolve(gtok.t);
    var p = new firebase.auth.GoogleAuthProvider();
    p.addScope(GS_SCOPE);
    p.setCustomParameters({ login_hint: u.email || '' });
    return u.reauthenticateWithPopup(p).then(function (r) {
      var t = r && r.credential && r.credential.accessToken;
      if (!t) throw gErr('not_granted', 'Google không trả quyền Sheets.');
      gtok = { t: t, u: u.uid, exp: Date.now() + 55 * 60000 };
      try { sessionStorage.setItem(GTK, JSON.stringify(gtok)); } catch (e) {}
      return t;
    }, function (e) {
      var c = e && e.code || '';
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') throw gErr('consent_declined', 'Đã đóng cửa sổ cấp quyền Google.');
      if (c === 'auth/popup-blocked') throw gErr('not_granted', 'Trình duyệt chặn cửa sổ cấp quyền Google. Bấm lại nút cập nhật.');
      if (c === 'auth/user-mismatch') throw gErr('not_granted', 'Hãy chọn đúng tài khoản Google đang đăng nhập app.');
      throw gErr(c || 'not_granted', e && e.message);
    });
  }
  function gFetch(url, opt) {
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
        run = gFetch(SH + '/' + encodeURIComponent(inp.spreadsheetId) + (f ? '?fields=' + encodeURIComponent(f) : ''));
      } else if (tool === 'get_values') {
        /* đọc số của một vùng (dùng cho cột Tồn theo link báo cáo); số trả về dạng số, không định dạng */
        run = gFetch(SH + '/' + encodeURIComponent(inp.spreadsheetId) + '/values/' + encodeURIComponent(inp.range || '') + '?valueRenderOption=' + (inp.valueRenderOption || 'UNFORMATTED_VALUE') + '&majorDimension=ROWS');
      } else if (tool === 'update_spreadsheet') {
        run = gFetch(SH + '/' + encodeURIComponent(inp.spreadsheetId) + ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: inp.requests || [] }) });
      } else if (tool === 'create_file' && /spreadsheet/.test(inp.contentMimeType || '')) {
        run = gFetch(SH, { method: 'POST', body: JSON.stringify({ properties: { title: inp.title || 'Báo cáo' } }) }).then(function (j) { return { id: j.spreadsheetId, url: j.spreadsheetUrl }; });
      } else {
        run = Promise.reject(gErr('upstream_error', 'Bản web chưa hỗ trợ ' + srv + ' / ' + tool + '.'));
      }
      return run.then(function (j) { return { payload: j }; });
    }
  };

  window.GV = { auth: auth, fs: fs, root: ROOT, roles: ROLES, enc: enc, dec: dec, ready: ready, isAdmin: function () { return st.admin; }, email: function () { return st.email || ''; }, signOut: function () { return auth.signOut(); } };
  window.claude = {
    use: function (name) {
      if (name === 'mcp') {
        /* xin quyền Google ngay trong lúc còn thao tác bấm nút (để cửa sổ Google không bị chặn); lỗi sẽ báo lại ở lần gọi */
        return ready.then(function () { return gToken().then(function () { return mcpApi; }, function () { return mcpApi; }); });
      }
      return ready.then(function () { return name === 'db' ? dbApi : name === 'user' ? userApi : name === 'downloads' ? downloads : null; });
    }
  };
})();
