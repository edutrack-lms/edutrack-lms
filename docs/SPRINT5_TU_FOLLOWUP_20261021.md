# Tú — Review #128 và bàn giao xác minh runtime Sprint 5

**Hiện trạng 23/10:** #128 đã merge main b018eed; An báo runtime/login mới
đạt, Tài báo db:check/health/login ở 49af414. Quân review #129, nhờ Tú chuyển
Ready và bổ sung snapshot admin flags/ownership/13 bảng sau merge. Xem
[trạng thái hiện tại](SPRINT5_TU_REVIEW_FOLLOWUP_20261023.md); các mục chờ
Tài/cấp biến/login dưới đây giữ ngữ cảnh lịch sử, không yêu cầu chạy lại.

**Cập nhật sau khi nhận thêm chat/mail và AC #36:** xem
[các bước hoàn tất](SPRINT5_TU_FINISH_STEPS.md) và
[đối chiếu AC #36](SPRINT5_ISSUE36_AC_REVIEW.md). Người dùng đã cung cấp hai AC;
AC đã được đối chiếu ở mục 5. Cập nhật 22/10/2026 giờ Việt Nam: Tú xác nhận đã
approve #128, mở #129 và tạo được bộ tệp private trên Windows. Đã nhận ảnh báo
cáo kết nối/runtime/UI và baseline từ An; xem
[bản tiếp nhận 22/10](SPRINT5_AN_ACCEPTANCE_INTAKE_20261022.md). Đã lấy gói
evidence từ nhánh An và review 18 JSON/23 PNG, checksum 41/41 khớp; xem
[kết quả review](SPRINT5_AN_EVIDENCE_REVIEW_20261022.md). Báo cáo của Tài còn
chờ; rotation theo log riêng của Tú.

Ngày ghi nhận: 21/10/2026. Phạm vi: review code, kiểm thử local riêng và chuẩn bị
bằng chứng DB; không thay thế kết quả Neon trên máy An/Tài.

## 1. Kết quả đã hoàn thành

| Phần việc | Kết quả và nguồn |
| --- | --- |
| Mốc chung | Git remote `main` tại `1c2e0463696925bdf0f5b254ed81725f5cea5eb6` khi kiểm tra |
| Review #128 | Head `49af414fdf61751eca3bdf609e0468bb39d6ed76`, 5 file thay đổi; không phát hiện điểm chặn trong phạm vi code/docs đã đọc |
| `db:check` | Thêm `current_user AS role` vào SELECT; giữ status/database/version; dùng pool từ `backend/config/db`; không seed/migrate/ghi dữ liệu |
| Backend tests | Tự chạy tại head #128: **202 pass, 0 fail, 0 skip**, Node 24.19.0/PostgreSQL 14.24 local; không phải CI hay Neon |
| Test cấu hình/pool | Chạy riêng 6/6 test hiện có đạt; 6 test này cũng nằm trong bộ 202, không cộng thành 208 |
| Probe CLI | Root/backend cwd trả đúng role LOGIN không có cờ quản trị; shell ưu tiên hơn backend/.env; role test có default read-only; login không tồn tại trả exit 1, không in credentials |
| Digest evidence Quân | SHA-256 `check-db.js` khớp trường `checkDbSha256` trong JSON của #128; không suy từ digest thành xác nhận toàn bộ CI |
| Công cụ runtime | [verify-sprint5-runtime.cjs](../scripts/verify-sprint5-runtime.cjs): SELECT qua cấu hình backend trong transaction REPEATABLE READ READ ONLY, kiểm tra role/quyền/ownership/baseline và tạo fingerprint |
| Fixture | Đã đối chiếu IDs baseline/#124/#125 và JSON gốc của An; sửa ID student chép sai từ ảnh, bổ sung module/lesson/asset/attempt IDs; Tài chưa có báo cáo |

Bằng chứng của lượt kiểm tra này:
[verification.json](evidence/sprint5-tu-followup-20261021/verification.json),
[backend tests](evidence/sprint5-tu-followup-20261021/backend-tests.txt),
[6 config/pool tests](evidence/sprint5-tu-followup-20261021/config-tests.txt),
[CLI probes](evidence/sprint5-tu-followup-20261021/db-check-probes.json),
[helper validation](evidence/sprint5-tu-followup-20261021/runtime-helper-validation.json),
[local baseline](evidence/sprint5-tu-followup-20261021/runtime-snapshot-local.json),
[local schema](evidence/sprint5-tu-followup-20261021/local-schema.json).

Kết quả kiểm tra helper gồm: before/after không đổi fingerprint; phát hiện dữ liệu
baseline đổi; dừng nếu nhầm role; phát hiện ownership; không in URL khi cấu hình
sai. Mọi seed, grant và thay đổi dùng để đối chứng chỉ nằm trong DB local mới tạo
riêng cho lượt review. Không dùng Neon chung.

## 2. Cách An/Tài cung cấp kết quả qua cấu hình backend

Điều kiện: dùng code có cấu hình đã merge vào mốc chung nêu trên; đã `npm ci`
trong backend; private `backend/.env` chứa URL runtime/TLS đã bàn giao.
Lưu script vào `scripts/verify-sprint5-runtime.cjs` trong đúng repository đang chạy.
Chạy từ terminal có cùng môi trường với backend; shell DATABASE_URL được ưu tiên
hơn `.env`. Sau thay đổi cấu hình, khởi động lại backend và ghi SHA thực tế.

Script dùng cùng module pool/config với backend trong **tiến trình CLI riêng**;
không tự chứng minh một backend đã khởi động ở terminal khác đang dùng cùng URL.
Cần đối chiếu môi trường khởi động backend và smoke `/health`/login riêng.

PowerShell, ví dụ An (Tài thay tên người chạy):

```powershell
Set-Location 'D:\Projects\edutrack-lms'
git rev-parse HEAD
node scripts/verify-sprint5-runtime.cjs --operator An --phase before
```

Nếu kết quả PASS, lưu JSON làm evidence. Nếu muốn lưu trực tiếp thành file:

```powershell
node scripts/verify-sprint5-runtime.cjs --operator An --phase before | Out-File -Encoding utf8 "$env:TEMP\s5-An-before.json"
if ($LASTEXITCODE -ne 0) { throw 'Runtime verification failed; inspect the JSON report.' }
```

Sau khi kiểm thử bằng fixture riêng, chạy lại với `--phase after`, lưu sang file
khác. So sánh `baseline.fingerprintSha256` và số liệu trước/sau trên cùng DB,
mốc code và phiên bản checker. Fingerprint không chứa thời điểm chạy; phạm vi là
các hàng thuộc baseline trên 13 bảng, với users chỉ id/email/role/status và
video_assets chỉ id/lesson_id/duration/status. Không bao gồm mật khẩu, token,
URL kết nối, URL video, dữ liệu ngoài baseline hoặc mọi trạng thái tài khoản.
Không gọi fingerprint này là chứng minh toàn bộ database không thay đổi.

PASS của script xác nhận danh tính/quyền khai báo và baseline tại thời điểm đọc;
chưa chứng minh DML qua API, transaction ghi, HTTP, đăng nhập hoặc Player đạt.
An/Tài bổ sung `/health`, login student/instructor và thao tác ghi trên fixture
riêng. Main tại `1c2e046` chưa in role trong `db:check`; phần đó nằm trong #128.

## 3. Baseline và fixture cần giữ

Baseline course: `1ad2af83-de44-5cd8-a5f0-63ec34066177`.
Nguồn tham chiếu: evidence #124 tại `b4c0369`, application `81ea926`;
không phải phép đo live mới của Tú.

- 5 học viên; 3 cặp student/quiz submitted, khác với tổng 4 submission đã nộp.
- averageScore 83,33; passRate 66,67%.
- Progress new/active/failed/passed/sticky: 0/0/50/100/100%.
- Sticky latest score 0, vẫn completed; giữ attempt active và outsider chưa enroll.

| Fixture lịch sử | Course ID | Quiz ID | Trạng thái nguồn |
| --- | --- | --- | --- |
| #124 Isolated submit | `578a4af8-42f5-4ffb-93f1-2d6c13fe88ec` | `669c3db6-956c-4f59-9595-0f2f99b5ff51` | 50 → 100 → 0; hết ba lượt; completed |
| #124 Editor playground | `1669375b-583c-5433-a434-a4e0dbb41845` | `a385ae6a-38d3-487f-8fb6-eccafa2eb51b` | Course draft, quiz mới published; emptyLessonId hiện đã có quiz |
| #125 Config smoke | `795e5d8c-02de-47cd-b6d5-8276a000c93f` | `da65ce70-707a-4bf5-8231-93455c458d8c` | Giữ riêng theo biên bản cấu hình #125 |

Danh sách IDs chi tiết có tại [bàn giao dữ liệu](SPRINT5_NEON_DATA_HANDOFF.md).
IDs mới của An đã được chép từ ảnh trong
[bản tiếp nhận](SPRINT5_AN_ACCEPTANCE_INTAKE_20261022.md#3-fixture-riêng-mới--ghi-nhận-ids-giữ-nguyên-để-review),
đã đối chiếu JSON gốc và sửa ID student; module/attempt IDs đã được bổ sung
trong [bản review](SPRINT5_AN_EVIDENCE_REVIEW_20261022.md).
Khi nhận tiếp evidence, ghi mỗi fixture theo mẫu:

| Người tạo | Thời gian + múi giờ | SHA thực tế | DB | Course/student/module/lesson/quiz/attempt IDs | Mục đích | Link evidence |
| --- | --- | --- | --- | --- | --- | --- |
| An | Before 00:15:28.308 / after CDN 00:41:23.604, 22/10/2026 UTC+07 | bae1560667f6001d898e219c8d8ebfd56fccdce4 | edutrack_integration | Xem bản review An | UI/Player/Quiz riêng | Gói tại 3043276: 41/41 checksum, 18 JSON/23 PNG đã review |
| Tài | Chờ | Chờ | edutrack_integration | Chờ IDs thực tế | UI/Player/Quiz/QA riêng | Chờ |

## 4. Nguồn seed và ngày chạy

- Nguồn seed đã bàn giao: `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9` (#120).
- Evidence #124 ghi nhận dữ liệu đã tồn tại trên Neon trong lượt 20/10/2026.
- Chưa có log gốc xác minh ngày/giờ thực thi seed Neon chính xác trong dữ liệu
  được cung cấp. Trạng thái ngày chạy: **chưa xác nhận**.
- Ngày 18–19/10 của các test local, ngày merge, ngày evidence và ngày ghi nhận
  tài liệu không được thay cho ngày seed Neon.
- Các timestamp `2026-10-17` trong fixture là dữ liệu mẫu được hardcode ở
  `scripts/lib/sprint5-demo-data.js`, không phải dấu thời gian thực thi seed.
- Không chạy lại seed/verify/migration chỉ để tìm ngày hoặc tái tạo log.

## 5. Issue #36 đã đối chiếu; việc còn chờ

Tú đã cung cấp đủ hai scenario về Migration 004 → 005 giữ lịch sử/CHECK điểm và
transaction submit/rollback. [Bản mapping AC #36](SPRINT5_ISSUE36_AC_REVIEW.md)
đối chiếu implementation hiện có trên main, các test migration/transaction và
hai regression bổ sung trong PR #129. Không còn chờ Tú gửi lại AC.

Local riêng: hai regression mới đạt; backend main + test mới đạt 204/204,
0 fail/0 skip. Lượt review #128 có 202 test riêng; không cộng hai lượt hoặc gọi
204 là CI của main. Có căn cứ cập nhật hoàn tất #36 trong phạm vi hai AC đã
cung cấp sau khi gắn evidence. GitHub API chưa truy cập được nên chưa đọc được
thảo luận mới/trạng thái đóng issue; không ghi là issue đã được đóng.

Các trạng thái còn chờ:

- Gói An đã review và baseline analytics/progress khớp trước/sau; còn ma trận
  quyền đầy đủ, video dùng chung và thử cấp biến trong runtime mới.
- Tài cung cấp kết quả độc lập, fixture IDs và QA còn thiếu.
- Log/ngày thực thi seed Neon chính xác, nếu còn lưu.
- Tú xác nhận đã cập nhật #36/#116; chờ chốt trạng thái theo quy trình nhóm.
- UI/Player độc lập và QA còn thiếu theo phân công của Quân/Tài.
- Tú đã approve #128 và mở #129 theo thông tin cung cấp; còn review/CI/merge và
  mốc code chung do Quân chốt. Chưa đăng comment/đóng issue từ cloud.
- Cập nhật #116 bằng [nội dung có thể sao chép](SPRINT5_TU_MESSAGES_20261022.md)
  và bổ sung kết quả thực tế khi có; không gửi credentials lên issue.

Giữ #116 mở. Các kết quả local và CI được báo từ nguồn khác không thay cho
xác minh Neon/An/Tài và không kết luận toàn bộ Sprint 5 đạt.
