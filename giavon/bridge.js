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
      fs.doc('gv_users/' + u.uid).set({ name: u.displayName || u.email || 'Nhân viên', email: em, at: new Date().toISOString() }, { merge: true }).catch(function () {});
      gateOff();
      resolveReady();
    }).catch(function (e) {
      if (e && e.code === 'permission-denied') { showDenied(u); return; }
      gate('<h2 style="margin:0 0 6px;font-size:18px">Lỗi kết nối</h2><p>Không kết nối được máy chủ' + (e && e.code ? ' (' + esc(e.code) + ')' : '') + '. Kiểm tra mạng rồi tải lại trang.</p><button type="button" style="' + BTN + '" onclick="location.reload()">Tải lại</button>');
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
