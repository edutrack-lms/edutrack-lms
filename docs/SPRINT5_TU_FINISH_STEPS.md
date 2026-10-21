# Tú — Các bước hoàn tất sau cập nhật chat/mail

## Trạng thái đã kiểm tra

- Main remote: `1c2e0463696925bdf0f5b254ed81725f5cea5eb6`.
- Head #128: `49af414fdf61751eca3bdf609e0468bb39d6ed76`.
- Merge-test ref #128: `383962108be70a3bf0c0a3086e10e9c072bbc45b` (đã đọc qua Git).
- Email Quân cung cấp báo [CI run 39624406941](https://github.com/edutrack-lms/edutrack-lms/actions/runs/39624406941)
  success tại merge-test ref này: Node 22/PG14, backend 202, frontend 30/build,
  API/Browser/Player 111 passed/4 skipped. Đây là nguồn email, cloud chưa đọc CI API.
- Review độc lập #128 đã có 202 backend tests local đạt và CLI probes.
- Đã đối chiếu [AC #36](SPRINT5_ISSUE36_AC_REVIEW.md), thêm 2 regression rollback;
  backend main + test mới đạt 204/204 local. Không gộp hai lượt test hoặc coi 204 là CI #128.
- An báo password runtime xuất hiện trong chat. Password thật trên Neon **chưa
  được thay đổi bởi Codex**; đây là việc cần làm trước khi tiếp tục nghiệm thu.

## 1. Tạm dừng backend và chuẩn bị password/URL mới trên máy Tú

Nhắn An/Tài dừng backend trong lúc đổi password và đóng session cũ. Chỉ đổi
password role `edutrack_backend_an`, giữ owner cho quản trị/migration.

Tải [Prepare-NeonPasswordReset.ps1](../scripts/windows/Prepare-NeonPasswordReset.ps1)
qua GitHub, lưu Downloads. Nếu trình duyệt hiện code, Ctrl+S, chọn All files,
giữ đúng đuôi .ps1. Chạy PowerShell:

```powershell
Unblock-File "$env:USERPROFILE\Downloads\Prepare-NeonPasswordReset.ps1"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "$env:USERPROFILE\Downloads\Prepare-NeonPasswordReset.ps1"
```

Trên Neon mở đúng project `edutrack-lms-integration`, branch `production`, DB
`edutrack_integration`, Connect → Connection string. Dán URL vào lời nhắc ẩn
trên máy mình; không dán vào cuộc trò chuyện này. URL nguồn chỉ dùng để lấy
endpoint/database/tham số TLS, không được ghi ra file hoặc console.

Helper tạo password ngẫu nhiên 32 byte (64 ký tự hex, không cần URL-encode thêm),
thay user thành `edutrack_backend_an`, giữ endpoint/port/tham số, yêu cầu TLS và
channel binding. Từ chối host giả, DB khác, dấu <>/ngoặc, TLS yếu, query ghi đè
user/password và tham số trùng. Không dùng password demo làm password DB.

Kết quả là thư mục riêng mới dưới `D:\Private\EduTrack-Neon`, quyền truy cập
Windows dành cho user đang chạy và SYSTEM, nằm ngoài repository:

| File | Dùng để làm gì |
| --- | --- |
| `01-reset-password-PRIVATE.sql` | SQL có password mới, chỉ chạy riêng trong Neon SQL Editor bằng owner |
| `02-end-old-runtime-sessions.sql` | Kết thúc session đăng nhập bằng runtime role sau đổi password |
| `03-DATABASE_URL-PRIVATE.txt` | URL thật hoàn chỉnh với password khớp SQL, không có <> hoặc [] |
| `04-next-steps.txt` | Hướng dẫn tại máy |

**Chạy helper chỉ chuẩn bị file, chưa đổi password trên server.** Không tải các
file PRIVATE lên nhóm, Git, issue hoặc screenshot. Nếu ACL không thiết lập được,
helper dừng trước khi ghi credentials; phần Windows ACL chưa được chạy thử từ cloud.

## 2. Thực hiện trên Neon

1. SQL Editor: xác nhận đúng project, production, edutrack_integration và role owner.
2. Mở file 01 bằng Notepad, copy nội dung vào SQL Editor và Run. SQL chỉ đổi
   password runtime, có guard DB/role; không đổi ownership/quyền/tài khoản demo.
3. Sau khi 01 thành công, chạy nội dung 02 **riêng một lần**. Đổi password không
   tự kết thúc kết nối đã mở; 02 chỉ chọn `usename='edutrack_backend_an'`, giữ
   các session owner/role khác. Backend cần dừng trước để tránh ngắt giao dịch.
4. Nếu 02 thiếu quyền, password ở bước 01 đã đổi: nhờ Quân/project admin kết
   thúc session runtime đó, không chạy lại file 01 cũ để "khôi phục".
5. Lưu xác nhận thành công có che password/SQL chứa password. Không gửi ảnh
   SQL Editor có câu ALTER ROLE chứa password mới.

Các câu SQL này đã kiểm tra bằng PostgreSQL 14.24 local/SCRAM riêng: password
cũ bị từ chối, password mới đăng nhập được, quyền/owner/dữ liệu giữ nguyên;
session cleanup chỉ kết thúc runtime. Đây chưa phải thực thi trên Neon PG17.

## 3. Gửi lại riêng cho cả An và Tài

Chỉ sau bước 2 thành công, gửi **nội dung file 03** riêng từng người. Tài đang
tìm URL, nên gửi lại trực tiếp ở tin nhắn riêng, không chỉ trỏ về tin nhắn cũ.
URL đã có host thật và password mới; không thêm [] hay <> bao quanh.

Gửi cùng hướng dẫn:

```text
Mật khẩu runtime vừa được đổi. Đây là URL mới dành cho backend, giữ toàn bộ tham số TLS. Bạn thay DATABASE_URL trong backend/.env, bỏ biến DATABASE_URL cũ của terminal nếu có rồi khởi động lại backend. Nhờ xác nhận nhận đủ và gửi kết quả database/role, quyền, /health và login; không gửi lại URL/password vào nhóm hoặc issue.
```

Trên từng terminal chuẩn bị chạy backend, có thể bỏ biến shell cũ bằng:

```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
```

Lệnh này chỉ bỏ giá trị ở terminal hiện tại để backend nạp private .env. Người
dùng vẫn phải sửa .env bằng URL mới và restart backend. Nếu #128 chưa merge,
main chưa in role trong db:check; dùng [checker read-only](../scripts/verify-sprint5-runtime.cjs)
theo [hướng dẫn runtime](SPRINT5_TU_FOLLOWUP_20261021.md#2-cách-antài-cung-cấp-kết-quả-qua-cấu-hình-backend).
An/Tài ghi SHA thực tế, DB/role/quyền, /health, login, fixture IDs và before/after.

## 4. GitHub review, bàn giao và trạng thái issue

Cloud bị proxy từ chối GitHub API, nên chưa đăng review/comment, tạo PR hay đóng
issue từ đây. Các thao tác dưới đây cần người dùng thực hiện trong trình duyệt.

1. Mở [PR #128](https://github.com/edutrack-lms/edutrack-lms/pull/128) → Files changed
   → Review changes → dán [nội dung review](SPRINT5_TU_PR128_REVIEW_COMMENT.md)
   → Approve → Submit review. Review này chỉ áp dụng head 49af414 đã kiểm tra;
   nếu head đổi, đối chiếu diff mới trước khi approve. Quân chốt merge/SHA chung.
2. Tạo PR cho nhánh `chore/s5-tu-runtime-followup-20261021` vào main để Quân/Tài
   review checker, helper chuẩn bị password, regression và evidence. Nội dung
   sẵn tại [mẫu PR](SPRINT5_TU_COMPLETION_PR.md). Nhánh đã push; chưa coi là merge.
3. Mở [#36](https://github.com/edutrack-lms/edutrack-lms/issues/36), dán comment
   trong bản đối chiếu AC. Với đúng hai AC người dùng cung cấp, có thể dùng
   **Close with comment** để ghi hoàn tất phạm vi DB/transaction. Các regression
   bổ sung trong PR followup vẫn được review/CI riêng.
4. Cập nhật [#116](https://github.com/edutrack-lms/edutrack-lms/issues/116) bằng
   kết quả thật. Trước khi đổi password thành công chỉ ghi "chuẩn bị/đang xử lý";
   chỉ ghi đã đổi/gửi lại khi người dùng đã thực hiện. Giữ issue mở cho role live,
   baseline và UI/Player/QA còn thiếu.

## 5. Ngày seed và các kết quả chưa thể xác nhận thay An/Tài

Nguồn seed: `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9` (#120). Evidence #124 chứng
minh dữ liệu đã có ở lượt kiểm tra 20/10. Chưa có log thời gian thực thi seed
gốc; ghi **ngày seed thực tế chưa xác nhận**, không lấy ngày fixture 17/10 hoặc
ngày test/merge thay thế. Nếu còn log, bổ sung ngày/giờ/múi giờ và nguồn đã che
credentials; không chạy seed mới để tạo lại bằng chứng lịch sử.

Kết nối và Player trên máy An/Tài cần hai người thực sự chạy. Thu riêng kết quả
của từng máy, IDs fixture mới và baseline trước/sau; không gọi kết quả local của
Codex hay CI là kết quả hai máy đó. Đây là phần còn chờ để hoàn tất #116/Sprint 5.
