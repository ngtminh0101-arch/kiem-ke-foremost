# Kiểm kê Foremost

App kiểm kê tài sản và nguyên liệu cho 3 cửa hàng Foremost VN (Mỹ Đình, Huỳnh Thúc Kháng, Aeon Hà Đông).

- Link: https://ngtminh0101-arch.github.io/kiem-ke-foremost/
- Dữ liệu và đăng nhập: Firebase (dự án `kiemke-foremost`, Firestore + đăng nhập Google).
- `config.js`: cấu hình web của Firebase (được phép công khai).
- Quy tắc bảo mật Firestore nằm trong Firebase Console (Firestore → Rules), không nằm trong kho này.
- Quản trị thêm người dùng trong app: mục **Tài khoản được phép**.

## Địa chỉ hiện khi đăng nhập Google

Google hiện tên miền trong `authDomain` của `config.js`. Bakery, Giá vốn và Sổ tay đặt `authDomain` là chính địa chỉ của mình. Mỗi địa chỉ như vậy phải có `https://<địa chỉ>/__/auth/handler` trong **Authorized redirect URIs** của OAuth client (Google Cloud → Google Auth Platform → Clients) trước khi đổi `authDomain`, nếu không đăng nhập sẽ báo `redirect_uri_mismatch`. App Kiểm kê Foremost giữ `kiemke-foremost.firebaseapp.com` vì trên điện thoại app chạy ngay tại địa chỉ đó.

## Kiểm kê Bakery (`bakery/`)

App kiểm kê nguyên liệu và bán thành phẩm cho Bakery, chạy cùng dự án Firebase nhưng có **danh sách tài khoản riêng** (`bk_roles/main`), không dính với app Foremost. Chủ sở hữu (`ownerEmail()` trong quy tắc) luôn là quản trị.

- Link: https://kiemke-bakery.web.app (trang Hosting riêng `kiemke-bakery` trong dự án kiemke-foremost; thư mục `bakery/` được đưa lên làm gốc của trang này, có `bakery/config.js` riêng; đăng nhập Google dùng cửa sổ bật lên, `authDomain` là chính kiemke-bakery.web.app). Địa chỉ cũ kiemke-foremost.web.app/bakery/ tự chuyển sang.
- Dữ liệu Firestore: `bk_cfg/main` (kỳ), `bk_dm/nvl`, `bk_dm/btp` (danh mục, lưu dạng chuỗi JSON), `bk_c/<uid>` (số đếm, mã mới, đơn vị, ảnh của từng người), `bk_ph/<id>` (ảnh thực tế, JPEG nén lưu thẳng trong Firestore, không cần Storage), `bk_roles/main` (tài khoản: owner, admins[], staff[]), `bk_users/<uid>` (tên, email, lần vào gần nhất).
- Cần thêm quy tắc bảo mật cho các bộ sưu tập `bk_*` trong Firebase Console (Firestore → Rules).
- Chỉ đăng nhập bằng Google (tài khoản đăng nhập bằng mật khẩu bị đăng xuất). Quản trị quản lý tài khoản, nhập danh mục và tải sao lưu ở mục **Hệ thống** (thanh bên trái) hoặc nút 👥 / ⚙ Dữ liệu trên điện thoại.
- Chạy thử với giả lập: `firebase emulators:start --only auth,firestore`, rồi chạy máy chủ tĩnh trong thư mục `bakery/` và mở `http://localhost:<cổng>/?emu=1`.

## Giá vốn bánh (`giavon/`)

App giá vốn / định mức / nhập mua NVL / inventory của Foremost VN, chuyển từ artifact Claude lên web để hết giới hạn lưu trữ.

- Link riêng: https://giavon-foremost.web.app/ (trang Hosting `giavon-foremost`, thư mục `giavon/` làm gốc, có `giavon/config.js` riêng; không liên quan đến app kiểm kê). Dữ liệu và danh sách tài khoản tách riêng trong Firestore (`gv_root`, `gv_roles`). Đăng nhập Google dùng cửa sổ bật lên, `authDomain` là chính giavon-foremost.web.app; cần thêm `giavon-foremost.web.app` vào Authentication → Settings → Authorized domains.
- `giavon/index.html`: app (giữ nguyên giao diện và mã của bản artifact), nạp `bridge.js` thay cho môi trường artifact.
- `giavon/bridge.js`: đăng nhập Google, danh sách tài khoản `gv_roles/main`, và lớp `window.claude.use('db' | 'user' | 'downloads')` ghi vào Firestore dưới `gv_root/main/<đường dẫn cũ>`. Mảng nằm trong mảng được bọc `{"$a":[…]}` vì Firestore không hỗ trợ.
- `giavon/nhap.html`: trang quản trị (thêm tài khoản, nhập dữ liệu từ file sao lưu, tải toàn bộ dữ liệu về máy để lưu OneDrive).
- `giavon/firestore.rules.txt`: quy tắc bảo mật cần dán vào Firebase Console.
- Chưa dùng được trên bản web: nút cập nhật Google Sheet (cần kết nối Google của artifact); app tự báo "không dùng được kết nối Google".

## Sổ tay kế toán (`sotay/`)

Sổ tay kế toán theo từng công ty (thông tin đăng nhập có mật khẩu mã hoá bằng mã PIN, sổ số liệu VAT, việc cần làm có nhắc việc), chuyển từ artifact Claude lên web.

- Link riêng: https://tm01-accounting.web.app/ (trang Hosting `tm01-accounting`, thư mục `sotay/` làm gốc, có `sotay/config.js` riêng). Cần thêm `tm01-accounting.web.app` vào Authentication → Settings → Authorized domains. Địa chỉ cũ https://tm01-account.web.app tự chuyển sang.
- Dữ liệu tách riêng trong Firestore: `st_root/main/<companies|returns|accounts|links|todos|issues|meta>/…`, danh sách tài khoản `st_roles/main`, khoá chống gửi trùng `st_locks/…`. Quy tắc bảo mật ở `sotay/firestore.rules.txt`.
- `sotay/index.html`: app (giữ nguyên giao diện của bản artifact), nạp `bridge.js` thay cho môi trường artifact.
- `sotay/bridge.js`: đăng nhập Google, lớp `window.claude.use('db' | 'user' | 'downloads' | 'permissions' | 'mcp')`. Gửi email nhắc và đồng bộ Google Calendar gọi thẳng Gmail API / Calendar API bằng quyền Google của người đăng nhập (bấm "Cho phép Gmail", quyền giữ khoảng 1 giờ). Cần bật Gmail API và Google Calendar API trong Google Cloud của dự án.
- `sotay/nhap.html` (nút **Quản trị** trên dải đầu): thêm tài khoản, nhập dữ liệu từ file sao lưu (nút **Sao lưu** trên dải đầu của sổ tay, cả bản artifact cũ), tải toàn bộ dữ liệu về máy.
- Phần **Vấn đề** nằm trong trang từng công ty (`issues`, gắn công ty theo MST). Trên app sửa được hướng xử lý và trạng thái (trạng thái đổi trên app được giữ cho đến khi chính ô trạng thái trong bảng đổi). Các trường khác được đồng bộ từ một Google Sheet riêng tư bằng `sotay-apps-script/DongBoVanDe.gs` (điền mã bảng vào `BANG_VAN_DE` ngay trên Apps Script, không đưa mã đó vào kho mã này, rồi chạy `caiDongBo`).
