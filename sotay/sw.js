/*
 * Notebook TM: mở app khi mất mạng và hiện thông báo.
 * - Trang và mã app: hỏi mạng trước, mạng chậm quá 3,5 giây hoặc mất thì dùng bản đã lưu trên máy.
 * - Chỉ lưu vỏ app (trang, mã, phông, biểu tượng). Dữ liệu do Firestore tự giữ và bridge.js kiểm quyền trước khi mở.
 * - Không đụng tới trang quản trị nhap.html, đường đăng nhập /__/ và các lời gọi Google API.
 */
'use strict';
var KHO = 'ntm-vo-8', GOC = new URL('./', self.location).href;
function luu(req, res) { if (!res || !res.ok) return res; var ban = res.clone(); return caches.open(KHO).then(function (c) { return c.put(req, ban); }).then(function () { return res; }, function () { return res; }); }
function lay(u) { return fetch(new Request(u, { mode: new URL(u).origin === self.location.origin ? 'same-origin' : 'cors', credentials: 'same-origin', cache: 'no-cache' })).then(function (r) { if (!r.ok) throw r.status; return r; }); }
function napDau() {
  return caches.open(KHO).then(function (c) {
    return lay(GOC).then(function (r) {
      return r.clone().text().then(function (t) {
        var ds = {}, m, re = /(?:src|href)="([^"#]+)"|url\(([\w.-]+\.(?:webp|png))\)/g;
        while ((m = re.exec(t))) { var s = (m[1] || m[2]).replace(/&amp;/g, '&'); if (/nhap\.html|^https:\/\/fonts\.gstatic\.com\/?$/.test(s) || !/\.(js|png|webp|webmanifest)(\?|$)|fonts\.googleapis\.com\/css/.test(s)) continue; ds[new URL(s, GOC).href] = 1; }
        ['icon-192.png', 'logo-tm-xanh-sang-lon.webp', 'logo-tm-xanh-toi-lon.webp'].forEach(function (f) { ds[new URL(f, GOC).href] = 1; });
        return Promise.all(Object.keys(ds).map(function (u) {
          return lay(u).then(function (x) {
            if (u.indexOf('fonts.googleapis.com') < 0) return c.put(u, x);
            return x.clone().text().then(function (css) { var f = {}, n, r2 = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g; while ((n = r2.exec(css))) f[n[1]] = 1; return Promise.all(Object.keys(f).map(function (q) { return lay(q).then(function (y) { return c.put(q, y); }).catch(function () {}); })); }).then(function () { return c.put(u, x); });
          }).catch(function (e) { if (new URL(u).origin === self.location.origin && /\.js/.test(u)) throw e; });
        })).then(function () { return c.put(GOC, r); });
      });
    });
  });
}
self.addEventListener('install', function (e) { e.waitUntil(napDau().then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x.indexOf('ntm-vo-') === 0 && x !== KHO; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); })); });

function mangTruoc(req, khoa) {
  return new Promise(function (ok, no) {
    var xong = false, cu = caches.match(khoa);
    function dung(r) { if (!xong && r) { xong = true; ok(r); } }
    var t = setTimeout(function () { cu.then(dung); }, 3500);
    fetch(req).then(function (r) { clearTimeout(t); if (r.ok) luu(khoa, r.clone()); if (!r.ok && r.status >= 500) return cu.then(function (c) { dung(c || r); }); dung(r); },
      function (e) { clearTimeout(t); cu.then(function (c) { if (c) dung(c); else if (!xong) { xong = true; no(e); } }); });
  });
}
function luuTruoc(req) { return caches.match(req.url).then(function (c) { return c || lay(req.url).then(function (r) { return luu(req.url, r); }, function () { return fetch(req); }); }); }
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET') return;
  var u = new URL(r.url), nha = u.origin === self.location.origin;
  if (nha) {
    if (u.pathname.indexOf('/__/') === 0 || /\/nhap(\.html)?$/.test(u.pathname)) return;
    if (r.mode === 'navigate') { if (u.pathname === new URL(GOC).pathname || /\/index\.html$/.test(u.pathname)) e.respondWith(mangTruoc(r, GOC)); return; }
    if (/\.js$/.test(u.pathname)) { e.respondWith(mangTruoc(r, r.url)); return; }
    if (/\.(png|webp|webmanifest)$/.test(u.pathname)) e.respondWith(luuTruoc(r));
    return;
  }
  if (u.hostname === 'www.gstatic.com' && u.pathname.indexOf('/firebasejs/') === 0) e.respondWith(luuTruoc(r));
  else if (u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com') e.respondWith(luuTruoc(r));
});

/* ---------- thông báo: nội dung do bộ gửi mã hoá, chỉ máy này giải được ---------- */
self.addEventListener('push', function (e) {
  var x = {}; try { x = e.data ? e.data.json() : {}; } catch (z) {}
  var viec = [self.registration.showNotification(x.t || 'Notebook TM', { body: x.b || 'Có việc đến giờ nhắc.', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'vi', tag: x.id ? 'viec-' + x.id : 'ntm', data: { id: x.id || '' } })];
  if (typeof x.n === 'number' && self.navigator && navigator.setAppBadge) viec.push((x.n ? navigator.setAppBadge(x.n) : navigator.clearAppBadge()).catch(function () {}));
  e.waitUntil(Promise.all(viec));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close(); var id = e.notification.data && e.notification.data.id || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (a) {
    var c = a.filter(function (x) { return x.url.indexOf(GOC) === 0 && !/nhap\.html/.test(x.url); })[0];
    if (c) { c.postMessage({ viec: id }); return c.focus(); }
    return self.clients.openWindow(GOC + (id ? '?viec=' + encodeURIComponent(id) : ''));
  }));
});
