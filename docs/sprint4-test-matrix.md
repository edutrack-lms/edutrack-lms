# Sprint 4 — Test Matrix (QA-VIDEO-01)

> Owner: Nguyễn Hữu Tài (M4) · Branch: `feature/QA-VIDEO-01-video-progress-tests` · Cập nhật sau review PR #103 (head `e1d32cf`).
> Nguồn: contract #89 (`docs/openapi-spec.yaml`) + hành vi đã xác nhận trong code/comment PR #100 (`progress.service.js`, `progress.routes.js`, commit `05112b1` làm rõ tài liệu percent).
> Chỉ `PASS-CI` kèm commit SHA mới là evidence nghiệm thu.

## 1. Quy ước trạng thái

| Ký hiệu | Ý nghĩa |
|---|---|
| **ĐÃ CÓ** | Đã viết test, file ghi trong cột "File". Kết quả local ghi ở mục 10. |
| **TODO** | Chưa viết: thiếu fixture, seed hoặc dependency. Không phải chờ quyết định. |
| **CHỜ XÁC NHẬN** | Hành vi đã có trong code nhưng chưa có xác nhận chính thức từ owner. Test đã viết theo code, ghi chú cần xác nhận. |
| **PASS-LOCAL** | Pass trên máy cá nhân. Không phải evidence. |
| **PASS-CI** | Pass trong CI trên commit SHA cụ thể. Duy nhất được tính nghiệm thu. |

Files: `progress.api.spec.js` (PA), `progress.edge.api.spec.js` (PE), `progress.course-detail.api.spec.js` (PC).

## 2. Quy tắc cốt lõi

- `POST /api/v1/lessons/{lessonId}/progress`, body `{ "watchedSeconds": <integer> }`. Duration lấy từ `video_assets.duration`. Không có `totalSeconds`.
- Response: `{ percent, completed, lastPosition }`. **Không có `lessonId`**: đây là path parameter (đã xác nhận với Quân). Kiểm ghi đúng lesson bằng DB theo `(student_id, lesson_id)`.
- `percent` = làm tròn 2 chữ số thập phân, JSON number (100/600 → 16.67; 539/600 → 89.83). Đã xác nhận với Quân.
- `completed` = `watchedSeconds * 100 >= duration * 90` (so sánh nguyên, trên tỷ lệ thô). **Không suy completed từ percent đã làm tròn.** Ví dụ: 89999/100000 → percent 90, completed false.
- `percent` không giảm · `completed` sticky · `lastPosition` = lần xử lý gần nhất (có thể giảm).
- Lỗi: 401 token · 403 sai role / chưa enroll hợp lệ · 400 payload sai · 400 `INVALID_PROGRESS` (payload sai kiểu/giá trị; vượt duration; video chưa `ready`; lesson không phải `video`) · 404 lesson không tồn tại hoặc course chưa `published`. Chuẩn lỗi `{ code, message, requestId }`.
- Course Detail: student `active`/`completed` nhận `progress: { percent, completed, lastPosition }`. Chưa có record → `progress: null`. Record 0 là object `{ percent: 0, completed: false, lastPosition: 0 }`, **khác null**.

Bảng chuẩn video 600s (đã có trong PA/PE):

| watchedSeconds | percent | completed |
|---|---|---|
| 538 | 89.67 | false |
| 539 | 89.83 | false |
| 540 | 90 | true |
| 541 | 90.17 | true |
| 552 | 92 | true |
| 600 | 100 | true |
| 601 | — | 400 `INVALID_PROGRESS` |

## 3. VideoAsset (PR #98)

| ID | Case | Kỳ vọng | Trạng thái |
|---|---|---|---|
| VA-01 | Owner tạo lesson video kèm `storageUrl`, `duration=600` | 2xx; 1 row `video_assets`, `status=processing` | TODO |
| VA-02 | Admin tạo/sửa | 2xx | TODO |
| VA-03 | Instructor không sở hữu PATCH | 403; DB không đổi | TODO |
| VA-04 | Student POST/PATCH | 403 | TODO |
| VA-05 | Không token / sai / hết hạn | 401 | TODO |
| VA-06 | Thiếu `storageUrl` khi `type=video` | 400; không tạo lesson lẻ | CHỜ XÁC NHẬN (Q10) |
| VA-07 | `duration` ≤0, âm, thập phân, chuỗi, null | 400; DB không đổi | CHỜ XÁC NHẬN (Q10) |
| VA-08 | PATCH lần 2 cùng lesson | Vẫn 1 row, giá trị mới | TODO |
| VA-09 | `processing → ready` / `failed` | Theo cơ chế backend (Q9) | CHỜ XÁC NHẬN (Q9) |
| VA-10 | Client gửi `status=ready` khi tạo | Bỏ qua hoặc 400; status không đổi | CHỜ XÁC NHẬN (Q9) |
| VA-11 | Rollback khi lỗi giữa chừng | Không lesson/asset mồ côi | TODO |
| VA-12 | Lesson/module không tồn tại | 404 | TODO |
| VA-13 | `type=quiz` kèm `storageUrl`/`duration` | Bỏ qua hoặc 400; không tạo asset | CHỜ XÁC NHẬN |
| VA-14 | Course `draft`: owner vẫn tạo được | 2xx | TODO |
| VA-15 | 2 PATCH đồng thời cùng lesson | 1 row, không lỗi unique | TODO |

## 4. Progress API (#92)

| ID | Case | Kỳ vọng | Trạng thái | File |
|---|---|---|---|---|
| PG-01 | 538 / 539 / 540 / 541 / 600 (duration 600) | completed false/false/true/true/true; percent 89.67/89.83/90/90.17/100 | ĐÃ CÓ | PA |
| PG-02 | 552 rồi 60 | `{92, true, 60}` | ĐÃ CÓ | PA |
| PG-03 | 300 → 100 | `{50, false, 300}` rồi `{50, false, 100}` (percent giữ đúng 50) | ĐÃ CÓ | PA |
| PG-04 | Gửi 200 hai lần: giống nhau (đã có record) | Cùng body; xem PG-24 | ĐÃ CÓ | PA |
| PG-05 | Shape response đúng kiểu; 1 row đúng `last_position` | Đúng kiểu | ĐÃ CÓ | PA |
| PG-06 | Sticky: đã completed, gửi 100 | completed true, percent không giảm | TODO | — |
| PG-07 | Student chưa enroll | 403; không ghi row | ĐÃ CÓ | PA |
| PG-08 | Instructor owner | 403 | ĐÃ CÓ | PA |
| PG-09 | Admin | 403 | ĐÃ CÓ | PA |
| PG-10 | Không token / token sai | 401 | ĐÃ CÓ | PA |
| PG-11a–e | Số âm / thập phân / chữ / thiếu field / null | 400 `INVALID_PROGRESS`; không ghi row | ĐÃ CÓ | PA |
| PG-11f | Chuỗi số `"100"` | 400 `INVALID_PROGRESS`; không ghi row (theo yêu cầu Quân) | ĐÃ CÓ | PA |
| PG-11g | Body là mảng; số > 2147483647 | 400 `INVALID_PROGRESS`; không ghi row | ĐÃ CÓ | PE |
| PG-12 | 601 | 400 `INVALID_PROGRESS`; không ghi row | ĐÃ CÓ | PA |
| PG-12b | 0 | 200 `{0, false, 0}` | ĐÃ CÓ | PE |
| PG-12c | Gửi thừa `totalSeconds` / `studentId` | Bị bỏ qua, 200 | ĐÃ GIẢI (Quân, Q1) | PE |
| PG-13 | lessonId không tồn tại (UUID hợp lệ) | 404 | ĐÃ CÓ | PA |
| PG-13b | lessonId sai định dạng | 400 | ĐÃ CÓ | PA |
| PG-14 | 5 request đồng thời cùng student–lesson | 200 hết; 1 row; percent = max (92); completed true | ĐÃ CÓ (theo code, Q15 đã giải) | PE |
| PG-15 | Video `processing` / `failed` | 400 `INVALID_PROGRESS`; không ghi row | ĐÃ CÓ (Q2 đã giải) | PE |
| PG-16 | Lesson type `quiz` | 400 `INVALID_PROGRESS` | ĐÃ CÓ (Q12 đã giải) | PE |
| PG-17 | Enrollment `dropped` | 403; không ghi row | ĐÃ CÓ | PE |
| PG-18 | Course `draft` | 404; không ghi row | ĐÃ CÓ | PE |
| PG-19 | SEC-03: A và B độc lập (xem PC) | Xem CD-06 | ĐÃ CÓ | PC |
| PG-20 | Duration 100 / 1000 / 7 / 11 / 333 | Boundary đúng theo `watched*100 >= duration*90` | TODO (tham số hóa seed; lưu ý check constraint #102) | — |
| PG-21 | Duration 100000: 89999 / 90000 | percent 90; completed false / true | ĐÃ CÓ (PE), PASS-CI run `38115286912` | PE |
| PG-22 | Rollback giữa chừng khi upsert | Không có row nửa vời | TODO | — |
| PG-23 | Student enroll khóa A, lesson thuộc khóa B | 403 | TODO (seed course thứ 2) | — |
| PG-24 | Idempotent: 200 gửi 2 lần (đổi nhãn: xem lưu ý) | Cùng body, 1 row | ĐÃ CÓ | PA |
| PG-25 | Làm tròn percent: 539 → 89.83, 100/600 → 16.67 | Đúng kiểu 2 chữ số | ĐÃ CÓ | PA, PE |
| PG-26 | Rate: 10 request / 10 giây | Không lỗi 5xx | TODO | — |

Lưu ý về nhãn: PG-24 là idempotent theo nhãn trong `progress.api.spec.js`; PG-04 trong bảng này là test gửi 200 hai lần (cùng nội dung). Cần đồng bộ nhãn trong spec khi merge. PG-25 là làm tròn percent (khớp code); test rate chuyển sang PG-26.

## 5. Course Detail (#91, #93)

| ID | Case | Kỳ vọng | Trạng thái | File |
|---|---|---|---|---|
| CD-01 | Video `ready`, student enrolled | Có metadata video (url, duration) | TODO (đối chiếu #91) | — |
| CD-02 | Video `processing` / `failed` | `videoAsset` không lộ URL; `videoStatus` đúng trạng thái | TODO (seed 3 trạng thái) | — |
| CD-03 | Có `contentUrl` và `video_assets` | Video dùng `storageUrl` (`videoAsset`), không dùng `contentUrl` | TODO | — |
| CD-04 | Chưa enroll | Chỉ outline; không URL video, không progress | TODO (đối chiếu #91) | — |
| CD-05 | Student enrolled, POST rồi GET | `progress` khớp `{percent, completed, lastPosition}` | ĐÃ CÓ | PC |
| CD-06 | Student A / B | Mỗi người chỉ thấy progress của mình; giả mạo `studentId` không có tác dụng | ĐÃ CÓ | PC |
| CD-07 | Owner / Admin / khách / student chưa enroll | `progress` là null (đã xác nhận với Quân) | ĐÃ CÓ | PC |
| CD-08 | Enrolled, chưa có record | `progress: null` | ĐÃ CÓ | PC |
| CD-09 | Enrolled, đã POST 0 | `progress` là object `{0, false, 0}`, khác null | ĐÃ CÓ | PC |
| CD-10 | GET read-only | Không tạo row, không đổi timestamp | ĐÃ CÓ | PC |
| CD-11 | Course `draft` | Student không thấy; owner/admin thấy | TODO (seed draft) | — |
| CD-12 | Lesson quiz | Không có field video; progress null | TODO | — |
| CD-13 | Nhiều lesson, trạng thái hỗn hợp | Mỗi lesson đúng trạng thái | TODO | — |
| CD-14 | Course lớn | Không N+1; P95 < 500ms (NFR-01) | Có thể để Sprint 8 | — |
| CD-15 | Token sai trên Course Detail | 401 (đã xác nhận với Quân). Token hết hạn: chưa test | ĐÃ CÓ (token sai); TODO (token hết hạn) | PC |
Lưu ý khi review #101: `COURSE_PROGRESS.md` ghi `progress: null` cho owner/admin, còn #89 ghi "không có field progress". Test đã chốt theo xác nhận của Quân: `progress` là `null`, không chấp nhận thiếu field.

## 6. E2E Playwright (ngoài phạm vi PR này)

| ID | Luồng | Trạng thái |
|---|---|---|
| E2E-01 | Login → enroll → mở course → phát → +10s → reload → resume | TODO (FE của An) |
| E2E-02 | Chưa enroll: không lộ URL video trong network | TODO |
| E2E-03 | Video `processing`: UI báo đang xử lý | TODO |
| E2E-04 | Video `failed`: UI báo lỗi | TODO |
| E2E-05 | Xem tới ≥ 90%: UI hiện Completed | TODO |
| E2E-06 | Tua ngược sau Completed: completed giữ, resume lùi | TODO |
| E2E-07 | Play / pause / tua / thời lượng | TODO |
| E2E-08 | Payload mạng: chỉ `{watchedSeconds}` nguyên | TODO |
| E2E-09 | Tần suất ~10s khi đang phát; không gửi khi pause | TODO |
| E2E-10 | Token hết hạn giữa chừng: UI xử lý 401 | TODO (hỏi An) |
| E2E-11 | Regression 9 test Sprint 3 | TODO |
| E2E-12 | Kịch bản lớn: Login → Browse → Enroll → Watch → Progress | TODO |

## 7. Regression & bảo mật

- Regression: Auth, Course, Enrollment; BR-01 (draft ẩn), BR-02 (gating), BR-07/SEC-04 (ownership).
- SEC-01/02: thiếu / sai token → 401; sai role → 403.
- SEC-03: Student A không đọc/ghi progress của B (CD-06, PG-19).
- SEC-06: SQL injection trong `lessonId`, `storageUrl`: TODO.
- Lỗi không lộ stack trace; theo `{code, message, requestId}`.

## 8. Fixture

| Key | Vai trò | Trạng thái |
|---|---|---|
| `admin`, `instructorA`, `studentEnrolled`, `studentNotEnrolled` | Đã seed qua helper | ĐÃ CÓ |
| `studentB` | Đã enroll course A, dùng cho SEC-03 | ĐÃ CÓ |
| `instructorB` + course 2 (`published`) | Cho PG-23 | TODO |
| Course `draft` | Cho CD-11, PG-18 | ĐÃ CÓ (PG-18); CD-11 TODO |
| Lesson quiz | Cho CD-12, PG-16 | ĐÃ CÓ (PG-16 theo code) ; CD-12 TODO |
| Video `processing` / `failed` | Cho PG-15, CD-02 | ĐÃ CÓ (PG-15); CD-02 TODO |
| Duration 100 / 7 / 11 / 333 | Cho PG-20 | TODO |
| Duration 100000 | Cho PG-21 | ĐÃ CÓ |
| mp4 thật cho Playwright | E2E | TODO (Q11, hỏi An) |

Seed: qua API thật khi có thể; INSERT SQL cho lesson/asset hiện tại để không phụ thuộc #98. Mỗi test dữ liệu độc lập.

## 9. Câu hỏi và trạng thái

| # | Câu hỏi | Trạng thái | Ghi chú |
|---|---|---|---|
| Q1 | Gửi thừa `totalSeconds` / `studentId` | ĐÃ GIẢI (Quân) | Field thừa bị bỏ qua. Danh tính lấy từ token, duration lấy từ DB |
| Q2 | Video `processing`/`failed` | ĐÃ GIẢI (Quân) | 400 `INVALID_PROGRESS`, không ghi progress |
| Q3 | Field video trong Course Detail | CHỜ XÁC NHẬN | Đối chiếu #91 |
| Q4 | Completed sticky | ĐÃ GIẢI (Quân, theo Q15) | `completed` không bị hạ về false. Linh chưa xác nhận |
| Q5 | Mapping issue | ĐÃ GIẢI | #90 = PR #98, #91 = PR #99, #92 = PR #100, #93 = PR #101 |
| Q6 | Response Progress | ĐÃ GIẢI | Không có `lessonId`. Quân xác nhận theo OpenAPI |
| Q7 | Làm tròn `percent` | ĐÃ GIẢI | 2 chữ số thập phân. Quân xác nhận, commit `05112b1` |
| Q8 | Event / `watch_sessions` | ĐÃ GIẢI (Quân) | Sprint 4 chỉ ghi log sự kiện, không ghi `watch_sessions`. Log phát sau commit, best effort; lỗi ghi log không làm API lỗi |
| Q9 | Client gửi `status` / `processing→ready` | CHỜ XÁC NHẬN | Quân |
| Q10 | Giới hạn `duration`, validate `storageUrl` | CHỜ XÁC NHẬN | Quân |
| Q11 | mp4 fixture | CHỜ XÁC NHẬN | Nhóm / An |
| Q12 | Lesson quiz | ĐÃ GIẢI (Quân) | 400 `INVALID_PROGRESS`, sau khi đã qua kiểm tra quyền và enrollment |
| Q13 | `watchedSeconds=0` và `=duration` | ĐÃ GIẢI (theo code, Quân xác nhận) | Hợp lệ |
| Q14 | PATCH đổi duration khi đã có progress | CHỜ XÁC NHẬN | Quân, Linh |
| Q15 | Request đồng thời | ĐÃ GIẢI (Quân) | Tuần tự hóa bằng khóa enrollment. Một row cho mỗi student–lesson. `percent` lấy giá trị lớn nhất (`GREATEST`). `lastPosition` thuộc request xử lý cuối, không nhất thiết là request gửi cuối |
| Q16 | Un-enroll / unpublish | CHỜ XÁC NHẬN | Linh |
| Q17 | D3 / Sprint 5 | CHỜ XÁC NHẬN | Linh |
| Q18 | Framework test backend | ĐÃ GIẢI | Backend: node:test + c8. E2E/API test: Playwright |
| Q-PROG-NULL | `progress` null hay không có field cho khách, student chưa enroll, owner, admin | ĐÃ GIẢI (Quân) | `progress` là `null`. Không chấp nhận thiếu field |

## 10. Kết quả CI — PASS-CI (PR #103)

- Commit head: `e1d32cf` (nhánh `feature/QA-VIDEO-01-video-progress-tests`)
- Base: `905364d` (origin/main)
- Merge do CI test (`github.sha`): `e71b28b06ce26a78e3a126938156a5d08ff416eb`
- Run: https://github.com/edutrack-lms/edutrack-lms/actions/runs/38115286912
- Artifact: https://github.com/edutrack-lms/edutrack-lms/actions/runs/38115286912/artifacts/11673108113 (sprint4-api-tests-e71b28b06ce26a78e3a126938156a5d08ff416eb, digest sha256:d8e608600cf2897fd42d6176f8e17074316fecdf7d4619f7fa44ef5bf1e58e3b)
- Job: `test-and-build` ✓ (56s), `sprint4-api-tests` ✓ (1m36s)
- Playwright `e2e/progress/`: **54 passed, 6 skipped, 0 failed** (60 test, 50.2s)
- Ca skipped: PG-20, PG-23, và 4 ca Course Detail pending (enrollment dropped, lesson quiz, video processing/failed, course draft)

Lịch sử PASS-LOCAL (không phải evidence): cùng số liệu 54 passed / 6 skipped trên máy cá nhân trước khi push `e1d32cf`.

Trạng thái: chờ Quân xác nhận trước khi chuyển PR #103 sang Ready for review.