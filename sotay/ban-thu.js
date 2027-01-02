/*
 * Chỉ chạy ở địa chỉ bản thử (tên miền có "--"), app thật không nạp file này.
 * - Dữ liệu nằm riêng ở st_root/thu/, không đụng tới st_root/main/ của app thật.
 * - Có chế độ dữ liệu mẫu: không cần đăng nhập, mọi thứ chỉ nằm trên máy này, công ty và việc đều bịa.
 */
(function () {
  'use strict';
  if (/[?&]ios=1/.test(location.search)) { Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' }); navigator.standalone = true; } /* TAM */
  var MAU = false; try { MAU = localStorage.getItem('ntm_mau') === '1'; } catch (e) {}
  var head = document.head, mf = head.querySelector('link[rel=manifest]'), at = head.querySelector('link[rel=apple-touch-icon]'), tn = head.querySelector('meta[name=apple-mobile-web-app-title]');
  if (mf) mf.href = 'ban-thu.webmanifest'; if (at) at.href = 'icon-thu-180.png'; if (tn) tn.content = 'TM thử'; document.title = 'Notebook TM (bản thử)';
  var css = document.createElement('style'); css.textContent = 'a[href="nhap.html"]{display:none!important}'; head.appendChild(css);
  function vao(v) { try { if (v) localStorage.setItem('ntm_mau', '1'); else localStorage.removeItem('ntm_mau'); } catch (e) {} location.reload(); }

  var COT = ['companies', 'links', 'todos'];
  /* Chép từ app thật sang bản thử: chỉ đọc app thật. Bỏ mã lịch, email nhắc; không chép tài khoản và mật khẩu. Mục đã có ở bản thử thì giữ nguyên. */
  function chep() {
    var fs = ST.fs, R = ST.root, ghi = [];
    return Promise.all(COT.map(function (c) {
      return Promise.all([fs.collection('st_root/main/' + c).get({ source: 'server' }), fs.collection(R + c).get({ source: 'server' })]).then(function (a) {
        var co = {}; a[1].docs.forEach(function (x) { co[x.id] = 1; });
        a[0].docs.forEach(function (x) { if (co[x.id]) return; var o = Object.assign({}, x.data()); ['calEventId', 'calSig', 'lastError', 'emails', 'sentAt', 'pushFor'].forEach(function (k) { delete o[k]; }); ghi.push([R + c + '/' + x.id, o]); });
      });
    })).then(function () { return fs.doc('st_root/main/meta/groups').get(); }).then(function (g) {
      if (g.exists) ghi.push([R + 'meta/groups', g.data()]);
      var p = Promise.resolve();
      for (var i = 0; i < ghi.length; i += 200) (function (ds) { p = p.then(function () { var b = fs.batch(); ds.forEach(function (x) { b.set(fs.doc(x[0]), x[1]); }); return b.commit(); }); })(ghi.slice(i, i + 200));
      return p.then(function () { return ghi.filter(function (x) { return x[0].indexOf('meta/') < 0; }).length; });
    });
  }
  function xoaThu() {
    var fs = ST.fs, R = ST.root; if (R !== 'st_root/thu/') return Promise.reject(new Error('Sai chỗ dữ liệu'));
    return Promise.all(COT.concat(['accounts']).map(function (c) { return fs.collection(R + c).get({ source: 'server' }); })).then(function (a) {
      var r = []; a.forEach(function (q) { q.docs.forEach(function (x) { r.push(x.ref); }); });
      var p = Promise.resolve();
      for (var i = 0; i < r.length; i += 400) (function (ds) { p = p.then(function () { var b = fs.batch(); ds.forEach(function (x) { b.delete(x); }); return b.commit(); }); })(r.slice(i, i + 400));
      return p.then(function () { return r.length; });
    });
  }

  window.NTM_THU = {
    goc: 'st_root/thu/', vao: vao,
    /* màn đăng nhập */
    cong: function (B, mu) { return '<button type="button" style="' + B + '" onclick="NTM_THU.vao(true)">Xem với dữ liệu mẫu</button><p style="color:' + mu + ';margin:14px 0 0;font-size:13px">Đây là bản thử. Dữ liệu để riêng, app thật không đổi.</p>'; },
    /* dải nhắc trên đầu danh sách */
    the: function () { var off = !ST.net.on(); return '<div class="cdn"><span>' + (off ? (ST.net.gia() ? 'Đang giả lập mất mạng' : 'Đang mất mạng') : MAU ? 'Bản thử, dữ liệu mẫu' : 'Bản thử, dữ liệu để riêng') + '</span>' + (ST.net.gia() ? '<button type="button" class="pill on" data-thu="mang">Nối lại</button>' : '<button type="button" class="pill" data-thu="bang">Tuỳ chọn</button>') + '</div>'; },
    bam: function (k) { if (k === 'mang') { ST.net.gia(false); render(); } else this.bang(); },
    bang: function () {
      openSheet('<h3>Bản thử<button type="button" data-close>Xong</button></h3><p class="shsub">' + (MAU ? 'Dữ liệu mẫu chỉ nằm trên máy này.' : 'Dữ liệu để riêng với app thật, sửa xoá thoải mái.') + '</p><div class="fld"><label class="sw"><span>Giả lập mất mạng</span><input type="checkbox" id="ztM"' + (ST.net.gia() ? ' checked' : '') + '></label></div>' +
        (MAU ? '<button type="button" class="pill big" id="ztL">Tạo lại dữ liệu mẫu</button><button type="button" class="pill big" id="ztV">Đăng nhập để dùng dữ liệu riêng</button>'
          : '<button type="button" class="pill big" id="ztC">Chép công ty và việc từ app thật</button><button type="button" class="pill big" id="ztV">Xem với dữ liệu mẫu</button><button type="button" class="pill big bad" id="ztX">Xoá dữ liệu bản thử</button>') +
        '<div class="nt" id="ztS" role="status">' + (MAU ? '' : 'Khi chép, tài khoản và mật khẩu không được chép sang.') + '</div>', true);
      function g(i) { return document.getElementById(i); }
      function noi(t, x) { if (g('ztS')) { g('ztS').textContent = t; g('ztS').className = 'nt' + (x ? ' bad' : ''); } }
      g('ztM').onchange = function () { ST.net.gia(this.checked); };
      g('ztV').onclick = function () { vao(!MAU); };
      if (g('ztL')) g('ztL').onclick = function () { try { localStorage.removeItem('ntm_mau_db'); Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ntm_hop_') === 0) localStorage.removeItem(k); }); } catch (e) {} location.reload(); };
      if (g('ztC')) g('ztC').onclick = function () { var b = this; if (!ST.net.on()) { noi('Cần có mạng để chép.', 1); return; } b.disabled = true; noi('Đang chép…'); chep().then(function (n) { b.disabled = false; noi(n ? 'Đã chép ' + n + ' mục. App thật không đổi.' : 'Bản thử đã có đủ.'); }, function (e) { b.disabled = false; noi('Chưa chép được: ' + (e && (e.message || e.code) || 'lỗi kết nối'), 1); }); };
      if (g('ztX')) g('ztX').onclick = function () { var b = this; if (!b._c) { b._c = 1; b.textContent = 'Bấm lại để xoá dữ liệu bản thử'; return; } b.disabled = true; xoaThu().then(function (n) { noi('Đã xoá ' + n + ' mục của bản thử.'); b.disabled = false; b._c = 0; b.textContent = 'Xoá dữ liệu bản thử'; }, function (e) { b.disabled = false; noi('Chưa xoá được: ' + (e && (e.message || e.code) || 'lỗi kết nối'), 1); }); };
    }
  };
  if (!MAU) return;

  /* ======================= Dữ liệu mẫu ======================= */
  window.NTM_MAU = true;
  function D(n) { var x = new Date(); x.setDate(x.getDate() + n); return new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
  function N(n) { return new Date(Date.now() + n * 864e5).toISOString(); }
  function mau() {
    var k = 0, M = { type: 'monthly', interval: 1, daysOfWeek: [] };
    function T(co, title, due, o) { return Object.assign({ company: co, title: title, due: due == null ? '' : D(due), kind: due == null ? 'adhoc' : 'planned', important: false, repeat: { type: 'none', interval: 1, daysOfWeek: [] }, steps: [], note: '', done: false, createdAt: N(-20 + (k++) / 9), remindAt: null, emails: '' }, o); }
    function V(ord, tt, problem, status, o) { return Object.assign({ src: 'gs', gid: 1, tab: 'AN PHÁT', company: '0100000001', cty: 'co_a', tt: tt, ord: ord, duoi: status === 'Đã xong', problem: problem, cha: '', level: '', due: '', ask: '', amount: null, info: '', result: '', photo: '', updated: D(-1), gone: false, status: status, decision: '', base: { status: status, decision: (o && o.decision) || '' }, syncedAt: N(0) }, o); }
    return {
      'companies/co_a': { name: 'CÔNG TY TNHH THƯƠNG MẠI AN PHÁT', short: 'An Phát', mst: '0100000001', order: 1, freq: 'month' },
      'companies/co_b': { name: 'CÔNG TY TNHH BÌNH MINH', short: 'Bình Minh', mst: '0100000002', order: 2, freq: 'quarter' },
      'companies/co_c': { name: 'CÔNG TY CP SAO MAI', short: 'Sao Mai', order: 3, freq: 'quarter' },
      'todos/t1': T('co_a', 'Đối chiếu hoá đơn đầu vào tháng trước', 0, { important: true, steps: [{ id: 's1', title: 'Tải bảng kê', done: true }, { id: 's2', title: 'So với sổ 1331', done: false }] }),
      'todos/t2': T('co_b', 'Nộp BHXH tháng này', 3, { repeat: M, kind: 'recurring' }),
      'todos/t3': T('co_c', 'Kiểm kê kho', 12), 'todos/t4': T('', 'In sổ quỹ', null),
      'todos/t5': T('co_a', 'Gửi bảng lương cho giám đốc duyệt', 0, { done: true, doneAt: N(0) }),
      'todos/t6': T('co_a', 'Nộp tờ khai thuế GTGT tháng này', 18, { repeat: M, kind: 'recurring', important: true, remindAt: D(15) + 'T08:00' }),
      'todos/t7': T('co_a', 'Đối chiếu số dư ngân hàng', -2), 'todos/t8': T('co_a', 'Lập báo cáo tài chính năm và thuyết minh gửi kiểm toán độc lập cùng ban giám đốc', 75, { steps: [{ id: 's1', title: 'Khoá sổ', done: false }] }),
      'todos/t9': T('co_b', 'Kiểm tra hợp đồng thuê cửa hàng', 40), 'todos/t10': T('co_a', 'Gia hạn chữ ký số', 400),
      'issues/gs_1': V(1, '1', 'Đối chiếu công nợ nhà cung cấp', 'Đang làm', { level: 'Cao', due: D(5), ask: 'Lập biên bản với từng bên', parent: true }),
      'issues/gs_2': V(2, '1.1', 'Nhà cung cấp A lệch số dư', 'Chờ phản hồi', { cha: 'Đối chiếu công nợ nhà cung cấp', amount: 15000000, ask: 'Chọn cách xử lý khoản lệch', info: 'Bên bán ghi thiếu một phiếu trả hàng' }),
      'issues/gs_3': V(3, '1.2', 'Nhà cung cấp B chưa gửi biên bản', 'Chờ tài liệu', { cha: 'Đối chiếu công nợ nhà cung cấp', due: D(-2) }),
      'issues/gs_4': V(4, '2', 'Bổ sung hợp đồng thuê kho', 'Chưa làm', { level: 'Vừa' }),
      'issues/gs_6': V(5, '4', 'Thu hồi công nợ khách hàng quá hạn trên một trăm tám mươi ngày của các hợp đồng phân phối khu vực miền Trung', 'Đang làm', { due: D(30), amount: 128456789000, parent: true }),
      'issues/gs_7': V(6, '4.1', 'Khách hàng chưa xác nhận số dư cuối năm dù đã gửi công văn ba lần', 'Chờ phản hồi', { cha: 'Thu hồi công nợ khách hàng quá hạn trên một trăm tám mươi ngày của các hợp đồng phân phối khu vực miền Trung', amount: 98456789000, due: D(-12) }),
      'issues/gs_5': V(9, '3', 'Nộp lệ phí chữ ký số', 'Đã xong', { result: 'Đã nộp' }),
      'meta/sheet': { mau: true, at: N(0), ten: 'Bảng mẫu', tabs: [] }
    };
  }
  var db = null; try { db = JSON.parse(localStorage.getItem('ntm_mau_db') || 'null'); } catch (e) {} if (!db) db = mau();
  var L = [], on = navigator.onLine !== false, gia = false, nghe = [];
  function J(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function bao() { try { localStorage.setItem('ntm_mau_db', JSON.stringify(db)); } catch (e) {} setTimeout(function () { L.forEach(function (f) { f(); }); }, 0); }
  function gop(a, b) { Object.keys(b).forEach(function (k) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) gop(a[k], b[k]); else a[k] = b[k]; }); return a; }
  /* đóng vai bảng: sau vài giây coi như đã ghi vào ô */
  function bang(p) { if (p.indexOf('issues/gs_') !== 0) return; setTimeout(function () { var x = db[p]; if (!x) return; x.base = { status: x.status, decision: x.decision || '' }; x.syncedAt = N(0); db['meta/sheet'].at = N(0); bao(); }, 4000); }
  function snap(p) { return { exists: p in db, id: p.split('/')[1], data: function () { return J(db[p]); } }; }
  function mang(v) { return on ? Promise.resolve(v) : Promise.reject({ code: 'unavailable', message: 'mất mạng' }); }
  function doc(p) {
    return {
      get: function () { return Promise.resolve(snap(p)); },
      set: function (d) { return mang().then(function () { db[p] = J(d); bao(); bang(p); }); },
      update: function (d) { return mang().then(function () { db[p] = gop(db[p] || {}, J(d)); bao(); bang(p); }); },
      delete: function () { return mang().then(function () { delete db[p]; bao(); }); },
      onSnapshot: function (f) { function g() { f(snap(p)); } L.push(g); setTimeout(g, 20); },
      acquire: function () { return Promise.resolve({ acquired: false }); }, release: function () { return Promise.resolve(); }
    };
  }
  var DB = { doc: doc,
    collection: function (c) { return { onSnapshot: function (f) { function g() { f({ docs: Object.keys(db).filter(function (k) { return k.indexOf(c + '/') === 0; }).map(snap) }); } L.push(g); setTimeout(g, 20); } }; },
    change: function (p, fn) { return mang().then(function () { var o = fn(p in db ? J(db[p]) : null); if (!o) return; if (o.set) db[p] = J(o.set); else if (o.del) delete db[p]; else if (o.merge) db[p] = Object.assign({}, db[p], J(o.merge)); bao(); bang(p); }); } };
  function datMang() { var v = navigator.onLine !== false && !gia; if (v === on) return; on = v; nghe.forEach(function (f) { f(on); }); }
  addEventListener('online', datMang); addEventListener('offline', datMang);
  window.ST = { gExp: function () { return 0; }, gWas: function () { return false; }, isAdmin: function () { return false; }, uid: function () { return 'mau'; }, root: 'mau/', signOut: function () { vao(false); return Promise.resolve(); },
    net: { on: function () { return on; }, nghe: function (f) { nghe.push(f); }, gia: function (v) { if (v !== undefined) { gia = !!v; datMang(); } return gia; } } };
  window.claude = { use: function (n) { return Promise.resolve(n === 'db' ? DB : n === 'user' ? { name: function () { return Promise.resolve('Người dùng thử'); }, isOwner: function () { return Promise.resolve(false); } }
    : n === 'downloads' ? { save: function (o) { var b = o.data instanceof Blob ? o.data : new Blob([o.data]), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = o.filename || 'tai-ve'; a.click(); return Promise.resolve(); } }
    : n === 'permissions' ? { state: function () { return Promise.resolve('prompt'); }, request: function () { return Promise.resolve('prompt'); } } : { callTool: function () { return Promise.reject({ code: 'tool_error', message: 'Dữ liệu mẫu không gửi email, không ghi lịch.' }); } }); } };
})();
