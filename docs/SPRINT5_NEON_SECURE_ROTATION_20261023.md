# Tú — Đổi password Neon và cập nhật Environment settings, 23/10/2026

Nguồn: Tú chuyển tiếp tin của An: đã hoàn tất kiểm tra đăng nhập demo và cập
nhật #116; đã xóa biến tạm `DEMO_LOGIN_PASSWORD` khỏi cloud environment. An
yêu cầu đổi password role `edutrack_backend_an` do URL cũ xuất hiện trong chat,
sau đó cập nhật `DATABASE_URL` qua bàn giao bảo mật. Chưa có log/SHA của lượt
login mới để reviewer kiểm tra độc lập; không coi tin này là CI hoặc xác nhận
rotation đã hoàn tất.

**Quy trình này thay hướng dẫn gửi URL qua tin nhắn riêng trước đây. Không
gửi URL mới vào chat (kể cả chat riêng), #116, PR hoặc ảnh chụp.** Không cần
gửi lại credential demo chỉ để An chạy db:check/health sau đổi password.

## 1. Thống nhất nơi nhập secret trước khi áp dụng password

Ưu tiên Tú nhập trực tiếp `DATABASE_URL` trong **Environment settings của
đúng môi trường An sử dụng**, nếu Tú đã được cấp quyền. Nếu chưa có quyền,
nhờ An chỉ đúng môi trường và cấp quyền phù hợp, hoặc thống nhất một công cụ
quản lý/chia sẻ bí mật có quyền truy cập cho người nhận. Chưa có thông tin
kênh cụ thể hoặc quyền chỉnh môi trường An trong phiên này; không giả định
đã bàn giao chỉ vì file03 được tạo.

Nhờ An/Tài dừng các backend đang dùng role này trước khi áp dụng SQL. Thống
nhất cách đưa secret tới môi trường để tránh đổi xong mà người chạy không
nhận được cấu hình. An sẽ mở runtime mới sau khi cập nhật.

## 2. Chuẩn bị đúng một bộ mới trên Windows

Đã có nhiều bộ chuẩn bị cũ, chưa có bằng chứng xác định bộ nào được áp dụng
gần nhất. Đối với lần xử lý yêu cầu này, tạo **một bộ mới**, rồi dùng duy nhất
SQL01/SQL02/file03 cùng thư mục đó. Không chạy lại SQL của các bộ cũ. Helper
chỉ tạo tệp; không kết nối hoặc tự đổi password Neon.

Lệnh dưới lấy endpoint/DB/TLS từ file03 đã có trên máy, không dùng password
của file đó làm password mới và không in URL ra màn hình:

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $baseFile = 'D:\Private\EduTrack-Neon\rotation-20261022-232921-87cdc905\03-DATABASE_URL-PRIVATE.txt'
    Set-Clipboard -Value ([IO.File]::ReadAllText($baseFile).Trim())
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File 'D:\Projects\tools\Prepare-NeonPasswordReset.ps1'
}
```

Khi hỏi `Existing Neon PostgreSQL URL`, nhấn Ctrl+V rồi Enter ngay. Ghi đúng
đường dẫn `Private folder` mới được in ra; đừng chạy helper thêm lần nữa.
Nếu helper cũ còn chỉ dẫn gửi file03 qua tin nhắn, dùng quy trình bảo mật
trong tài liệu này thay cho chỉ dẫn cũ.

## 3. Áp dụng trên đúng Neon

Chọn project `edutrack-lms-integration`, branch `production`, DB
`edutrack_integration`, role quản trị `edutrack_integration_owner`.

Trong PowerShell, dán **đường dẫn thư mục Private folder mới**, không phải URL:

```powershell
$rotationFolder = Read-Host 'Dan duong dan Private folder moi vua tao'
if (!(Test-Path -LiteralPath (Join-Path $rotationFolder '01-reset-password-PRIVATE.sql') -PathType Leaf)) {
    throw 'Khong tim thay file01; kiem tra dung bo tep moi.'
}
notepad.exe (Join-Path $rotationFolder '01-reset-password-PRIVATE.sql')
```

Notepad: Ctrl+A/Ctrl+C. Trong vùng code của Neon SQL Editor: Ctrl+A/Ctrl+V,
Run; chờ statement thành công. Không chụp/lưu SQL chứa password vào evidence.
Sau đó mở file02, thay toàn bộ SQL trong editor và Run riêng:

```powershell
notepad.exe (Join-Path $rotationFolder '02-end-old-runtime-sessions.sql')
```

`terminated=true` hoặc không có dòng nào là kết quả mong đợi. Nếu có false
hoặc lỗi quyền, nhờ project admin xử lý đúng session của role runtime; ghi
trạng thái chưa xong, không khôi phục password cũ. Chỉ chụp phần kết quả không
chứa secrets. Đổi password không tự đóng session đã mở.

## 4. Cập nhật secret qua nơi đã thống nhất

Sau khi áp dụng SQL đúng bộ, sao chép URL mới vào clipboard tại máy Tú:

```powershell
Set-Clipboard -Value ([IO.File]::ReadAllText((Join-Path $rotationFolder '03-DATABASE_URL-PRIVATE.txt')).Trim())
```

Trong Environment settings của đúng môi trường An: tìm **DATABASE_URL**,
dán vào ô **giá trị** rồi lưu. Dán nguyên URL, không thêm `DATABASE_URL=`,
dấu nháy hoặc ngoặc. Giữ nguyên các tham số TLS. Không đổi secret của môi
trường khác. Nếu dùng kho bí mật đã thống nhất, đưa URL vào mục bí mật được
cấp quyền cho người nhận để An cập nhật; không chuyển qua chat.

Tài cập nhật cấu hình backend tương ứng qua cùng kênh bảo mật. Không in URL
để xác nhận. Không tự thêm lại `DEMO_LOGIN_PASSWORD` đã được An xóa.

## 5. Xác nhận và báo kết quả

An mở runtime mới, chạy db:check và /health bằng cấu hình đã cập nhật, báo
SHA, thời gian, DB/role và HTTP status đã che URL/password/token vào #116.
Không coi lần kết nối trước rotation là kiểm tra password mới. Việc thu hồi
password cũ/kết thúc session theo log thao tác thực tế, không suy từ việc tạo
tệp hay xóa biến demo. Giữ #116 mở cho các mục QA/media còn thiếu.

Trước khi thao tác, Tú có thể nhắn An (không chứa secret):

```text
Mình đã nhận kết quả login demo và việc xóa biến tạm. Mình sẽ đổi password role edutrack_backend_an, không gửi DATABASE_URL mới qua chat hay #116. Bạn chỉ giúp đúng Environment settings và cấp quyền để mình nhập trực tiếp, hoặc chốt kênh chia sẻ bí mật của nhóm nhé. Mình sẽ phối hợp dừng backend, áp dụng bộ password mới và xử lý session cũ. Khi cấu hình được cập nhật, nhờ bạn mở runtime mới, chạy db:check và /health rồi báo kết quả đã che thông tin vào #116.
```

Các thao tác Neon/Environment settings cần chủ tài khoản thực hiện. Codex chưa
có quyền truy cập hai giao diện này và không nhận URL/password mới trong phiên.
