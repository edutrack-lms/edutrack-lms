# Tú — Tiếp tục sau review của Quân và báo cáo Tài, 23/10/2026

Nguồn: ảnh email #116 của Tài (13:15), #129 của Quân (15:40), #116 của
Quân (15:43), ngày 23/10/2026 giờ Việt Nam, do Tú cung cấp. Giữ riêng báo
cáo nhận được, Git đã đối chiếu và các thao tác còn chờ.

## 1. Kết quả đã được ghi nhận

Quân review head #129 `c2862b852fecd83092f1ad1df4bb170b2c8adece`, chưa thấy
lỗi chặn merge: hai regression rollback, checker READ ONLY dùng cấu hình
backend, mapping AC #36 và gói evidence An. Quân xác nhận gói An tại
3043276 khớp SHA-256, manifest 41/41, 18 JSON/23 PNG; baseline analytics đo
được giữ nguyên. Không suy thành fingerprint toàn DB hoặc CDN đủ 90%/retry.

Quân báo [CI 39828486285](https://github.com/edutrack-lms/edutrack-lms/actions/runs/39828486285):
backend 204 pass/0 fail/0 skip, frontend 30 pass, lint/build đạt, Playwright
111 pass/4 skip. Quân cũng báo ghép tạm main với #128/#130, local 204/0/0.
Nguồn là email, chưa đọc CI qua API; không cộng các lượt hoặc gán kết quả
cho commit tài liệu cập nhật sau review. An đã báo runtime tự cấp cấu hình,
quyền schema/13 bảng và login demo đạt, đã xóa DEMO_LOGIN_PASSWORD tạm.

## 2. Báo cáo độc lập của Tài

| Mục | Theo comment #116 của Tài |
| --- | --- |
| Môi trường | Backend/frontend trên máy Tài kết nối Neon |
| SHA thực tế | `49af414fdf61751eca3bdf609e0468bb39d6ed76`, head #128 |
| Thời điểm chạy | 23/10/2026; không suy giờ email thành giờ thực thi |
| db:check | OK; edutrack_integration, edutrack_backend_an, PostgreSQL 17.11 |
| Health | HTTP 200, Database connected |
| Instructor login | Vào Instructor Dashboard; Tài báo số liệu khớp lượt trước trên course AN-NEON-20261022 |
| Student login | s5.demo.new vào My Courses, chưa học, 0/2 bài bắt buộc |
| Player/video, Quiz, Editor | NOT RUN trong runtime này |

Chưa nhận JSON/log riêng của lượt Tài để reviewer đọc độc lập; không suy
login thành Player/Quiz/Editor đạt hoặc dashboard đã đủ mẫu số đa cặp.
Báo cáo chạy thành công không xác nhận Tài đã dừng backend cho rotation.

## 3. Git đã đối chiếu

- Main `b018eed464f775ab80ff5d4605a0b3c523dfb7a1` đã merge #128; parent là
  1c2e046 và 49af414. Không còn yêu cầu review/merge #128 lại.
- Backend của main và SHA Tài đều `6ebb59be44995cf05c978daa0161ee7f85a5496a`;
  frontend đều `66d95e30e919474bc0bc6370b8753ff438f73a7b`.
- Diff backend/frontend từ SHA An bae1560 sang SHA Tài 49af414 chỉ có
  backend/scripts/check-db.js thêm role. Giữ đúng SHA từng lượt, không ép
  chạy lại phần đã có kết quả chỉ vì checklist cũ.
- #130 head `f6044ca116574607ba85ec0d54246c66a2701fee`, chưa thuộc main b018eed.
  Đã đọc source backend/tests/quiz-threshold.integration.test.js: maxAttempts=4,
  lần 2 đạt thật, lần 3 trượt khi còn lần 4; submit/reload đều reveal=true,
  completion giữ nguyên. Mapping REV-05 có test trong PR/chờ merge, không còn
  ghi chưa có test hoặc coi source chưa merge là CI/main mới.

## 4. Tú chuyển #129 sang Ready for review

GitHub API trong workspace trả Forbidden. Theo email Quân, #129 vẫn Draft
tại thời điểm review. Tú mở https://github.com/edutrack-lms/edutrack-lms/pull/129
→ Conversation → cuộn tới trạng thái Draft → bấm **Ready for review** nếu
chưa Ready. Quân hoàn tất approve/merge và chốt SHA chung.

Cập nhật sau c2862b8 trong lượt này chỉ là hồ sơ/mapping/hướng dẫn, không
thay source/test ứng dụng. Bản mô tả PR cập nhật nằm ở
[SPRINT5_TU_COMPLETION_PR.md](SPRINT5_TU_COMPLETION_PR.md).

## 5. Snapshot quyền thật sau merge #129

Quân giao Tú bổ sung admin flags, ownership/inherited ownership và quyền
13 bảng bằng checker READ ONLY của #129 sau merge. Workspace reviewer hiện
không có DATABASE_URL trong shell hoặc backend/.env, chưa thể tạo snapshot
Neon thật. Không dùng snapshot local PostgreSQL thay evidence Neon.

Chạy trong repo đã cập nhật mốc merge #129, bằng môi trường backend đã có
cấu hình Neon riêng. Nếu Tú chưa có cấu hình, nhờ An/Tài chạy trong runtime
của họ và gửi JSON cho Tú đối chiếu; operator phải ghi đúng người thực thi.
Không gửi DATABASE_URL cho reviewer hoặc đưa URL vào câu lệnh.

PowerShell tại máy Tú sau khi repo cập nhật; không reset/chuyển nhánh ép
cập nhật khi còn công việc chưa lưu:

```powershell
Set-Location 'D:\Projects\edutrack-lms'
$reportFolder = Join-Path $env:TEMP ('EduTrack-runtime-Tu-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $reportFolder -ErrorAction Stop | Out-Null
git rev-parse HEAD
Get-FileHash -Algorithm SHA256 '.\scripts\verify-sprint5-runtime.cjs'
node scripts/verify-sprint5-runtime.cjs --operator Tu --phase after |
    Out-File -Encoding utf8 (Join-Path $reportFolder 'runtime-after-Tu.json')
if ($LASTEXITCODE -ne 0) { throw 'Snapshot FAIL; giu JSON thuc te, khong sua quyen/seed de lam dep ket qua.' }
$report = Get-Content -Raw (Join-Path $reportFolder 'runtime-after-Tu.json') | ConvertFrom-Json
$report | Select-Object status, recordedAt, sourceSha, operator, phase, connection, roleFlags, ownership
$report.tablePrivileges | Format-Table
Write-Host ('JSON report: ' + (Join-Path $reportFolder 'runtime-after-Tu.json'))
```

Checker mở REPEATABLE READ READ ONLY và rollback sau khi đọc. Mong đợi PASS,
đúng DB/role; LOGIN/USAGE=true, cờ quản trị/schema CREATE=false;
owns_database/owns_public_schema/owns_application_table=false (cả kế thừa),
13 bảng đủ present/SELECT/INSERT/UPDATE/DELETE. Nếu FAIL, giữ nguyên JSON,
không tự tăng quyền/reset dữ liệu. Đây là snapshot after, không đặt thành
before của các lượt UI đã qua; không thay evidence HTTP/UI hay toàn DB bất biến.

An có thể thực thi từ root repo cập nhật sau merge bằng cấu hình runtime riêng:

```sh
node scripts/verify-sprint5-runtime.cjs --operator An --phase after > runtime-after-An.json
```

Ghi operator An, gửi JSON đã rà secrets để Tú review. Không cần chạy lại UI
đã đạt chỉ để bổ sung snapshot quyền.

## 6. Phần còn theo dõi

- Tú: Ready #129, snapshot quyền/baseline thật sau merge; nguồn/ngày seed
  gốc chưa có log. [Rotation/bàn giao secret](SPRINT5_NEON_SECURE_ROTATION_20261023.md)
  vẫn chờ Tài xác nhận dừng, chốt kho bí mật và log thực thi/cập nhật secret.
- Tài: độc lập Player/Quiz/Editor, ưu tiên 90%/sticky kèm API/DB trên fixture
  riêng; đối chiếu bốn placeholder skip với test thay thế hoặc bổ sung khi thiếu.
- Nhóm: media demo đủ 90%/retry, dashboard latest/best và mẫu số nhiều cặp;
  sau merge #130 cập nhật mapping/SHA theo thực tế.
- Quân: approve/merge, chốt SHA và QA tổng hợp. Giữ #116 mở, chưa chốt toàn
  Sprint 5/C4 đạt; không đổi skip thành pass hoặc bắt chạy lại vì checklist cũ.
