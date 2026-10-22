# Tú — Ghi nhận và bảo toàn dữ liệu Neon sau PR #124

Ngày ghi nhận: **21/10/2026 (giờ Việt Nam)**. Owner dữ liệu: **Phạm Văn Tú (M3)**.
Liên quan [#116](https://github.com/edutrack-lms/edutrack-lms/issues/116) và
[PR #124](https://github.com/edutrack-lms/edutrack-lms/pull/124).

**Bổ sung 22/10/2026:** đã tiếp nhận ảnh báo cáo nghiệm thu của An, gồm baseline
trước/sau và fixture riêng `[AN-NEON-20261022]`. IDs/trạng thái mới được ghi ở
[bản tiếp nhận An](SPRINT5_AN_ACCEPTANCE_INTAKE_20261022.md). Đã review gói tại
3043276: 41/41 checksum khớp, 18 JSON/23 PNG đã đọc/xem; xem
[review và IDs đúng theo JSON](SPRINT5_AN_EVIDENCE_REVIEW_20261022.md).
Các mục dưới giữ nguyên bằng chứng lịch sử #124/#125.

Phần việc lần này là tiếp nhận danh sách dữ liệu đã thay đổi để nhóm tiếp tục
đối chiếu. **Không thực hiện ghi dữ liệu, seed, migration hoặc reset trên Neon.**
Trạng thái dưới đây được ghi nhận từ evidence của Quân, chưa phải lượt xác minh
database trực tiếp của Tú trong môi trường cloud này.

## 1. Mốc đối chiếu và nguồn bằng chứng

| Hạng mục | Mốc |
| --- | --- |
| Application SHA | `81ea926ae84fdf2a06b1d6c74901c84cc5b81415` |
| Seed SHA (#120) | `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9` |
| Evidence SHA của PR #124 | `b4c0369e31b3fee2847b2cee5815b0c4d3e655f1` |
| Neon | Project `edutrack-lms-integration` / `floral-sea-81928463`, Singapore |
| Branch / database | `production` / `edutrack_integration` (tích hợp/demo dùng chung) |
| Môi trường evidence #124 | Máy Quân, PostgreSQL 17.11, backend local qua WSS/TLS tạm |

Nguồn được ghim theo commit để việc cập nhật PR sau này không đổi bản ghi này:

- [Biên bản tích hợp và thay đổi dữ liệu](https://github.com/edutrack-lms/edutrack-lms/blob/b4c0369e31b3fee2847b2cee5815b0c4d3e655f1/docs/sprint5-integration-verification-20261020.md).
- [IDs của fixture riêng](https://github.com/edutrack-lms/edutrack-lms/blob/b4c0369e31b3fee2847b2cee5815b0c4d3e655f1/docs/evidence/sprint5-neon-20261020/isolated-fixture.json).
- [Kết quả HTTP sau ba lượt nộp và đối chiếu baseline](https://github.com/edutrack-lms/edutrack-lms/blob/b4c0369e31b3fee2847b2cee5815b0c4d3e655f1/docs/evidence/sprint5-neon-20261020/isolated-postchecks.json).
- [35 kiểm tra tài khoản/demo/Editor](https://github.com/edutrack-lms/edutrack-lms/blob/b4c0369e31b3fee2847b2cee5815b0c4d3e655f1/docs/evidence/sprint5-neon-20261020/authenticated-api.json).
- [Manifest SHA-256](https://github.com/edutrack-lms/edutrack-lms/blob/b4c0369e31b3fee2847b2cee5815b0c4d3e655f1/docs/evidence/sprint5-neon-20261020/manifest.json).

Đã đối chiếu đủ **38/38 file** với kích thước và SHA-256 trong manifest; hai
JSON có **35 + 8 = 43** kiểm tra HTTP được ghi nhận đạt, khớp summary. Đây là
kiểm tra tính nhất quán của gói evidence, không phải chạy lại 43 request hay CI.
[Bản ghi kiểm tra của lượt bàn giao](evidence/sprint5-tu-handoff-20261021/verification.json).

Đã chạy lại bộ test seed hiện có trên PostgreSQL **14.24 local/Docker**, DB
`edutrack_lms_test` (schema ngẫu nhiên riêng), Node.js **24.19.0**:
**12 passed, 0 failed, 0 skipped**. Test kiểm tra rerun/verify giữ nguyên dữ
liệu và thay đổi Editor, rollback và baseline analytics. Đây là kết quả local
của mã seed tại SHA `81ea926`, không phải kiểm chứng dữ liệu đang có trên Neon.

## 2. Course riêng — giữ nguyên để đối chiếu Submit/Result/History

| Dữ liệu | Giá trị đã tiếp nhận |
| --- | --- |
| Tên course | `[S5 VERIFY 2026-10-20] Isolated submit` |
| courseId | `578a4af8-42f5-4ffb-93f1-2d6c13fe88ec` |
| moduleId | `22355851-b683-4dbb-a45f-8abb64529f35` |
| lessonId | `b7b684ac-218c-4794-8bf9-a94b1a25f46c` |
| quizId | `669c3db6-956c-4f59-9595-0f2f99b5ff51` |
| Student | `s5.verify.20261020@example.test` |
| studentId | `bf83eb5a-bc69-46a1-a5e8-0e7a7fa83c83` |
| Bài nộp lượt 3 được ghi trong postchecks | `55ec0ff2-92dc-495b-b2a3-99c5c8192faf` |

Course/quiz published; có **1 enrollment completed**, **3 lượt submitted** theo
thứ tự lần 1 → 3: **50 → 100 → 0** (History trả mới nhất trước: 0, 100, 50).
Course có 1 bài bắt buộc đã hoàn thành; progress giữ **100%**, latest score **0**.
Analytics của course riêng: `totalStudents=1`, `submittedStudentQuizPairs=1`,
`averageScore=100`, `passRate=100` vì dùng best score.

Theo postchecks: nộp lại cùng đáp án rỗng trả 200 và giữ kết quả/thời điểm cũ;
đổi đáp án trả `409 SUBMISSION_LOCKED`; Start lượt 4 trả
`403 ATTEMPTS_EXHAUSTED`. Đây là trạng thái đối chiếu, không cần gửi lại request
ghi để tiếp nhận dữ liệu. Không tự đặt ID cho lượt 1/2 khi evidence không cung cấp.

Các route dùng với backend/frontend của người đang kiểm tra:

- UI: `/courses/578a4af8-42f5-4ffb-93f1-2d6c13fe88ec`; `/student/dashboard`;
  `/instructor/dashboard` và chọn đúng course.
- API student: `GET /api/v1/quizzes/669c3db6-956c-4f59-9595-0f2f99b5ff51/attempts`,
  `GET /api/v1/me/courses`, `GET /api/v1/submissions/{submissionId}` lấy ID từ History.
- API owner/admin: `GET /api/v1/courses/578a4af8-42f5-4ffb-93f1-2d6c13fe88ec/analytics`.

Không xóa course/student/attempt/enrollment, đổi mật khẩu, mở thêm lượt hoặc sửa
đáp án/điểm/progress để đưa fixture về trạng thái ban đầu. Tài khoản này thuộc
evidence kiểm tra riêng, không phải tài khoản mới để tiếp tục nộp bài.

## 3. Quiz mới trong playground Editor

| Dữ liệu | Giá trị |
| --- | --- |
| Course | `[S5 DEMO v1] Quiz Editor playground` |
| courseId | `1669375b-583c-5433-a434-a4e0dbb41845` |
| moduleId | `282a4aa2-5c6d-552f-a2e8-5851c76361dd` |
| Lesson đã tạo quiz (`emptyLessonId` trong seed) | `6bf397c0-d920-5035-ac08-61d4a20334c9` |
| **Quiz mới do UI tạo** | **`a385ae6a-38d3-487f-8fb6-eccafa2eb51b`** |
| Tiêu đề quiz mới | `[S5 VERIFY 2026-10-20] Quiz Editor` |
| Trạng thái sau kiểm tra | Quiz published, 2 câu single/multiple, maxAttempts=3; course vẫn draft |
| Lesson draft có sẵn từ seed | `0cffc36f-ed6c-5dcc-a6c5-c7cf0ae66ad9` |
| Quiz draft có sẵn từ seed (`draftQuizId`) | `904b23e6-72ca-5bbb-acd3-25513a9c0ad8` |

`emptyLessonId` là tên trường của fixture gốc; **lesson đó hiện đã có quiz**.
Quiz mới không phải `draftQuizId` có sẵn. Evidence ghi nhận playground chưa có
enrollment/attempt mới và reload vẫn giữ nội dung đã publish.
[Snapshot Editor sau reload](https://github.com/edutrack-lms/edutrack-lms/blob/b4c0369e31b3fee2847b2cee5815b0c4d3e655f1/docs/evidence/sprint5-neon-20261020/editor-reload.md).

Route UI: `/instructor/courses/1669375b-583c-5433-a434-a4e0dbb41845/edit`.
Owner/admin đọc bằng `GET /api/v1/quizzes/a385ae6a-38d3-487f-8fb6-eccafa2eb51b`.
Giữ nguyên course draft và quiz mới đã published; không tạo quiz lần nữa trên
lesson đã dùng, lưu đè đề, publish course hoặc xóa để khôi phục chữ “empty”.

## 4. Baseline demo chính được giữ riêng

Course `[S5 DEMO v1] Quiz, progress & dashboard`:

| Loại ID | Giá trị |
| --- | --- |
| courseId | `1ad2af83-de44-5cd8-a5f0-63ec34066177` |
| quizId | `83aabc33-ad0f-51fb-a39b-0f4806f93f12` |
| Video bắt buộc | `71fc885f-5a86-5b4c-ad85-bae8c8b64848` |
| Attempt active cần giữ | `8d913cac-d6b8-525e-a12f-9931821c85b1` |

IDs được đối chiếu với `scripts/lib/sprint5-demo-data.js`, snapshot UI và JSON
HTTP của #124. Có 8 tài khoản `s5.demo.{instructor,admin,new,active,failed,passed,sticky,outsider}@example.test`.

| Student demo | Course progress | Latest score | Trạng thái cần giữ |
| --- | --- | --- | --- |
| new | 0% | null | Chưa có attempt |
| active | 0% | null | Attempt 1 đang làm; video optional đã hoàn thành |
| failed | 50% | 50 | Chưa đạt, chưa mở đáp án |
| passed | 100% | 100 | Completed |
| sticky | 100% | 0 | Từng đạt 100, lần sau 0; vẫn completed và mở đáp án |
| outsider | Không enroll | Không có | Không thêm enrollment |

Analytics baseline sau lượt kiểm tra của Quân vẫn: **5 học viên, 3 cặp đã nộp,
averageScore 83,33; passRate 66,67%**. Ba cặp đã nộp không phải tổng số attempt;
baseline có 4 bài submitted và 1 attempt active. Không gộp course riêng hoặc
playground vào số liệu course chính.

Chỉ đọc để đối chiếu. Phát/pause/seek video dưới tài khoản student có thể tự ghi
progress; bấm Start có thể tạo attempt. Vì vậy An/Tài cần fixture Player/quiz
riêng cho thao tác ghi, phối hợp Tú ghi lại IDs trước khi dùng; không lấy tám
tài khoản baseline hoặc course Isolated submit đã hết lượt làm bộ reset/test.

Seed hỗ trợ giữ hoạt động và quiz mới của Editor khi chạy lại, nhưng `--verify`
chỉ kiểm tra identity nền, không chứng minh đầy đủ baseline/metrics không đổi.
Không cần chạy lại seed/`--verify` hay migration để ghi nhận evidence này.

## 5. Hai tài liệu cấu hình đính kèm

Đã đọc `neon-config-verification-20261020.md` và `neon-local-setup.md` được cung
cấp trong yêu cầu. Hướng dẫn cấu hình nói đến nhánh `codex/neon-database-config`,
`npm start`, `db:check` và Neon WebSocket Pool chính thức. Main `81ea926` hiện
chưa có các script/driver đó; việc áp dụng cấu hình lâu dài thuộc phần Quân
đang xử lý. Không coi hướng dẫn của nhánh cấu hình là tính năng đã có trên main.

Tài liệu kiểm chứng cấu hình còn ghi một fixture khác, cũng cần giữ riêng:

| Dữ liệu kiểm tra cấu hình | Giá trị do tài liệu đính kèm cung cấp |
| --- | --- |
| courseId | `795e5d8c-02de-47cd-b6d5-8276a000c93f` |
| quizId | `da65ce70-707a-4bf5-8231-93455c458d8c` |
| lessonId | `5868a924-d083-4e67-82df-35823b8cfab1` |
| Instructor / student | `config-69ddef10c7@example.test` / `config-student-69ddef10c7@example.test` |

Chưa truy vấn trực tiếp fixture này. Không gộp **30 kiểm tra HTTP cấu hình**,
**202 backend tests local** trong tài liệu đính kèm với **43 HTTP checks** của
#124 hoặc số test CI. Mật khẩu ngẫu nhiên tài khoản kiểm tra cấu hình chỉ được
tài liệu nói là giữ trong bộ nhớ; không giả định dùng chung mật khẩu seed.

## 6. Bàn giao và phần còn chờ

- **Tú:** đã ghi nhận IDs, trạng thái sau kiểm tra, nguồn evidence và nguyên tắc
  giữ dữ liệu ở trên; không sửa schema/seed hay dữ liệu Neon trong lượt này.
  Nếu cần thay đổi fixture chung, đối chiếu trạng thái trước/sau và ghi riêng
  course/student/quiz/attempt IDs, SHA, môi trường, thời gian và evidence.
- **An/Tài:** xác minh độc lập UI trên SHA đã thống nhất, ưu tiên video/Player
  trên Neon (phát, lưu/khôi phục vị trí, 90%, pause, mất mạng/retry), rồi
  Quiz/Result/History và dashboard; cập nhật evidence tại #116.
- **Quân:** hoàn tất cách chạy backend kết nối Neon lâu dài; localhost trên
  máy Quân không phải URL dùng trực tiếp từ máy các thành viên khác.
- **Linh:** quyết định trạng thái backlog theo evidence và phần còn chờ.

**#116 tiếp tục mở.** Bản ghi này không kết luận toàn bộ Sprint 5 đạt, không
thay thế nghiệm thu Player và không đóng issue. GitHub API của cloud hiện trả
`Forbidden`; đã lấy PR #124 bằng Git nhưng chưa đọc được thảo luận #116 hoặc
đăng cập nhật lên issue. Không có `DATABASE_URL` Neon được cấp cho lượt này;
kết quả ở đây là tiếp nhận/đối chiếu tài liệu, không phải kiểm tra live Neon mới.

Nội dung Tú có thể dùng để cập nhật #116 sau khi tài liệu được review:

> Tú đã tiếp nhận fixture Isolated submit (course `578a4af8-42f5-4ffb-93f1-2d6c13fe88ec`,
> student `s5.verify.20261020@example.test`, quiz `669c3db6-956c-4f59-9595-0f2f99b5ff51`)
> với ba lượt 50 → 100 → 0 và enrollment completed. Đã ghi nhận quiz Editor mới
> `a385ae6a-38d3-487f-8fb6-eccafa2eb51b`; course playground vẫn draft.
> Giữ nguyên các fixture và baseline demo chính. Nguồn là PR #124 tại
> `b4c0369`, application SHA `81ea926`; đã đối chiếu manifest 38/38 file và
> summary 35+8 HTTP checks, chưa chạy lại trên Neon. An/Tài tiếp tục xác minh
> Player/UI và thêm evidence; #116 vẫn mở. Chi tiết: `docs/SPRINT5_NEON_DATA_HANDOFF.md`.
