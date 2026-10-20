# Sprint 5 — Seed demo Quiz / Progress / Dashboard

Baseline: `64dbdac36b1dd5131469ccc747f87c58000b4349` (backend #109 + backlog #110).
Owner: Tú; dữ liệu dùng chung cho An/Tài sau khi nhóm xác nhận DB và SHA.
Đây là seed local/test, không phải migration; không tự chạy trong deploy hoặc CI.

## Neon dùng chung — cập nhật tiếp nhận ngày 21/10/2026

Evidence PR #124 tại application SHA `81ea926` đã ghi nhận seed trên Neon,
course kiểm tra Isolated submit và quiz mới trong playground Editor.
Tú tiếp nhận IDs/trạng thái trong [bản bàn giao dữ liệu Neon](SPRINT5_NEON_DATA_HANDOFF.md).
Giữ nguyên các fixture để nhóm đối chiếu; không chạy lại các lệnh seed bên dưới
trên DB chung như một bước setup. Các hướng dẫn tạo dữ liệu ở đây dành cho
DB local/test mới đã được xác nhận, không phải thao tác reset dữ liệu tích hợp.
`emptyLessonId` của playground đã có quiz do UI tạo; tên trường seed không mô
tả trạng thái trống hiện tại trên Neon. #116 vẫn chờ xác minh UI/Player độc lập.

## File và phạm vi

- `scripts/seed-sprint5-demo.js`: CLI, guard môi trường, preflight schema, transaction và kiểm tra chạy lại.
- `scripts/lib/sprint5-demo-data.js`: dữ liệu/UUID cố định, namespace `edutrack/sprint5-demo/v1/`.
- `backend/tests/sprint5-demo-seed.test.js`: kiểm tra cấu trúc fixture, điểm và chỉ số mong đợi, cấu hình.
- `backend/tests/sprint5-demo-seed.integration.test.js`: kiểm thử PostgreSQL và service thật trong schema ngẫu nhiên.

Không sửa `seed-auth-users.js`; bộ tài khoản mới tách biệt để không ảnh hưởng fixture cũ.
Không thay đổi backend production, OpenAPI, workflow, package lock hoặc migrations.
Seed ghi SQL trực tiếp để tạo lịch sử minh họa; không phải bằng chứng Browser E2E hay test login HTTP.
Test tích hợp đối chiếu fixture bằng service Quiz/progress/dashboard thật.

## Điều kiện trước khi seed

1. Đúng mốc code đã thống nhất; backend đã `npm ci`.
2. DB local/test có migrations 001–005. Với DB có dữ liệu, kiểm tra schema/dữ liệu và chỉ áp dụng migrations còn thiếu. Không chạy lại 001 trên DB đã có bảng.
3. Xác nhận tên DB, host/port và người quản lý. Không lấy DB chung làm DB thử khi chưa thống nhất.
4. Có URL video HTTP(S) thật mà trình duyệt truy cập/phát được và thời lượng nguyên giây đã xác nhận với An/Tài. URL không chứa username/password, dài tối đa 500 ký tự. Không dùng URL giả trong test tự động làm video demo.
5. Cung cấp mật khẩu demo riêng >=12 ký tự, tối đa 72 byte UTF-8. Không commit mật khẩu; bàn giao qua kênh riêng. Không dùng mật khẩu tài khoản thật.

CLI chỉ đọc biến môi trường được chỉ định, không tự đọc `.env` và không fallback sang `DATABASE_URL`.
`SEED_EXPECTED_DATABASE` phải khớp `current_database()`; đây là guard tránh nhầm DB, không thay thế xác nhận môi trường.
Preflight kiểm tra các cột cần dùng, CHECK đã validate của 004/005 và unique active-attempt index. Không tự sửa schema.

## Dữ liệu ban đầu

8 tài khoản active, dùng chung mật khẩu demo do người chạy chọn:

| Email | Vai trò / tình huống |
|---|---|
| s5.demo.instructor@example.test | Instructor sở hữu course, xem analytics |
| s5.demo.admin@example.test | Admin |
| s5.demo.new@example.test | Student đã enroll, chưa có attempt hoặc progress bắt buộc |
| s5.demo.active@example.test | Student có attempt 1 đang làm; video optional đã hoàn tất |
| s5.demo.failed@example.test | Student đã xem hết video bắt buộc, quiz lần 1 đạt 50 điểm (trượt) |
| s5.demo.passed@example.test | Student đã xem hết video, quiz lần 1 đạt 100 |
| s5.demo.sticky@example.test | Student đã xem hết video, quiz lần 1 đạt 100, lần 2 đạt 0 |
| s5.demo.outsider@example.test | Student chưa enroll, dùng kiểm tra bị chặn khi Start |

Course tham chiếu published `[S5 DEMO v1] Quiz, progress & dashboard`, một module:
- Video bắt buộc, asset ready: URL/thời lượng từ cấu hình.
- Quiz bắt buộc, published, maxAttempts=3.
- Video optional, cùng URL/thời lượng, không tham gia mẫu số tiến độ.

Quiz có 2 câu, mỗi câu 1 điểm:
- Single: `2 + 2 = ?`; đáp án đúng `4`, đáp án sai `5`.
- Multiple: chọn tất cả số chẵn; đúng `{2,4}`, sai `3`. Thiếu một lựa chọn đúng được 0 điểm câu đó.
Dùng UUID trả về từ API, không dùng vị trí mảng; script cũng xuất courseId/quizId/videoLessonId.
Dữ liệu lịch sử dùng timestamp cố định 17/10/2026 để lần 2 đứng sau lần 1.

## Kết quả mong đợi ngay sau lần tạo đầu tiên

| Student | Required done/total | Course % | Enrollment | Latest quiz score | Ghi chú |
|---|---:|---:|---|---:|---|
| new | 0/2 | 0 | active | null | Progress từng lesson bắt buộc chưa có record |
| active | 0/2 | 0 | active | null | Start trả lại attempt 1; optional không tăng course % |
| failed | 1/2 | 50 | active | 50 | passed=false; chưa mở đáp án; còn 2 lượt |
| passed | 2/2 | 100 | completed | 100 | passed=true; mở đáp án |
| sticky | 2/2 | 100 | completed | 0 | Latest passed=false nhưng quiz vẫn completed; mở đáp án do từng đạt |

Analytics của instructor/admin cho course này:
- `totalStudents = 5`
- `submittedStudentQuizPairs = 3`
- `averageScore = 83.33` từ best scores 50,100,100.
- `passRate = 66.67` từ 2/3 cặp đã từng đạt.
- Outsider không enroll nên không nằm trong danh sách 5 students.

Endpoint dưới `/api/v1`, dùng token đúng tài khoản:
- `GET /courses/{courseId}`: courseProgress + progress từng lesson theo quyền.
- `GET /me/courses`: sticky có latestQuizResult.score=0, courseProgress.percent=100.
- `GET /courses/{courseId}/analytics`: bảng và chỉ số trên.
- `GET /quizzes/{quizId}/attempts`: kiểm tra lịch sử từng student.
- `POST /quizzes/{quizId}/attempts`: active nhận 200 + cùng attempt; outsider nhận 403.

Sau khi An/Tài thao tác thật, các số liệu có thể thay đổi. Không gọi seed để reset demo.

## Chạy seed bằng PowerShell (từ gốc repo)

Cài dependencies một lần: `npm --prefix .\backend ci`.
Ví dụ dưới đây chỉ dành cho DB local đã xác nhận ở 127.0.0.1:5432, user postgres.
Với DB chung, thay kết nối theo hướng dẫn của người quản lý, không giả định dùng local.

```powershell
$demoDbName = Read-Host 'Ten DB local/test da xac nhan'
$demoDbPassword = Read-Host 'Mat khau PostgreSQL local' -AsSecureString
$demoUserPassword = Read-Host 'Mat khau cho cac tai khoan demo (it nhat 12 ky tu)' -AsSecureString
$demoVideoUrl = Read-Host 'URL HTTP(S) video that'
$demoVideoDuration = Read-Host 'Thoi luong video thuc te (giay nguyen)'
try {
  $demoDbCredential = New-Object System.Management.Automation.PSCredential ('postgres', $demoDbPassword)
  $demoCredential = New-Object System.Management.Automation.PSCredential ('demo', $demoUserPassword)
  $demoEncodedPassword = [Uri]::EscapeDataString($demoDbCredential.GetNetworkCredential().Password)
  $demoEncodedDb = [Uri]::EscapeDataString($demoDbName)
  $env:SEED_DATABASE_URL = "postgresql://postgres:${demoEncodedPassword}@127.0.0.1:5432/${demoEncodedDb}"
  $env:SEED_EXPECTED_DATABASE = $demoDbName
  $env:SEED_DEMO_CONFIRM = 'local-test-only'
  $env:SEED_DEMO_PASSWORD = $demoCredential.GetNetworkCredential().Password
  $env:SEED_DEMO_VIDEO_URL = $demoVideoUrl
  $env:SEED_DEMO_VIDEO_DURATION = $demoVideoDuration
  node scripts/seed-sprint5-demo.js
  if ($LASTEXITCODE -ne 0) { throw 'Seed failed; xem ma loi, khong tu xoa/reset du lieu.' }
  node scripts/seed-sprint5-demo.js
  if ($LASTEXITCODE -ne 0) { throw 'Seed rerun failed.' }
  node scripts/seed-sprint5-demo.js --verify
  if ($LASTEXITCODE -ne 0) { throw 'Verify failed.' }
}
finally {
  'SEED_DATABASE_URL','SEED_EXPECTED_DATABASE','SEED_DEMO_CONFIRM','SEED_DEMO_PASSWORD','SEED_DEMO_VIDEO_URL','SEED_DEMO_VIDEO_DURATION' | ForEach-Object {
    Remove-Item "Env:$_" -ErrorAction SilentlyContinue
  }
  Remove-Variable demoDbPassword,demoUserPassword,demoDbCredential,demoCredential,demoEncodedPassword -ErrorAction SilentlyContinue
}
```

Chạy lại cùng cấu hình: `action=already-present-preserved`, không đổi password hoặc reset progress/attempts.
`--verify`: chỉ đọc, kiểm tra sự tồn tại/identity của bộ dữ liệu nền; không khẳng định dashboard vẫn bằng số ban đầu sau khi user thao tác.

## Idempotence và lỗi

Seed có advisory transaction lock để hai lần seed đồng thời không tạo hai bộ dữ liệu.
Lần đầu: tất cả INSERT trong một transaction; lỗi thì rollback. Không có DELETE/TRUNCATE hay ON CONFLICT ghi đè.
Lần sau: kiểm tra UUID, liên kết và định nghĩa tĩnh; giữ nguyên state hoạt động như password, enrollment, progress và attempt đã tiếp tục làm.

- `SEED_PARTIAL_DATA`: thiếu một phần fixture nền; dừng, phối hợp chủ DB kiểm tra. Không tự tạo lại lẫn vào dữ liệu cũ.
- `SEED_DATA_CONFLICT`: định nghĩa/identity tĩnh khác dự kiến (kể cả URL/thời lượng video khác); dừng, không ghi đè.
- `SEED_EMAIL_CONFLICT`: email demo thuộc bản ghi khác; dừng, không chiếm tài khoản.
- `SEED_WRONG_DATABASE`/`SEED_SCHEMA_INCOMPLETE`: sửa cấu hình hoặc chốt migrations với chủ DB.

Không có reset mode. Nếu cần demo mới từ đầu, dùng DB test mới hoặc thống nhất phương án dọn riêng với chủ DB.
Giữ nguyên UUID namespace v1 trong cùng môi trường; không thay đổi key tùy tiện.

## Kiểm thử trước khi mở PR

Test không cần DB, từ gốc repo:

```powershell
node --test backend/tests/sprint5-demo-seed.test.js
```

Test PostgreSQL dùng `QUIZ_TEST_DATABASE_URL` trỏ DB test riêng. Test tự tạo/dọn schema ngẫu nhiên, tự chạy 001–005 trong schema đó, không reset public.

```powershell
$dbPassword = Read-Host 'Mat khau PostgreSQL local' -AsSecureString
try {
  $dbCredential = New-Object System.Management.Automation.PSCredential ('postgres', $dbPassword)
  $encodedPassword = [Uri]::EscapeDataString($dbCredential.GetNetworkCredential().Password)
  $env:QUIZ_TEST_DATABASE_URL = "postgresql://postgres:${encodedPassword}@127.0.0.1:5432/edutrack_s5_test_review_7daddb0"
  node --test backend/tests/sprint5-demo-seed.test.js backend/tests/sprint5-demo-seed.integration.test.js
  if ($LASTEXITCODE -ne 0) { throw 'Seed tests failed.' }
}
finally {
  Remove-Item Env:QUIZ_TEST_DATABASE_URL -ErrorAction SilentlyContinue
  Remove-Variable dbPassword,dbCredential,encodedPassword -ErrorAction SilentlyContinue
}
```

Kỳ vọng nếu DB sẵn sàng: 12 tests pass, 0 fail, 0 skip (4 test độc lập + 1 parent tích hợp + 7 subtests).
Nếu thiếu URL, test tích hợp SKIP; không tính là pass.
Coverage: seed hai lần/đồng thời, không đổi dữ liệu ngoài demo, rollback khi lỗi giữa chừng, đăng nhập bằng hash qua password service, số liệu analytics/progress qua service thật, quyền outsider, giữ nguyên hoạt động Submit sau rerun và phát hiện fixture bị thay đổi/thiếu.

Trước bàn giao An/Tài: chạy seed thật với video thực, ghi SHA của PR seed, DB/phiên bản PG, log tạo/rerun/verify, IDs và ảnh API/dashboard. Giữ mật khẩu ngoài evidence.
CI và Browser E2E cần xác nhận riêng; test service không thay thế E2E hoặc kiểm chứng video phát được.

## Bổ sung Quiz Editor sau PR #117

Bản bổ sung dựa trên main `8ddda41`, trước lần seed Neon đầu tiên.
CLI xuất thêm object `editor` với courseId, moduleId, emptyLessonId,
draftLessonId và draftQuizId. Tám tài khoản cũ giữ nguyên.

Course riêng `[S5 DEMO v1] Quiz Editor playground` thuộc instructor demo,
status draft, không có enrollment hoặc attempt ban đầu. Hai lesson quiz optional:

- `editor.emptyLessonId`: chưa có quiz, dùng tạo quiz qua API.
- `editor.draftLessonId`: có `editor.draftQuizId`, status draft, chưa có câu hỏi
  hoặc attempt. Publish ngay phải báo `400 INVALID_QUIZ`; thêm câu hỏi hợp lệ rồi publish.

Đăng nhập instructor demo hoặc admin; các route sau có prefix `/api/v1`:

1. `POST /lessons/{editor.emptyLessonId}/quiz`: tạo draft, nhận 201, lưu ID trả về.
2. `GET /quizzes/{editor.draftQuizId}`: đọc draft rỗng, nhận 200.
3. `PUT /quizzes/{quizId}`: sửa đề, nhận 200, trạng thái draft.
4. `POST /quizzes/{quizId}/publish`: nhận 200, trạng thái published sau khi có câu hỏi hợp lệ.

Body mẫu cho POST/PUT:

```json
{
  "title": "Quiz Editor demo",
  "maxAttempts": 3,
  "questions": [{
    "text": "1 + 1 = ?",
    "type": "single",
    "points": 1,
    "options": [
      {"text": "2", "isCorrect": true},
      {"text": "3", "isCorrect": false}
    ]
  }]
}
```

Course vẫn draft sau khi publish quiz; đây là fixture authoring, không phải luồng
student làm bài. Course tham chiếu cũ vẫn có 5 students, averageScore 83.33,
passRate 66.67 và tiến độ 0/0/50/100/100. Danh sách course của instructor có thêm
course playground; không dùng tổng số course toàn instructor làm chỉ số bất biến.

Chạy lại/--verify giữ nguyên tên, status, maxAttempts, questions/options do editor
thay đổi, cũng như quiz mới tạo trên emptyLessonId. Chỉ kiểm tra ID và liên kết
cha/owner/type cố định cho các dòng playground. Không seed câu hỏi/option cố định
cho draft vì service update thay toàn bộ câu hỏi. Xóa một dòng nền vẫn báo thiếu,
không tự phục hồi; chuyển lesson type/parent hoặc owner vẫn báo conflict.

Nếu DB đã seed bản cũ `94ba6b1`, bản bổ sung sẽ báo SEED_PARTIAL_DATA thay vì tự
nâng cấp một phần. Không xóa/reset DB chung để khắc phục. Phối hợp chủ DB lập
phương án bổ sung riêng. Ở thời điểm viết bản bổ sung trước PR #120, Neon chưa
seed nên dùng bản mới cho lần đầu. Trạng thái hiện tại xem bản bàn giao ở đầu tài liệu.

Bàn giao: seed -> seed lần hai -> --verify, lưu ba kết quả và SHA thực tế.
Chạy test tự động chỉ trên DB riêng, không trên Neon tích hợp.
