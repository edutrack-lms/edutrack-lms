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

**Tin mới được Tú chuyển tiếp:** backend cloud của An đã dừng; môi trường
`edutrack-lms` của An để **Chỉ mình tôi**. An sẽ tự cập nhật DATABASE_URL.
Không tiếp tục yêu cầu Tú truy cập/chỉnh Environment settings của An.
**Tài đã xác nhận dừng backend dùng Neon lúc 21:37 ngày 23/10** trong ảnh
chat Tú bổ sung; chỉ chạy QA trên DB local trong lúc chờ. An nhắc lại lúc
21:40 rằng cả hai đã dừng. Không còn chờ Tài xác nhận lần nữa.

An nhắc bàn giao qua kênh bảo mật đã thống nhất; trong thông tin reviewer
nhận được chưa có tên công cụ/người nhận cụ thể. Nếu Tú/An đã chốt kênh,
dùng đúng kênh đó, không bắt chọn lại hoặc chuyển sang công cụ khác.
Nếu thực tế chưa chốt, có thể dùng các lựa chọn bên dưới.

Chưa có tên kho bí mật nhóm đang dùng trong thông tin/tài liệu đã kiểm tra.
Tú hỏi Quân xác nhận công cụ có sẵn; không tuyên bố nhóm đang dùng 1Password,
Bitwarden hoặc một dịch vụ nào khi chưa có xác nhận. Nếu nhóm chưa chốt,
có thể đề xuất **1Password chia sẻ mục giới hạn đúng email An**, thời hạn
ngắn. Đây là đề xuất, chưa phải công cụ đã được chọn/cấu hình.

Với phương án 1Password, lấy email An dùng để xác minh, tạo mục chứa URL,
chọn chia sẻ cho người cụ thể (`Some people`) và nhập đúng email An, đặt hết
hạn ngắn (ví dụ 1 ngày). Không dùng lựa chọn ai có link cũng xem được. Gửi
riêng **link chia sẻ mục 1Password** tới email An; không gửi DATABASE_URL
trực tiếp qua email/chat/issue. An xác minh email để xem rồi tự nhập secret.
Hướng dẫn sản phẩm: https://support.1password.com/share-items/ . Chưa thao tác
trên tài khoản quản lý bí mật hoặc thử tính năng này trong phiên; lần truy
cập tài liệu từ môi trường reviewer không thành công. Nếu dùng công cụ khác,
giữ yêu cầu chỉ người nhận được cấp quyền mới đọc được bí mật.

**Trước khi Run SQL:** xác nhận dừng backend của An/Tài đã có. Dùng kênh
bàn giao/đúng người nhận đã chốt để tiếp tục rotation; chỉ làm rõ tên kênh
nếu Tú chưa biết thực tế. Tạo tệp hoặc xác nhận đã dừng chưa đồng nghĩa
password đã được áp dụng, secret đã được cập nhật hoặc runtime mới đã đạt.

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

Tú dán URL vào mục bí mật của công cụ đã thống nhất, chỉ cấp quyền An theo
đúng người nhận. Clipboard/file03 vẫn ở máy Tú, không dán vào chat/issue.

**An tự thực hiện** trong Environment settings của môi trường riêng: tìm
DATABASE_URL, thay ô giá trị bằng nguyên URL nhận từ mục bí mật rồi lưu.
Không thêm `DATABASE_URL=`, dấu nháy hoặc ngoặc; giữ tham số TLS. An mở
runtime mới sau khi lưu, không chỉ thử lại trong runtime còn cấu hình cũ.

Tài nếu dùng cùng role cũng nhận cấu hình qua kênh bảo mật với quyền riêng
tương ứng để cập nhật backend; không để Tài tiếp tục dùng password cũ.
Không in URL để xác nhận. Không thêm lại DEMO_LOGIN_PASSWORD đã được An xóa.
Sau khi người nhận xác nhận đã cập nhật, thu hồi link chia sẻ tạm theo công
cụ đã chọn; không coi thu hồi link là đã đổi lại password DB.

## 5. Xác nhận và báo kết quả

An mở runtime mới, chạy db:check và /health bằng cấu hình đã cập nhật, báo
SHA, thời gian, DB/role và HTTP status đã che URL/password/token vào #116.
Không coi lần kết nối trước rotation là kiểm tra password mới. Việc thu hồi
password cũ/kết thúc session theo log thao tác thực tế, không suy từ việc tạo
tệp hay xóa biến demo. Giữ #116 mở cho các mục QA/media còn thiếu.

Trước khi thao tác, Tú có thể nhắn An (không chứa secret):

```text
Mình đã nhận An và Tài xác nhận dừng backend dùng Neon. Mình sẽ áp dụng một bộ password mới cho edutrack_backend_an, xử lý session cũ rồi bàn giao DATABASE_URL qua kênh bảo mật đã thống nhất, không gửi vào chat/#116. An tự cập nhật Environment settings rồi mở runtime mới kiểm tra db:check và /health; Tài cập nhật cấu hình riêng và kiểm tra kết nối trước khi tiếp tục QA Neon. Mình sẽ chỉ báo trạng thái thực tế đã thực hiện, không đăng URL/password.
```

Các thao tác Neon/Environment settings cần chủ tài khoản thực hiện. Codex chưa
có quyền truy cập hai giao diện này và không nhận URL/password mới trong phiên.
