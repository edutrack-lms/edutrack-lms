# Sprint 4 — Test Matrix (QA-VIDEO-01)

> Owner: Nguyễn Hữu Tài (M4) · Branch: `feature/QA-VIDEO-01-video-progress-tests`
> Nguồn sự thật: contract PR #89 (`docs/openapi-spec.yaml`). Khi mâu thuẫn với `Sprint4_plan.md` v3 → theo #89.
> Mục **[CẦN ĐỐI CHIẾU]** phải kiểm lại với OpenAPI thật trước khi viết assertion.

## 1. Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| `READY` | Chạy được trên code đã merge |
| `PENDING #xx` | Chờ API/PR tương ứng (ghi `test.skip` kèm mã) |
| `BLOCKED Qn` | Chờ quyết định chưa chốt (ghi `test.fixme` kèm mã) |
| `PASS-LOCAL` | Pass trên máy cá nhân — **không** là evidence |
| `PASS-CI` | Pass trong CI trên commit SHA cụ thể — **duy nhất** được tính nghiệm thu |

## 2. Quy tắc cốt lõi từ contract #89

- Progress API: `POST /api/v1/lessons/{lessonId}/progress`, body chỉ `{ "watchedSeconds": <integer> }`. Duration lấy từ `video_assets.duration` trong DB. Không có `totalSeconds`.
- Completed khi `watchedSeconds * 100 >= duration * 90` (so sánh số nguyên, **không** so trên percent đã làm tròn).
- `percent` không giảm · `completed` sticky · `lastPosition` = lần cập nhật gần nhất (có thể giảm).
- Lỗi: 401 token · 403 sai role/chưa enroll · 400 payload sai · 400 `INVALID_PROGRESS` vượt duration · 404 lesson không tồn tại. Chuẩn lỗi `{ code, message, requestId }`.
- Chưa enroll: `video = null`, `progress = null`, không phải lỗi.

Bảng chuẩn video 600s:

| watchedSeconds | percent thực | completed |
|---|---|---|
| 538 | 89,67% | false |
| 539 | 89,83% | **false** |
| 540 | 90,00% | **true** |
| 541 | 90,17% | **true** |
| 552 | 92,00% | true |
| 600 | 100% | true |
| 601 | — | 400 `INVALID_PROGRESS` |

Chuỗi sticky: gửi 552 rồi 60 → `percent=92, completed=true, lastPosition=60`.

## 3. VideoAsset (PR #98)

| ID | Case | Kỳ vọng | Phụ thuộc | Trạng thái đầu |
|---|---|---|---|---|
| VA-01 | Owner tạo lesson video kèm `storageUrl`, `duration=600` | 2xx; 1 row `video_assets`, `status=processing` | #98 | READY |
| VA-02 | Admin tạo/sửa | 2xx | #98 | READY |
| VA-03 | Instructor không sở hữu PATCH | 403; DB không đổi | #98 | READY |
| VA-04 | Student POST/PATCH | 403 | #98 | READY |
| VA-05 | Không token / sai / hết hạn | 401 | #98 | READY |
| VA-06 | Thiếu `storageUrl` khi `type=video` | 400; không tạo lesson lẫn asset | #98, Q10 | READY/Q10 |
| VA-07 | `duration` ≤0, âm, thập phân, chuỗi, null | 400; DB không đổi | #98, Q10 | READY/Q10 |
| VA-08 | PATCH lần 2 cùng lesson, `storageUrl` mới | Vẫn 1 row, giá trị mới | #98 | READY |
| VA-09 | `processing → ready` | status=ready (theo `VIDEO_ASSET.md`) | #98, Q9 | READY/Q9 |
| VA-10 | `processing → failed` | status=failed | #98, Q9 | READY/Q9 |
| VA-11 | Client gửi `status=ready` trực tiếp | Bỏ qua hoặc 400; status không đổi | Q9 | BLOCKED Q9 |
| VA-12 | Rollback khi lỗi giữa chừng | Không lesson/asset mồ côi | #98 | READY |
| VA-13 | `type=quiz` kèm `storageUrl`/`duration` | Bỏ qua hoặc 400; không tạo asset | #98 | BLOCKED (hỏi Quân) |
| VA-14 | Lesson/module không tồn tại | 404 | #98 | READY |
| VA-15 | PATCH đổi `type` video → quiz | Chưa rõ | — | BLOCKED |
| VA-16 | Lesson có `contentUrl` ≠ `storageUrl` | Nguồn video vẫn là `storageUrl` | #98/#91 | READY (DB); Course Detail chờ #91 |
| VA-17 | Course `draft`: owner vẫn tạo được | 2xx | #98 | READY |
| VA-18 | 2 PATCH đồng thời cùng lesson | 1 row, không lỗi unique | #98 | READY |

## 4. Progress API (#92)

| ID | Case | Kỳ vọng | Phụ thuộc |
|---|---|---|---|
| PG-01 | 539/600 | `completed=false` (percent theo Q7) | #92, Q7 |
| PG-02 | 540/600 | `completed=true` | #92 |
| PG-03 | 541/600 | `completed=true` | #92 |
| PG-04 | 552 rồi 60 | `percent=92, completed=true, lastPosition=60` | #92 |
| PG-05 | Completed sticky: đã completed, gửi 100 | `completed=true`; percent không giảm | #92, Q4 |
| PG-06 | Percent không giảm: 300 → 100 | percent giữ mức của 300; lastPosition=100 | #92 |
| PG-07 | Student chưa enroll | 403; không ghi row | #92 |
| PG-08 | Instructor owner | 403 | #92 |
| PG-09 | Admin | 403 | #92 |
| PG-10 | Thiếu / sai / hết hạn token | 401 | #92 |
| PG-11a | `watchedSeconds = -1` | 400; không ghi | #92 |
| PG-11b | `10.5` | 400 | #92 |
| PG-11c | `"abc"`, `"100"` | 400 (hỏi: chuỗi số có coerce không) | #92 |
| PG-11d | Thiếu field / null / body rỗng | 400 | #92 |
| PG-11e | Cực lớn / NaN / Infinity | 400 | #92 |
| PG-12 | `601` (duration 600) | 400 `INVALID_PROGRESS`; row không đổi | #92 |
| PG-12b | `600` | 200, completed=true, percent=100 | #92, Q13 |
| PG-12c | `0` | 200 hay 400 | Q13 |
| PG-13 | lessonId không tồn tại | 404 | #92 |
| PG-13b | lessonId sai định dạng | 400 hoặc 404 (hỏi) | #92 |
| PG-14 | 2–10 request song song cùng student–lesson | 1 row; không 500; percent = max | #92, Q15 |
| PG-15 | Gửi thừa `totalSeconds` | Theo Q1 | BLOCKED Q1 |
| PG-16 | 539 không bị làm tròn thành Completed | `completed=false` | #92 |
| PG-17 | Video `processing`/`failed` | Theo Q2 | BLOCKED Q2 |
| PG-18 | Lesson type `quiz` | Theo Q12 | BLOCKED Q12 |
| PG-19 | SEC-03: Student A không ghi/đọc progress của B | B không thấy progress của A; progress A không đổi khi B gửi | #92, #93 |
| PG-20 | Duration 100s / 1000s | 89/90/91 và 899/900/901 đúng | #92 |
| PG-21 | Duration lẻ 7s / 11s / 333s | Đúng theo `watched*100 >= duration*90` | #92 |
| PG-22 | Rollback giữa chừng khi upsert | Không có row nửa vời | #92 |
| PG-23 | Idempotent: gửi cùng giá trị 2 lần | Kết quả giống nhau, 1 row | #92 |
| PG-24 | Student enroll khóa A, lesson thuộc khóa B | 403 | #92 |
| PG-25 | 10 request/10s | Không lỗi | #92 |

Bảng boundary bổ sung:

| duration | ngưỡng 90% | chưa completed | completed |
|---|---|---|---|
| 600 | 540 | 539 | 540, 541 |
| 100 | 90 | 89 | 90, 91 |
| 1000 | 900 | 899 | 900, 901 |
| 7 | 6,3 | 6 | 7 |
| 11 | 9,9 | 9 | 10, 11 |
| 333 | 299,7 | 299 | 300 |

## 5. Course Detail (#91, #93)

| ID | Case | Kỳ vọng | Phụ thuộc |
|---|---|---|---|
| CD-01 | Video `ready`, student enrolled | Có metadata (url + duration) | #91, Q3 |
| CD-02 | Video `processing` | `video:null`, `videoStatus:"processing"` | #91 |
| CD-03 | Video `failed` | `video:null`, trạng thái failed rõ ràng | #91, Q3 |
| CD-04 | Có cả `contentUrl` và `video_assets` | Dùng `storageUrl` | #91 |
| CD-05 | Chưa enroll | Chỉ outline; không video URL, không progress | #91 (BR-02) |
| CD-06 | Student enrolled | `progress` của chính student | #93 |
| CD-07 | Student A vs B | Mỗi người chỉ thấy progress của mình | #93 |
| CD-08 | Instructor owner / Admin | Không có field `progress` | #93 |
| CD-09 | Enrolled nhưng chưa có progress | `progress` null/0 (hỏi cấu trúc) | #93 |
| CD-10 | Gửi progress → GET lại | `lastPosition`, `percent`, `completed` khớp | #92, #93 |
| CD-11 | Course `draft` | Student không thấy (BR-01) | regression |
| CD-12 | Lesson quiz | Không có field video | #91 |
| CD-13 | Nhiều lesson video, trạng thái hỗn hợp | Mỗi lesson đúng trạng thái | #91 |
| CD-14 | Course lớn | Không N+1, P95 <500ms (NFR-01) | có thể để Sprint 8 |

## 6. E2E Playwright

| ID | Luồng | Kỳ vọng | Phụ thuộc |
|---|---|---|---|
| E2E-01 | Login → enroll → mở course → phát → +10s → reload | Có request progress; resume đúng `lastPosition` | #91–#93, FE |
| E2E-02 | Chưa enroll | "Cần enroll để xem nội dung"; không lộ URL video trong network | FE, #91 |
| E2E-03 | Video `processing` | UI báo đang xử lý, khác "chưa có quyền" | FE |
| E2E-04 | Video `failed` | UI báo lỗi video | FE |
| E2E-05 | Xem tới ≥90% | UI hiện Completed | FE, #92 |
| E2E-06 | Tua ngược sau Completed | Completed và percent cao nhất giữ; resume lùi | FE, #92 |
| E2E-07 | Play/pause/tua/thời lượng | Hoạt động | FE |
| E2E-08 | Payload mạng | Chỉ `{watchedSeconds}` nguyên, không `totalSeconds` | FE |
| E2E-09 | Tần suất | ~10s/lần khi đang phát; không gửi khi pause | FE |
| E2E-10 | Token hết hạn giữa chừng | UI xử lý 401 hợp lý (hỏi An) | FE |
| E2E-11 | Regression 9 test Sprint 3 | Pass | — |
| E2E-12 | Kịch bản lớn: Login → Browse → Enroll → Watch → Progress | Pass | Tất cả |

## 7. Regression & bảo mật

- **Regression:** 9 E2E Sprint 3 + unit/integration Auth, Course, Enrollment; BR-01 (draft ẩn), BR-02 (gating), BR-07/SEC-04 (ownership), validation `type` của lesson.
- **SEC-01/02:** thiếu/sai token → 401; sai role → 403.
- **SEC-03:** Student A không truy cập progress của B.
- **SEC-04:** Instructor chỉ sửa khóa của mình.
- **SEC-06:** thử SQL injection trong `lessonId`, `storageUrl`.
- Response lỗi không lộ stack trace; theo chuẩn `{code, message, requestId}`.

## 8. Fixture

| Key | Vai trò | Ghi chú |
|---|---|---|
| `admin` | Admin | — |
| `instructorA` | Instructor | Owner course 1 |
| `instructorB` | Instructor | Không sở hữu course 1; owner course 2 |
| `studentEnrolled` | Student | Đã enroll course 1 |
| `studentNotEnrolled` | Student | Chưa enroll |
| `studentB` | Student | Đã enroll, dùng cho SEC-03 |

- Course 1 (`published`), Module 1: `videoReady` (600s, ready), `videoProcessing`, `videoFailed`, `quizLesson`.
- Course 2 (`published`, instructorB) cho PG-24; course `draft` cho BR-01.
- Lesson có `contentUrl` ≠ `storageUrl` (CD-04).
- Duration 100s / 7s / 11s / 333s cho PG-20/21.
- mp4 thật (H.264 + AAC) cho Playwright; cách tạo "600s" cần thống nhất với An (Q11).
- Seed qua API thật, mỗi test dữ liệu độc lập, có helper đếm row DB.

## 9. Câu hỏi chưa chốt (test liên quan đang BLOCKED)

| # | Câu hỏi | Hỏi ai |
|---|---|---|
| Q1 | Client gửi thừa `totalSeconds`: 400 hay bỏ qua? | Quân |
| Q2 | Video `processing`/`failed` có được ghi progress không? | Quân, Linh |
| Q3 | Field video: `video.url` hay `videoAsset.storageUrl`? Duration nằm đâu? | Quân, An |
| Q4 | Completed sticky đã được Linh xác nhận chính thức chưa? | Linh |
| Q5 | Nội dung chính xác issue #90–#93 | Quân |
| Q6 | Response Progress đúng `{lessonId, percent, completed, lastPosition}`? | Quân |
| Q7 | `percent` làm tròn kiểu nào, kiểu số gì? | Quân |
| Q8 | Sprint 4 có cần ghi event / `watch_sessions` không? | Linh |
| Q9 | Client gửi `status` được không? `processing → ready` qua cơ chế nào? | Quân |
| Q10 | Giới hạn `duration`; `storageUrl` có validate URL? | Quân |
| Q11 | Ai chuẩn bị mp4 fixture, lưu ở đâu? | Nhóm |
| Q12 | Lesson `quiz` gọi Progress thì sao? | Quân |
| Q13 | `watchedSeconds=0` / `=duration` có hợp lệ? | Quân |
| Q14 | PATCH đổi `duration` khi đã có progress? | Quân, Linh |
| Q15 | Request đồng thời: cơ chế và kỳ vọng kết quả cuối | Quân |
| Q16 | Progress sau khi un-enroll / unpublish | Linh |
| Q17 | D3 đã vào backlog chưa; Sprint 5 là Quiz hay Dashboard | Linh |
| Q18 | Framework test backend và lệnh chạy | Tài |
