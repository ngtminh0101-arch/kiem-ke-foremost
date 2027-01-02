/* ===== mảnh dùng chung ===== */
var TAB=[['viec','Việc','',''],['','Đăng nhập','',''],['vd','Vấn đề','4','']];
function tab(c){return '<div class="tab" role="tablist">'+mp(TAB,function(t){return '<button type="button" role="tab" aria-selected="'+(t[0]===c)+'"'+(t[0]?' data-go="'+t[0]+'"':'')+'>'+t[1]+(t[2]?'<em>'+t[2]+'</em>':'')+'</button>'})+'</div>'}
function dinh(c){return '<div class="nv"><button type="button" class="ve" data-go="ds">'+ic('back')+'Danh sách</button>'+nut('dots','Tuỳ chọn')+'</div><div class="td"><h1>An Phát</h1><p>'+FULL+', MST '+MST+'</p></div>'+tab(c)}
function them(t){return '<button type="button" class="them">'+ic('plus')+'<span>'+(t||'Thêm việc')+'</span></button>'}
function bdg(c){return '<span class="bdg" style="--m:'+c.m+'">'+c.k+'</span>'}
function ct(){return '<aside class="ct"><div class="ct0"><span>Chi tiết việc</span>'+nut('x','Đóng')+'</div><div class="kh ct1">'+ck(V[6])+'<h2>'+V[6].n+'</h2>'+st(V[6])+'</div>'+
 '<div class="kh ct2">'+mp(BUOC,function(b){return '<div class="bu'+(b[1]?' x':'')+'"><button type="button" class="ck n" aria-pressed="'+!!b[1]+'" aria-label="Xong bước: '+b[0]+'"><i>'+ic('tick')+'</i></button><span>'+b[0]+'</span></div>'})+'<div class="bu mo">'+ic('plus')+'<span>Thêm bước</span></div></div>'+
 '<div class="kh ct3">'+mp([['due','Hạn','T5, 18/03/2027'],['bell','Nhắc qua email','08:00 T2 15/03'],['rep','Lặp lại','Không lặp lại'],['gen','Danh sách','An Phát']],function(p){return '<div class="tt">'+ic(p[0])+'<span>'+p[1]+'</span><b>'+p[2]+'</b></div>'})+'</div>'+
 '<div class="kh ct4"><p>'+GHI+'</p></div><div class="ct5"><span>Tạo 14/12/2026</span><button type="button" class="xo">Xoá việc</button></div></aside>'}
function navr(k,t,n,on,c){return '<button type="button" class="na'+(on?' on':'')+(n?'':' kh0')+(c?' '+c:'')+'" '+(on?'aria-current="true"':'')+'>'+k+'<span>'+t+'</span>'+(n?'<em>'+n+'</em>':'')+'</button>'}
function smart(){return mp(S,function(s){return navr(ic(s[0]),s[1],s[2],0,'k-'+s[0])})}
function tim(){return '<div class="tim">'+ic('find')+'<span>Tìm việc, công ty, vấn đề</span></div>'}
function hieu(){return '<div class="hi"><span class="lg" role="img" aria-label="TM"></span><b>Notebook TM</b></div>'}
function ben(x){return '<nav class="ben">'+hieu()+(x||'')+tim()+'<div class="nh">'+smart()+'</div><div class="nh">'+mp(S2,function(s){return navr(ic(s[0]),s[1],s[2])})+mp(C,function(c){return navr(bdg(c),c.n,c.o,c.on,c.q?'co-q':'')})+'<button type="button" class="na tc">'+ic('plus')+'<span>Thêm công ty</span></button></div><div class="bf"><span class="db">Đã đồng bộ 20:41</span>'+nut('bell','Cài đặt nhắc việc')+nut('up','Sao lưu')+'</div></nav>'}
function dau(c){return '<header class="dau"><div class="td"><h1>An Phát</h1><p>'+FULL+', MST '+MST+'</p></div>'+tab(c)+'</header>'}
function locv(){return '<div class="loc"><button type="button" class="lo on">Tất cả<em>8</em></button><button type="button" class="lo">Quan trọng<em>2</em></button><button type="button" class="lo">Định kỳ<em>4</em></button><button type="button" class="lo">Lịch</button><button type="button" class="lo">Bộ việc thuế</button></div>'}
function locd(){return '<div class="loc">'+mp(LOC,function(l,i){return '<button type="button" class="lo'+(l===LOC[0]?' on':'')+'">'+l[0]+'<em>'+l[1]+'</em></button>'})+'<span class="sp"></span><span class="gs">Nối với Google Sheet, cập nhật 20:41</span></div>'}
/* dòng việc kiểu danh sách */
function mt(x){return [x.b?x.b[0]+'/'+x.b[1]+' bước':'',x.r||'',x.k?'nhắc '+x.k:''].filter(Boolean)}
function rw(x,pc){var m=[];if(x.h)m.push(x.q||x.c===0?'':hanF(x));m=m.concat(pc?mt(x):mt(x).slice(0,1)).filter(Boolean);
 return '<div class="rw'+(x.q?' q':'')+(x.c===0?' hn':'')+(pc&&x.sel?' sel':'')+'">'+ck(x)+'<div class="ch"><span class="te">'+x.n+'</span>'+(m.length||x.t?'<span class="mt">'+(x.t?'<b class="cl">'+x.t+'</b>':'')+mp(m,function(y){return '<span>'+y+'</span>'})+'</span>':'')+'</div>'+st(x)+'</div>'}
function nhom(pc){return mp(NH,function(g){return '<section class="gr '+(g[2]||'')+'"><h3>'+g[0]+'<em>'+g[1].length+' việc</em></h3><div class="bx">'+mp(g[1],function(x){return rw(x,pc)})+'</div></section>'})+'<button type="button" class="xg">'+ic('next')+'Đã hoàn thành<em>4</em></button>'}
/* dòng vấn đề trên điện thoại */
function tt(x){return '<b class="tr '+x.z+'">'+x.s+'</b>'}
function rvd(x){return '<div class="rw vd'+(x.p?' con':'')+(x.q?' q':'')+'">'+ck(x)+'<div class="ch"><span class="te">'+x.n+'</span><span class="mt">'+tt(x)+(x.h?'<span'+(x.q?' class="do"':'')+'>'+(x.q?x.t:'hạn '+x.g)+'</span>':'')+(x.m?'<span class="ti">'+tien(x)+'</span>':'')+'</span></div></div>'}
function khoi(){var o=[],k;D.forEach(function(x){if(x.p)k.push(x);else o.push(k=[x])});return o}
function lvd(){return '<div class="loc"><button type="button" class="lo">Đang mở<em>9</em>'+ic('down')+'</button><button type="button" class="lo">Mọi mức'+ic('down')+'</button><span class="sp"></span>'+nut('find','Tìm vấn đề')+'</div>'+mp(khoi(),function(b){return '<div class="bx">'+mp(b,rvd)+'</div>'})}
/* bảng vấn đề trên máy tính */
function bvd(){return '<div class="bang"><table class="tb"><colgroup><col style="width:52px"><col style="width:54px"><col><col style="width:24%"><col style="width:132px"><col style="width:152px"><col style="width:150px"></colgroup><thead><tr><th></th><th>Mục</th><th>Vấn đề</th><th>Cần làm</th><th>Trạng thái</th><th class="so">Số tiền (đ)</th><th>Hạn</th></tr></thead><tbody>'+
 mp(D,function(x){return '<tr class="'+(x.p?'con':'chinh')+(x.q?' q':'')+'"><td>'+ck(x)+'</td><td class="mu">'+x.i+'</td><td class="te">'+x.n+'</td><td class="ca">'+(x.a||'')+'</td><td>'+tt(x)+'</td><td class="so">'+(x.m||'')+'</td><td class="ha">'+(x.h?(x.q?'<b>'+x.t+'</b>':hanF(x)):'')+'</td></tr>'})+'</tbody></table></div>'}
/* màn Danh sách trên điện thoại */
function dsach(){return '<header class="hd">'+hieu()+nut('find','Tìm')+'</header><div class="cuon"><div class="bx">'+smart()+'</div><h3 class="gp">Công ty</h3><div class="bx">'+mp(C,function(c){return '<button type="button" class="na cty"'+(c.on?' data-go="viec"':'')+'>'+bdg(c)+'<span>'+c.n+'<small'+(c.q?' class="do"':'')+'>'+c.d+'</small></span>'+(c.o?'<em>'+c.o+'</em>':'')+'</button>'})+'</div><h3 class="gp">Khác</h3><div class="bx">'+mp(S2,function(s){return navr(ic(s[0]),s[1],s[2])})+'</div></div>'+them('Thêm công ty')}
function dviec(){return '<div class="tren">'+dinh('viec')+'</div><div class="cuon">'+nhom()+'</div>'+them()}
function dvd(){return '<div class="tren">'+dinh('vd')+'</div><div class="cuon">'+lvd()+'</div>'}
function pviec(){return ben()+'<main class="ma">'+dau('viec')+locv()+'<div class="cuon">'+nhom(1)+'</div>'+them()+'</main>'+ct()}
function pvd(){return ben()+'<main class="ma">'+dau('vd')+locd()+bvd()+'</main>'}

var CHUNG=`
:host{display:block;height:100%;width:100%}
*{box-sizing:border-box;min-width:0}h1,h2,h3,p,table{margin:0;font-weight:inherit;font-size:inherit}
button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;text-align:left;cursor:pointer;touch-action:manipulation}
em{font-style:normal}button:focus-visible{outline:2px solid var(--ac);outline-offset:-2px}
.i{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;display:block}
.r{height:100%;overflow:hidden;display:flex;color:var(--ink);background:var(--bg);line-height:1.4;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;position:relative;-webkit-text-size-adjust:100%}
.r.pc{font-size:14px}
.r.dt{flex-direction:column;font:16px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,system-ui,sans-serif}
.cuon{flex:1;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:var(--ln) transparent;overscroll-behavior:contain}
.sp{flex:1}.nut{width:44px;height:44px;display:grid;place-items:center;flex:none}.pc .nut{width:36px;height:36px}
.lg{width:34px;height:34px;flex:none;background:url(logo-tm-xanh-sang.webp) center/cover;border-radius:7px}.toi .lg{background-image:url(logo-tm-xanh-toi.webp)}
.hi{display:flex;align-items:center;gap:10px;font-weight:700}
.ck{width:44px;height:44px;display:grid;place-items:center;flex:none}.pc .ck{width:40px;height:40px}
.ck i{width:22px;height:22px;border-radius:50%;border:1.6px solid var(--mu);display:grid;place-items:center;color:transparent}.pc .ck i{width:19px;height:19px}.ck .i{width:16px;height:16px;stroke-width:2.4}
.ck.q i{border-color:var(--do)}.ck[aria-pressed=true] i{background:var(--ac);border-color:var(--ac);color:var(--aci)}
.st{width:44px;height:44px;display:grid;place-items:center;flex:none;color:var(--mu)}.pc .st{width:38px;height:38px}.st.on{color:var(--sa)}.st.on .i{fill:currentColor}
.rw{display:flex;align-items:center}.ch{flex:1}.te{display:block;overflow-wrap:anywhere}td.te{display:table-cell}.rw.ro .te{text-decoration:line-through;color:var(--mu)}
.mt{display:flex;flex-wrap:wrap;gap:0 10px;color:var(--mu);font-size:13px;margin-top:1px}.pc .mt{font-size:12.5px}.cl{font-weight:400}.q .cl,.do,.q .ha b{color:var(--do)!important;font-weight:500}.hn .cl{color:var(--ac);font-weight:600}
.ti{margin-left:auto;color:var(--ink);font-weight:500}
.tr{font-weight:600;white-space:nowrap}.tr.sep{color:var(--do)}.tr.tl{color:var(--va)}.tr.lam{color:var(--ac)}.tr.cl{color:var(--mu);font-weight:500}
.bdg{width:28px;height:28px;border-radius:6px;background:var(--m);color:#fff;display:grid;place-items:center;font-size:13px;font-weight:700;flex:none}.pc .bdg{width:22px;height:22px;border-radius:5px;font-size:11.5px}
.na{display:flex;align-items:center;width:100%}.na span:not(.bdg){flex:1}.na small{display:block;font-size:13px;color:var(--mu);margin-top:1px}.na em{flex:none}
.pc .na span:not(.bdg){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tab{display:flex}.tab em,.lo em,h3 em,.xg em{margin-left:6px;font-weight:500}.tab button{display:flex;align-items:center}.dt .tab button{min-width:44px}
.nv{display:flex;align-items:center;justify-content:space-between}.ve{display:flex;align-items:center;min-height:44px;gap:2px;padding:0 10px 0 6px}
.td h1{overflow-wrap:anywhere}.td p{overflow-wrap:anywhere}
.them{display:flex;align-items:center;gap:12px;flex:none;min-height:48px}
.hd{display:flex;align-items:center;justify-content:space-between;flex:none}
.loc{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.lo{display:inline-flex;align-items:center;white-space:nowrap;min-height:34px}.dt .lo{min-height:44px}.lo .i{width:16px;height:16px;margin-left:4px}
.gs{color:var(--mu);font-size:12.5px}
.xg{display:flex;align-items:center;gap:6px;min-height:44px;color:var(--mu)}.xg .i{width:16px;height:16px}
.ben{display:flex;flex-direction:column;flex:none;width:272px;overflow:hidden}.ma{flex:1;display:flex;flex-direction:column;overflow:hidden}.ct{flex:none;width:340px;display:flex;flex-direction:column;overflow:auto}
.tim{display:flex;align-items:center;gap:9px;color:var(--mu)}.tim span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tim .i{width:17px;height:17px}
.bf{margin-top:auto;display:flex;align-items:center;color:var(--mu);font-size:12.5px}.db{flex:1}
.dau{display:flex;align-items:center;gap:16px;flex:none}.dau .td{flex:1}
.ct0{display:flex;align-items:center;justify-content:space-between;flex:none}.ct1{display:flex;align-items:flex-start}.ct1 h2{flex:1}.bu{display:flex;align-items:center;min-height:38px}.bu.x span{text-decoration:line-through;color:var(--mu)}.bu.mo{color:var(--ac)}.bu .ck{width:36px;height:36px}.bu .ck i{width:16px;height:16px}.bu .ck .i{width:12px;height:12px}
.tt{display:flex;align-items:center;gap:12px;min-height:42px}.tt span{flex:1;color:var(--mu)}.tt b{font-weight:500}.tt .i{width:18px;height:18px;color:var(--mu)}
.ct4 p{line-height:1.5}.ct5{display:flex;justify-content:space-between;align-items:center;color:var(--mu);font-size:12.5px;min-height:40px}.xo{color:var(--do);min-height:36px}
.bang{flex:1;overflow:auto;scrollbar-width:thin}.tb{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed}.tb th{position:sticky;top:0;z-index:2;text-align:left;white-space:nowrap}.tb td{vertical-align:middle;overflow-wrap:anywhere}.tb .so{text-align:right;white-space:nowrap}.tb .mu{color:var(--mu)}.tb .ha{white-space:nowrap}h3 em{font-weight:400}.tb .con .te{padding-left:22px}.tb .ca{color:var(--mu)}.tb .chinh .te{font-weight:600}
@media (prefers-reduced-motion:no-preference){.ck i{transition:background .15s,border-color .15s}}
`;
var HG=[];
/* ===== 1. Nền màu theo danh sách ===== */
HG.push({n:'Nền màu theo công ty',cu:1,d:'Mỗi công ty một màu nền, việc là thẻ trắng nổi trên nền đó.',hop:'Giống Microsoft To Do nhất, nhìn màu là biết đang ở công ty nào.',doi:'Nhiều màu, bảng Vấn đề nằm trên nền đậm nên hơi nặng mắt.',
dt:{ds:dsach,viec:dviec,vd:dvd},pc:{viec:pviec,vd:pvd},
css:`.r{--bg:#FFF;--side:#F4F6F6;--ink:#1B2124;--mu:#5B656A;--ln:#E1E6E6;--ac:#2A675F;--aci:#fff;--do:#B3261E;--va:#855600;--sa:#2A675F;--nen:#2F7168;--nen2:#255C54;--on:#fff;--onm:#DCEDEA;--the:#fff}
.toi{--bg:#17191B;--side:#1D2022;--ink:#F0F3F4;--mu:#A4AFB4;--ln:#2D3235;--ac:#8FCFC4;--aci:#10211E;--do:#FF9C90;--va:#EBC067;--sa:#8FCFC4;--nen:#1F4F49;--nen2:#183F3A;--onm:#CFE3DF;--the:#1E2427}
.pc{font-family:Lexend,system-ui,sans-serif}.pc .ben{background:var(--side);padding:14px 0 6px}.pc .hi{padding:0 16px 12px;font-size:15px}.tim{margin:0 12px 10px;height:38px;padding:0 12px;border-radius:6px;background:var(--bg);border:1px solid var(--ln)}
.pc .nh{padding-bottom:8px;margin-bottom:8px;border-bottom:1px solid var(--ln)}.pc .nh:last-of-type{border:0}.pc .na{min-height:38px;gap:12px;padding:0 16px}.pc .na>.i{color:var(--ac)}.na em{color:var(--mu);font-size:13px}.co-q em{color:var(--do)}.pc .na.on{background:var(--bg);font-weight:600;box-shadow:inset 3px 0 var(--ac)}.na.tc{color:var(--ac)}.pc .na:not(.on):hover{background:var(--ln)}.bf{padding:0 8px 0 16px}
.pc .ma{background:var(--nen);padding:0 24px 16px}.pc .dau{padding:20px 0 14px}.pc .td h1{font-size:30px;font-weight:600;color:var(--on);line-height:1.2}.td p{color:var(--onm);font-size:13px;margin-top:3px}.pc .tab{background:var(--nen2);border-radius:6px;padding:3px}.pc .tab button{min-height:34px;padding:0 15px;border-radius:4px;color:var(--onm);font-weight:500}.pc .tab [aria-selected=true]{background:var(--the);color:var(--ink)}
.pc .loc{padding-bottom:4px}.lo{padding:0 12px;border-radius:5px;color:#fff;font-weight:500}.pc .lo.on{background:var(--nen2)}.pc .gs{color:var(--onm)}
.gr h3{color:#fff;font-weight:600;font-size:13.5px;padding:12px 2px 6px}.bx{display:flex;flex-direction:column;gap:2px}.gr .rw,.cuon>.bx .rw{background:var(--the);border-radius:5px;min-height:52px;padding:6px 4px 6px 4px;color:var(--ink)}.pc .rw.sel{background:#DDEBE8}.toi.pc .rw.sel{background:#2E3B3D}.xg{color:#fff!important}
.pc .them{background:var(--nen2);color:#fff;border-radius:6px;padding:0 14px;margin-top:10px}
.pc .ct{background:var(--side);padding:12px 12px 4px}.ct0{padding-left:6px;color:var(--mu)}.kh{background:var(--bg);border:1px solid var(--ln);border-radius:6px;margin-bottom:8px;padding:6px}.ct1 h2{font-size:16px;font-weight:600;line-height:1.35;padding:8px 2px}.bu{padding-left:2px;gap:4px}.bu.mo{padding-left:11px;gap:12px}.tt{padding:0 8px}.ct4{padding:12px}.ct5{padding:0 6px;margin-top:auto}
.bang{background:var(--the);border-radius:6px;margin-top:8px}.tb th{background:var(--the);font-weight:500;color:var(--mu);font-size:12.5px;padding:11px 10px;border-bottom:1px solid var(--ln)}.tb td{padding:8px 10px;border-bottom:1px solid var(--ln)}.tb td:first-child{padding:0 0 0 8px}
.dt .hd{padding:10px 6px 6px 16px}.dt .hi{font-size:20px}.dt .na{min-height:50px;gap:14px;padding:4px 18px}.dt .na>.i{color:var(--ac);width:24px;height:24px}.dt .k-star>.i{color:var(--va)}.dt .k-ask>.i{color:var(--do)}.dt .na em{font-size:15px}.gp{font-size:13px;font-weight:600;color:var(--mu);padding:14px 18px 4px;margin-top:6px;border-top:1px solid var(--ln)}
.dt .tren{padding:2px 8px 0;color:#fff}.dt.m-viec,.dt.m-vd{background:var(--nen)}.dt .td{padding:2px 10px 10px}.dt .td h1{font-size:32px;font-weight:700;line-height:1.15}
.dt .tab{gap:4px;padding:0 2px}.dt .tab button{min-height:44px;padding:0 12px;color:var(--onm);border-bottom:2.5px solid transparent}.dt .tab [aria-selected=true]{color:#fff;border-color:#fff;font-weight:600}
.dt.m-viec .cuon,.dt.m-vd .cuon{padding:0 8px 8px}.dt .gr h3{font-size:14px;padding:12px 10px 6px}.dt .rw{border-radius:8px!important;min-height:58px!important}.dt .them{margin:4px 8px 14px;padding:0 16px;border-radius:8px;background:var(--nen2);color:#fff}.dt.m-ds .them{background:none;color:var(--ac)}.dt .lo{padding:0 10px}.dt.m-vd .nut{color:#fff}.dt.m-vd .bx{margin-bottom:8px}.dt .rw.con{padding-left:22px!important}.dt .xg{padding-left:6px}
`});
/* ===== 2. Phẳng ===== */
function r2(x){return '<div class="rw'+(x.q?' q':'')+(x.c===0?' hn':'')+(x.sel?' sel':'')+'">'+ck(x)+'<span class="te">'+x.n+'</span><span class="c">'+(x.b?x.b[0]+'/'+x.b[1]+' bước':'')+'</span><span class="c">'+(x.r||'')+'</span><b class="cl c">'+(x.q||x.c===0?x.t:hanF(x))+'</b>'+st(x)+'</div>'}
HG.push({n:'Phẳng, kẻ mảnh',cu:1,d:'Bỏ hết khung và nền, chỉ còn chữ, đường kẻ mảnh và khoảng trắng.',hop:'Yên mắt, tên việc là thứ nổi nhất trên màn.',doi:'Ít màu, lướt nhanh khó phân biệt các công ty.',
dt:{ds:dsach,viec:dviec,vd:dvd},pc:{viec:function(){return ben()+'<main class="ma">'+dau('viec')+locv()+'<div class="cuon">'+mp(NH,function(g){return '<section class="gr '+(g[2]||'')+'"><h3>'+g[0]+'<em>'+g[1].length+' việc</em></h3>'+mp(g[1],r2)+'</section>'})+'<button type="button" class="xg">'+ic('next')+'Đã hoàn thành<em>4</em></button></div>'+them()+'</main>'+ct()},vd:pvd},
css:`.r{--bg:#FFF;--ink:#14171A;--mu:#626B72;--ln:#E6E8EA;--ac:#2F5F8C;--aci:#fff;--do:#B3261E;--va:#855600;--sa:#B07A00}
.toi{--bg:#0F1011;--ink:#F1F3F5;--mu:#98A1A8;--ln:#26292C;--ac:#9CC3E6;--aci:#10161C;--do:#FF9C90;--va:#E5BC66;--sa:#E5BC66}
.pc{font-family:Inter,system-ui,sans-serif}.pc .ben{border-right:1px solid var(--ln);padding:20px 12px 8px;width:264px}.pc .hi{padding:0 10px 16px;font-size:15px}.pc .hi .lg{width:28px;height:28px}.tim{padding:0 10px;height:38px;border-bottom:1px solid var(--ln);margin-bottom:12px}
.pc .nh{margin-bottom:18px}.pc .na{min-height:36px;gap:12px;padding:0 10px;border-radius:4px;color:var(--mu)}.pc .na:hover{color:var(--ink)}.pc .na.on{color:var(--ink);font-weight:600;background:color-mix(in srgb,var(--ink) 6%,transparent)}.pc .bdg{background:none;color:var(--mu);border:1px solid var(--ln)}.pc .on .bdg{background:var(--ink);color:var(--bg);border-color:var(--ink)}.na em{font-size:13px}.co-q em{color:var(--do)}.na .i{stroke-width:1.5}.bf{padding:0 0 0 10px}
.pc .ma{padding:0 40px}.pc .dau{padding:30px 0 0;align-items:flex-end;border-bottom:1px solid var(--ln)}.pc .td{padding-bottom:16px}.pc .td h1{font-size:34px;font-weight:600;letter-spacing:-.022em;line-height:1.15}.td p{color:var(--mu);font-size:13px;margin-top:5px}.tab{gap:22px}.tab button{min-height:44px;color:var(--mu);border-bottom:2px solid transparent;margin-bottom:-1px}.tab [aria-selected=true]{color:var(--ink);border-color:var(--ink);font-weight:600}
.loc{gap:20px;padding:10px 0 2px}.lo{color:var(--mu)}.lo.on{color:var(--ink);font-weight:600}
.pc .gr h3{font-weight:600;font-size:13px;padding:20px 0 8px}.qh h3{color:var(--do)}.pc .rw{border-top:1px solid var(--ln);min-height:46px;padding:5px 0;margin-left:-10px}.pc .rw .te{flex:1;font-size:15px}.pc .rw .c{width:96px;flex:none;color:var(--mu);font-size:13px;text-align:right}.pc .rw b.c{width:118px}.pc .rw.q b.c{color:var(--do)}.pc .rw.hn b.c{color:var(--ac)}.pc .rw.sel .te{font-weight:600}.pc .rw.sel{border-top-color:var(--ink);box-shadow:0 1px var(--ink)}
.pc .them{border-top:1px solid var(--ln);min-height:58px;color:var(--ac)}
.pc .ct{border-left:1px solid var(--ln);padding:22px 24px 8px;width:356px}.ct0{color:var(--mu);margin-bottom:6px}.ct0 .nut{margin-right:-8px}.ct1{margin:0 -10px 14px}.ct1 h2{font-size:19px;font-weight:600;line-height:1.35;letter-spacing:-.01em;padding:6px 4px}.ct2{margin-bottom:14px}.bu{border-top:1px solid var(--ln);gap:4px;margin-left:0}.bu .ck{margin-left:-10px}.bu.mo{gap:10px}.ct3{border-bottom:1px solid var(--ln)}.tt{border-top:1px solid var(--ln)}.ct4{padding:16px 0;color:var(--mu)}.ct5{margin-top:auto}
.tb th{background:var(--bg);font-weight:500;color:var(--mu);font-size:12.5px;padding:10px 10px 10px 0;border-bottom:1px solid var(--ink)}.tb td{padding:10px 14px 10px 0;border-bottom:1px solid var(--ln)}.tb .so{padding-right:26px}.tb td:first-child{padding:0}.tb .ck{margin-left:-10px}.pc .bang{margin-top:6px}.tr{font-weight:500}
.dt .hd{padding:10px 8px 4px 20px}.dt .hi{font-size:26px;letter-spacing:-.02em}.dt .hd .lg{display:none}.dt .na{min-height:52px;gap:14px;padding:6px 0;margin:0 20px;width:calc(100% - 40px);border-bottom:1px solid var(--ln);font-size:17px}.dt .na>.i{color:var(--ac);width:22px;height:22px}.dt .na em{color:var(--mu);font-size:16px}.dt .bdg{background:none;color:var(--ink);border:1px solid var(--mu);border-radius:50%}.gp{font-size:13px;font-weight:600;color:var(--mu);padding:22px 20px 4px}
.dt .tren{padding:2px 8px 0;border-bottom:1px solid var(--ln)}.dt .ve{color:var(--ac)}.dt .td{padding:2px 12px 6px}.dt .td h1{font-size:33px;font-weight:700;letter-spacing:-.022em;line-height:1.15}.dt .tab{padding:0 12px}
.dt .gr h3{font-size:14px;font-weight:600;padding:20px 20px 4px}.dt .rw{margin:0 8px 0 8px;min-height:56px;padding:7px 0;position:relative;font-size:17px;line-height:1.3}.dt .rw::after{content:"";position:absolute;left:44px;right:12px;bottom:0;height:1px;background:var(--ln)}.dt .rw.vd{padding-right:12px}.dt .rw.con{margin-left:28px}.dt .loc{padding:0 12px 0 20px}.dt .lo{color:var(--ink)}.dt .xg{padding:10px 20px}
.dt .them{border-top:1px solid var(--ln);padding:4px 20px 18px;min-height:66px;color:var(--ac);font-weight:500}
`});
/* ===== 3. Nhóm thẻ iPhone ===== */
HG.push({n:'Nhóm thẻ kiểu iPhone',cu:1,d:'Việc cùng nhóm nằm chung một khối bo góc, như app Cài đặt và Lời nhắc.',hop:'Hợp với iPhone và iPad, ai dùng cũng quen tay ngay.',doi:'Trên máy tính trông giống app của Apple, ít nét riêng.',
dt:{ds:dsach,viec:dviec,vd:dvd},pc:{viec:pviec,vd:pvd},
css:`.r{--bg:#F2F2F7;--the:#FFF;--ink:#111113;--mu:#63636A;--ln:#E2E2E8;--ac:#1767BE;--aci:#fff;--do:#C5281C;--va:#8A5A00;--sa:#E08600}
.toi{--bg:#000;--the:#1C1C1E;--ink:#F5F5F7;--mu:#A1A1A8;--ln:#36363A;--ac:#6FB1F5;--aci:#06192E;--do:#FF8F85;--va:#FFC466;--sa:#FFB340}
.toi.pc{--bg:#161618;--the:#232326}
.pc{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Inter,system-ui,sans-serif}.pc .ben{padding:16px 12px 8px;background:#E9E9F0;border-right:1px solid var(--ln)}.toi.pc .ben{background:#1E1E21}.pc .hi{padding:0 8px 14px;font-size:16px}.tim{height:36px;border-radius:9px;background:rgba(118,118,128,.16);padding:0 10px;margin-bottom:12px;color:var(--ink)}
.pc .nh{background:var(--the);border-radius:11px;overflow:hidden;margin-bottom:14px}.pc .na{min-height:40px;gap:11px;padding:0 12px;position:relative}.pc .na+.na::before{content:"";position:absolute;left:43px;right:0;top:0;height:1px;background:var(--ln)}.pc .na>.i{color:var(--ac)}.k-star>.i{color:var(--sa)!important}.k-ask>.i{color:var(--do)!important}.na em{color:var(--mu)}.pc .na.on{background:var(--ac);color:var(--aci)}.pc .na.on em{color:inherit}.na.tc{color:var(--ac)}.co-q:not(.on) em{color:var(--do)}.bf{padding:0 0 0 8px}
.pc .ma{padding:0 28px 18px}.pc .dau{padding:24px 0 14px}.pc .td h1{font-size:32px;font-weight:700;letter-spacing:-.018em;line-height:1.15}.td p{color:var(--mu);font-size:13px;margin-top:3px}.tab{background:rgba(118,118,128,.16);border-radius:9px;padding:2px}.tab button{justify-content:center;min-height:32px;padding:0 16px;border-radius:7px;font-weight:500}.tab [aria-selected=true]{background:var(--the);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.14)}.toi .tab [aria-selected=true]{background:#5B5B60}
.lo{padding:0 12px;border-radius:9px;color:var(--ac);font-weight:500}.pc .lo.on{background:var(--the);color:var(--ink);font-weight:600}
.gr h3{font-size:13px;color:var(--mu);font-weight:600;padding:16px 14px 6px}.qh h3{color:var(--do)}.bx{background:var(--the);border-radius:11px;overflow:hidden}.rw{min-height:50px;padding:6px 2px 6px 4px;position:relative}.rw+.rw::before{content:"";position:absolute;left:46px;right:0;top:0;height:1px;background:var(--ln)}.pc .rw.sel{background:color-mix(in srgb,var(--ac) 14%,var(--the))}.pc .te{font-size:14.5px}
.pc .them{background:var(--the);border-radius:11px;padding:0 14px;margin-top:12px;color:var(--ac);font-weight:500}.xg{padding:6px 12px}
.pc .ct{padding:14px 16px 6px;border-left:1px solid var(--ln)}.ct0{padding-left:4px;font-weight:600;margin-bottom:8px}.kh{background:var(--the);border-radius:11px;margin-bottom:14px;padding:2px 6px}.ct1{padding:6px 2px}.ct1 h2{font-size:16px;font-weight:600;line-height:1.35;padding:8px 2px}.bu,.tt{position:relative;padding:0 6px 0 0}.bu+.bu::before,.tt+.tt::before{content:"";position:absolute;left:38px;right:-6px;top:0;height:1px;background:var(--ln)}.bu{gap:3px}.bu.mo{gap:10px;padding-left:9px}.tt{padding-left:9px}.ct4{padding:12px 14px}.ct5{padding:0 6px;margin-top:auto}
.pc .bang{background:var(--the);border-radius:11px;margin-top:10px}.tb th{background:var(--the);font-weight:600;color:var(--mu);font-size:12px;padding:11px 10px;border-bottom:1px solid var(--ln)}.tb td{padding:8px 10px;border-bottom:1px solid var(--ln)}.tb td:first-child{padding:0 0 0 8px}
.dt .hd{padding:10px 8px 8px 20px}.dt .hi{font-size:26px;letter-spacing:-.02em}.dt .hi .lg{width:36px;height:36px}.dt .hd .nut{color:var(--ac)}.dt .cuon{padding:0 16px 12px}.dt .na{min-height:50px;gap:13px;padding:6px 14px;position:relative;font-size:17px}.dt .na+.na::before{content:"";position:absolute;left:53px;right:0;top:0;height:1px;background:var(--ln)}.dt .na>.i{color:var(--ac);width:24px;height:24px;margin:0 2px}.gp{font-size:13px;color:var(--mu);font-weight:600;padding:20px 14px 7px}
.dt .tren{padding:2px 8px 10px}.dt .ve,.dt .tren .nut{color:var(--ac)}.dt .td{padding:2px 12px 12px}.dt .td h1{font-size:33px;font-weight:700;letter-spacing:-.02em;line-height:1.15}.dt .tab{margin:0 8px;border-radius:10px}.dt .tab button{flex:1;min-height:44px;padding:0 4px;font-size:15px}
.dt .rw{min-height:58px;font-size:17px;line-height:1.3}.dt .rw.vd{padding-right:14px}.dt .rw.con{padding-left:22px}.dt .rw.con::before{left:64px}.dt .cuon>.bx+.bx{margin-top:12px}.dt .lo{padding:0 8px}.dt .loc .nut{color:var(--ac)}.dt .them{margin:0 16px;padding:0 2px 12px;min-height:60px;color:var(--ac);font-weight:600}
`});
