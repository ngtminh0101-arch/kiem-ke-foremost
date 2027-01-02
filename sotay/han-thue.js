/*
 * Bộ việc thuế mẫu và cách tính hạn nộp.
 * Căn cứ đã đối chiếu ngày 02/01/2027:
 *  - Nghị định 252/2026/NĐ-CP: Điều 10 khoản 2 (tháng: ngày 20 tháng sau), khoản 3 (quý: ngày cuối tháng đầu quý sau), khoản 5a (quyết toán: ngày cuối tháng thứ 3);
 *    Điều 24 khoản 2 (tạm nộp TNDN quý: ngày cuối tháng đầu quý sau); Điều 3 khoản 7 (trùng ngày nghỉ thì tính ngày làm việc liền sau).
 *  - Luật Bảo hiểm xã hội 41/2024/QH15, Điều 34 khoản 4 (đóng hằng tháng: ngày cuối tháng sau).
 *  - Thông tư 133/2016/TT-BTC, Điều 80 (báo cáo tài chính năm: 90 ngày).
 *  - Nghị định 145/2020/NĐ-CP, Điều 4 khoản 2 và Nghị định 129/2025/NĐ-CP, Điều 71 (sử dụng lao động: trước 05/6 và trước 05/12).
 */
(function () {
  'use strict';
  function z(n) { return ('0' + n).slice(-2); }
  function iso(d) { return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function ng(s) { var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function cuoi(y, m) { return new Date(y, m, 0); } /* ngày cuối của tháng m (1 đến 12), tháng quá 12 tự sang năm */
  /* ngày lễ cố định, cộng lịch nghỉ năm 2027 đã công bố (Tết, Giỗ Tổ, nghỉ bù) */
  var LE = ['01-01', '04-30', '05-01', '07-27', '09-02', '11-24'];
  var LE_RIENG = { '2027': ['02-04', '02-05', '02-06', '02-07', '02-08', '02-09', '02-10', '04-16', '05-03', '09-03'] };
  function nghi(d) { var s = iso(d), t = d.getDay(); return t === 0 || t === 6 || LE.indexOf(s.slice(5)) >= 0 || (LE_RIENG[s.slice(0, 4)] || []).indexOf(s.slice(5)) >= 0; }
  function lamViec(d) { d = new Date(d); while (nghi(d)) d.setDate(d.getDate() + 1); return d; }
  var ND = 'Nghị định 252/2026';
  var BO = [
    { ma: 'gtgt', ten: 'Nộp tờ khai thuế GTGT', ky: 'mq', doi: 1, can: ND + ', Điều 10', tim: /gtgt|\bvat\b/ },
    { ma: 'tncn', ten: 'Nộp tờ khai thuế TNCN', ky: 'mq', doi: 1, can: ND + ', Điều 10', tim: /tncn/ },
    { ma: 'tndn', ten: 'Tạm nộp thuế TNDN', ky: 'q', doi: 1, can: ND + ', Điều 24', tim: /tam nop.*tndn|tndn.*tam nop|tam tinh.*tndn/ },
    { ma: 'bhxh', ten: 'Đóng BHXH', ky: 'm', han: function (y, n) { return cuoi(y, n + 1); }, can: 'Luật BHXH 41/2024, Điều 34', tim: /bhxh|bao hiem/ },
    { ma: 'qtndn', ten: 'Quyết toán thuế TNDN', ky: 'y', doi: 1, han: function (y) { return cuoi(y + 1, 3); }, can: ND + ', Điều 10', tim: /quyet toan.*tndn/ },
    { ma: 'qtncn', ten: 'Quyết toán thuế TNCN', ky: 'y', doi: 1, han: function (y) { return cuoi(y + 1, 3); }, can: ND + ', Điều 10', tim: /quyet toan.*tncn/ },
    { ma: 'bctc', ten: 'Nộp báo cáo tài chính', ky: 'y', han: function (y) { return new Date(y, 11, 31 + 90); }, can: 'Thông tư 133/2016, Điều 80', tim: /bctc|bao cao tai chinh/ },
    { ma: 'ld6', ten: 'Báo cáo sử dụng lao động 6 tháng đầu', ky: 'y', han: function (y) { return new Date(y, 5, 4); }, can: 'Nghị định 145/2020, Điều 4', tim: /su dung lao dong.*6 thang|6 thang.*su dung lao dong/ },
    { ma: 'ld12', ten: 'Báo cáo sử dụng lao động cả', ky: 'y', han: function (y) { return new Date(y, 11, 4); }, can: 'Nghị định 145/2020, Điều 4', tim: /su dung lao dong.*nam/ }
  ];
  function mon(ma) { return BO.filter(function (x) { return x.ma === ma; })[0]; }
  /* kỳ: {ma, ky:'m'|'q'|'y', y, n} */
  function han(t) {
    var b = mon(t.ma), d = b.han ? b.han(t.y, t.n) : t.ky === 'm' ? new Date(t.y, t.n, 20) : cuoi(t.y, t.n * 3 + 1);
    return iso(b.doi ? lamViec(d) : d);
  }
  function goc(t) { var b = mon(t.ma); return iso(b.han ? b.han(t.y, t.n) : t.ky === 'm' ? new Date(t.y, t.n, 20) : cuoi(t.y, t.n * 3 + 1)); }
  function ten(t) { return mon(t.ma).ten + (t.ky === 'm' ? ' tháng ' + t.n + '/' + t.y : t.ky === 'q' ? ' Quý ' + t.n + '/' + t.y : ' năm ' + t.y); }
  function sau(t) { var m = t.ky === 'm' ? 12 : t.ky === 'q' ? 4 : 1, n = t.n + 1, y = t.y; if (n > m) { n = 1; y++; } return { ma: t.ma, ky: t.ky, y: y, n: t.ky === 'y' ? 1 : n }; }
  /* kỳ gần nhất chưa quá hạn */
  function gan(ma, ky, nay) { var t = { ma: ma, ky: ky, y: +nay.slice(0, 4) - 2, n: 1 }, i = 0; while (han(t) < nay && i++ < 60) t = sau(t); return t; }
  function nhac(due, truoc, gio) { if (truoc == null || truoc < 0) return null; var d = ng(due); d.setDate(d.getDate() - truoc); return iso(d) + 'T' + (gio || '08:00'); }
  window.HT = { bo: BO, mon: mon, han: han, goc: goc, ten: ten, sau: sau, gan: gan, nhac: nhac, nghi: function (s) { return nghi(ng(s)); } };
})();
