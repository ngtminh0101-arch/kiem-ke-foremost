/* Dữ liệu mẫu và hàm dùng chung. Không có dữ liệu thật. Ngày trong mẫu: thứ Bảy 02/01/2027 */
var H=[],I={};
I.day='M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4';
I.star='m12 4 2.4 5.1 5.6.7-4.1 3.9 1.05 5.5L12 16.500l-4.95 2.7 1.05-5.5L4 9.8l5.6-.7z';
I.plan='M6.5 5.5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2zM4.5 10h15M8.5 3.5v4M15.5 3.5v4M9.2 14.5l2 2 3.6-3.6';
I.ask='M6 4.5h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-5.5L8 20v-3.5H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM10 8.8a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.300M12 13.9v.1';
I.all='M4 13.5 6.5 5.5h11L20 13.5v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 13.5h4.500l1.2 2.5h4.6l1.2-2.5H20';
I.gen='M4 7.5a2 2 0 0 1 2-2h3.800l2 2.3H18a2 2 0 0 1 2 2v7.7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 11.5h16';
I.me='M12 4.5a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4zM4.8 19.8c.8-3.6 3.700-5.600 7.2-5.600s6.4 2 7.2 5.600z';
I.plus='M12 5v14M5 12h14';I.x='m6 6 12 12M18 6 6 18';I.tick='m6 12.5 4 4L18 8';I.down='m7 9.500 5 5 5-5';I.back='m14.500 5-7 7 7 7';I.next='m9.500 5 7 7-7 7';
I.find='M11 4.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM16 16l4.500 4.500';I.dots='M6 12v.01M12 12v.01M18 12v.01';
I.pen='M15.500 5 19 8.500 8.500 19H5v-3.500z';I.bell='M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4';
I.rep='M5 11V9.500a3 3 0 0 1 3-3h10M15.500 4 18 6.500 15.500 9M19 13v1.500a3 3 0 0 1-3 3H6M8.500 20 6 17.500 8.500 15';
I.due='M4.500 6.500h15v13h-15zM4.500 10.500h15M8.500 4v4M15.500 4v4';I.tag='M4.500 5h7l8 8-6.500 6.500-8.500-8zM8.500 9v.1';
I.key='M8.500 10.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11.400 11.600 19 4M16 7l2.500 2.500M13.600 9.400l1.900 1.900';
I.co='M4 19.5V7l7-3v15.5M11 9.5l9 2.5v7.5M2.5 19.5h19M7 9.5v.1M7 13v.1M7 16.3v.1M15.5 14v.1M15.5 16.8v.1';
I.up='M12 15.500V5M8 9l4-4 4 4M5 15v4h14v-4';I.sun=I.day;
function ic(k,c){return '<svg class="i'+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+I[k]+'"/></svg>'}
var WD=['CN','T2','T3','T4','T5','T6','T7'];
function ng(s){var p=s.split('/');return new Date(+p[2],p[1]-1,+p[0])}
var NAY=ng('02/01/2027');
function cn(s){return Math.round((ng(s)-NAY)/864e5)}
function T(o){if(o.h){o.c=cn(o.h);o.w=WD[ng(o.h).getDay()];o.g=+o.h.slice(3,5)===1||o.c<0?o.h.slice(0,5):o.h.slice(0,5);o.t=o.c<0?'Quá hạn '+-o.c+' ngày':o.c===0?'Hôm nay':'còn '+o.c+' ngày'}else{o.t='';o.g='';o.w=''}o.q=o.c<0;return o}
var V=[
 {n:'Đối chiếu số dư ngân hàng tháng 12',h:'31/12/2026'},
 {n:'Đối chiếu hoá đơn đầu vào tháng 12',h:'02/01/2027',s:1,b:[1,2]},
 {n:'Nộp tờ khai thuế GTGT tháng 12/2026',h:'20/01/2027',s:1,r:'Hằng tháng',k:'08:00 CN 17/01'},
 {n:'Nộp tờ khai thuế TNCN tháng 12/2026',h:'20/01/2027',r:'Hằng tháng'},
 {n:'Nộp thuế TNDN tạm tính quý 4/2026',h:'30/01/2027',r:'Hằng quý'},
 {n:'Đóng BHXH tháng 12/2026',h:'31/01/2027',r:'Hằng tháng'},
 {n:'Lập báo cáo tài chính năm 2026 và thuyết minh gửi kiểm toán độc lập cùng ban giám đốc',h:'18/03/2027',b:[1,5],k:'08:00 T2 15/03',sel:1},
 {n:'Xin bản scan đăng ký kinh doanh mới'}].map(T);
var NH=[['Quá hạn',[V[0]],'qh'],['Hôm nay',[V[1]],'hn'],['Tháng 1',V.slice(2,6)],['Tháng 3',[V[6]]],['Chưa đặt hạn',[V[7]]]];
var BUOC=[['Khoá sổ tháng 12',1],['Đối chiếu công nợ 131, 331'],['Kiểm kê tài sản cố định'],['Lập thuyết minh'],['Gửi kiểm toán và ban giám đốc']];
var GHI='Kiểm toán cần sổ chi tiết công nợ trước khi làm thuyết minh.';
var C=[{k:'A',n:'An Phát',o:8,m:'#2F7168',d:'1 quá hạn, 1 hôm nay',q:1,hn:1,st:6,g:'31/12',on:1},
 {k:'B',n:'Bình Minh',o:3,m:'#96502B',d:'Gần nhất: thứ Ba, 05/01',q:0,hn:0,st:3,g:'05/01'},
 {k:'S',n:'Sao Mai',o:0,m:'#3F5A94',d:'Không còn việc nào',q:0,hn:0,st:0,g:''},
 {k:'N',n:'Nông sản xuất khẩu Tây Nguyên Hùng Vương',o:1,m:'#7A4A74',d:'1 quá hạn',q:1,hn:0,st:0,g:'03/11'}];
var S=[['day','Ngày của tôi',3],['star','Quan trọng',2],['plan','Đã đặt hạn',11],['ask','Chờ Sếp quyết',4],['all','Tất cả việc',13]];
var S2=[['gen','Việc chung',1],['me','Cá nhân',0]];
var FULL='CÔNG TY TNHH THƯƠNG MẠI AN PHÁT',MST='0100000001';
var D=[
 {i:'1',n:'Đối chiếu công nợ nhà cung cấp',s:'Đang làm',h:'07/01/2027',a:'Lập biên bản với từng bên',c2:2},
 {i:'1.1',p:1,n:'Nhà cung cấp A lệch số dư',s:'Chờ phản hồi',h:'05/01/2027',m:'15.000.000',a:'Chọn cách xử lý khoản lệch'},
 {i:'1.2',p:1,n:'Nhà cung cấp B chưa gửi biên bản',s:'Chờ tài liệu',h:'31/12/2026',a:'Gọi kế toán bên bán'},
 {i:'2',n:'Bổ sung hợp đồng thuê kho',s:'Chưa làm'},
 {i:'3',n:'Hoá đơn đầu vào thiếu mã số thuế người mua',s:'Chờ phản hồi',h:'12/01/2027',m:'8.640.000',a:'Duyệt xin điều chỉnh hay thay thế'},
 {i:'4',n:'Thu hồi công nợ khách hàng quá hạn trên 180 ngày của các hợp đồng phân phối khu vực miền Trung',s:'Đang làm',h:'01/02/2027',m:'128.456.789.000',a:'Lập danh sách theo từng hợp đồng',c2:2},
 {i:'4.1',p:4,n:'Khách hàng chưa xác nhận số dư cuối năm dù đã gửi công văn ba lần',s:'Chờ phản hồi',h:'21/12/2026',m:'98.456.789.000',a:'Quyết định có chuyển luật sư hay không'},
 {i:'4.2',p:4,n:'Khách hàng Hải Vân xin trả chậm làm ba đợt',s:'Chờ phản hồi',h:'15/01/2027',m:'30.000.000.000',a:'Duyệt lịch trả'},
 {i:'5',n:'Chênh lệch kiểm kê kho tháng 12',s:'Chờ tài liệu',h:'09/01/2027',m:'2.350.000',a:'Bổ sung biên bản kiểm kê'}].map(T);
D.forEach(function(x){x.z={'Đang làm':'lam','Chờ phản hồi':'sep','Chờ tài liệu':'tl','Chưa làm':'cl'}[x.s]});
var LOC=[['Đang mở',9],['Chờ phản hồi',4],['Chờ tài liệu',2],['Đang làm',2],['Chưa làm',1],['Đã xong',3]];
function cha(x){return x.p?D.filter(function(y){return y.i===String(x.p)})[0]:null}
function ck(x){return '<button type="button" class="ck'+(x.q?' q':'')+(x.z?' '+x.z:'')+'" aria-pressed="false" aria-label="Đánh dấu xong: '+x.n+'"><i>'+ic('tick')+'</i></button>'}
function st(x){return '<button type="button" class="st'+(x.s?' on':'')+'" aria-pressed="'+!!x.s+'" aria-label="Đánh dấu quan trọng">'+ic('star')+'</button>'}
function nut(k,l,c){return '<button type="button" class="nut'+(c?' '+c:'')+'" aria-label="'+l+'">'+ic(k)+'</button>'}
function hanF(x){return x.h?x.w+', '+(x.c>360?x.h:x.g):''}
function mp(a,f){return a.map(f).join('')}
function tien(x){return x.m?x.m+' đ':''}
