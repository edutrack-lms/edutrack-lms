> **Hiện trạng 28/10 — main `8c4ebbe`:** Đã merge #130, #132, #133, #134, #135, #137. Evidence Player/runtime của Tài trên Neon đã được Quân đối chiếu và chấp nhận tại [Issue #116 comment 6448195510](https://github.com/edutrack-lms/edutrack-lms/issues/116#issuecomment-6448195510). Các Issue #33, #37, #116 hiện mở để Quân chốt kết luận và thực hiện đóng issue. Các mục bên dưới giữ nguyên làm lịch sử mốc 22–23/10; trạng thái mới nhất xem khối này.

# Ma trận kiểm thử Quiz Sprint 5 (D1)

- Người phụ trách: Nguyễn Hữu Tài (M4 QA/DevOps)
- Mốc code: `main` @ `8c4ebbe` (đã merge PR #130, #132, #133, #134, #135, #137; tích hợp đầy đủ backend quiz, course progress, regression latest/best, dọn dẹp placeholder và player E2E).
- Phạm vi: Quiz engine backend (FR-11, FR-12, FR-13, BR-03, BR-05), migration 005, và tiến độ khóa học liên quan.
- Ngoài phạm vi D1: Browser E2E quiz (D3–D4), xem mục J.

**Bổ sung review 22/10/2026:** mục L ghi evidence browser/API thủ công của An
đã được Tú đối chiếu. Các trạng thái tự động ở A–K giữ nguyên mốc lịch sử D1;
không dùng evidence thủ công để đổi skip/chưa chạy thành pass CI.

**Bổ sung 23/10:** mục M ghi báo cáo runtime Tài và review Quân. Riêng
REV-05 đã merge vào main qua PR #130; không coi các trạng
thái D1 khác là kết quả CI/main mới.

## Quy ước

- **Loại test:** API = gọi HTTP; DB = kiểm tra trực tiếp PostgreSQL; E2E = trình duyệt.
- **Trạng thái:**
  - `Đã có` = đã có test tự động trong repo (đã merge vào main hoặc đã nêu rõ PR).
  - `Cần viết` = chưa có test, sẽ viết ở D2.
  - `Chờ xác nhận` = yêu cầu hoặc hành vi chưa chốt, cần hỏi Quân hoặc Linh trước khi viết test.
- Mọi test phải chạy lại được (không tạo trùng dữ liệu) và có dọn dữ liệu sau khi chạy.
- Ngưỡng đạt: điểm thô tính theo tổng điểm câu hỏi, đạt khi `điểm thô >= 60`. Ví dụ tổng 20000, 13 câu đúng nhận 11999 (59,995%) thì **không đạt**.

## A. Tạo và xuất bản quiz (Authoring)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-AUTH-01 | `maxAttempts` phải >= 1 | Giảng viên đăng nhập | Tạo quiz với `maxAttempts: 0` | HTTP 400, không tạo quiz | API | `sprint5.integration.test.js` (dòng ~48) | Đã có |
| QZ-AUTH-02 | Đáp án đúng được lưu đầy đủ trong `options.is_correct`; `answer_options` chỉ lưu lựa chọn của bài nộp | Quiz có câu multiple choice | Tạo và đọc lại quiz definition | Đáp án đúng còn nguyên trong `options.is_correct`; không tạo dữ liệu `answer_options` khi tạo quiz | API, DB | `quiz-migration.integration.test.js` | Đã có (kiểm tra thêm ở D2) |
| QZ-AUTH-03 | Sửa quiz khi đã có bài nộp phải bị khóa | Quiz đã có ít nhất 1 submission | Sửa nội dung quiz | HTTP 409, mã lỗi `QUIZ_LOCKED` | API | `quiz.api.spec.js` (QZ-AUTH-03: sửa quiz khi đã có bài nộp bị 409) | Đã có (còn thiếu ca đổi loại câu và xóa quiz, xem QZ-AUTH-04/05) |
| QZ-AUTH-04 | Đổi loại câu hỏi sau khi có bài nộp phải bị chặn | Quiz đã có submission | Đổi single ↔ multiple | HTTP 409 | API | Có một phần | Cần viết |
| QZ-AUTH-05 | Xóa quiz đã có lượt làm bị khóa | Quiz đã có attempt | `DELETE /api/v1/quizzes/{quizId}` | HTTP 409 `QUIZ_LOCKED` | API | Cần kiểm tra | Cần viết |

## B. Làm bài và giới hạn lượt (FR-12, FR-13)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-ATT-01 | Hết lượt phải bị từ chối | `maxAttempts = 3`, student đã nộp 3 lần | Bắt đầu lần thứ 4 | HTTP 403, tổng lượt = 3 | API | `sprint5.integration.test.js` ("empty submission scores zero, sticky completion and quota") | Đã có |
| QZ-ATT-02 | `maxAttempts` tính cả lượt đầu | `maxAttempts = 1` | Nộp 1 lần, thử lần 2 | Lần 2 bị từ chối | API | Cần kiểm tra | Cần viết |
| QZ-ATT-03 | Chỉ có một lượt đang làm cho mỗi student–quiz | Student đang có lượt chưa nộp | Bắt đầu lượt mới | Không tạo lượt thứ hai | API, DB | `quiz.security-dashboard.api.spec.js` (ATT-03: resume in_progress → 200 cùng id) | Đã có |
| QZ-ATT-04 | Bắt đầu đồng thời nhiều lượt không vượt quota | `maxAttempts` gần đầy | Gửi nhiều start cùng lúc | Tổng lượt không vượt `maxAttempts` | API, DB | `quiz.security-dashboard.api.spec.js` (ATT-02: start đồng thời cùng id) | Đã có một phần: cần thêm ca vượt quota, xem mục K |
| QZ-ATT-05 | Xóa quiz cha khi đang start không làm mất lượt đã được chấp nhận | Đang gửi start đồng thời với xóa quiz | Chạy race nhiều vòng | Mỗi vòng chỉ cho (201 + 409) hoặc (404 + 204); không mất lượt đã chấp nhận | API, DB | `sprint5.integration.test.js` ("start racing parent deletion ...") | Đã có |

## C. Chấm điểm (FR-11)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-SC-01 | Nộp rỗng được 0 điểm | Quiz có câu hỏi | Nộp không chọn gì | Điểm 0, không đạt | API | `sprint5.integration.test.js` | Đã có |
| QZ-SC-02 | Một đáp án đúng đủ 60 điểm thì đạt | Quiz tổng 100 điểm, 1 đáp án đúng đủ 60 | Nộp đúng câu 1 | Bài nộp: `score = 60`, `passed = true`. `percent = 100` là `lesson_progress.percent` sau khi đạt, không phải điểm quiz | API, DB | `sprint5.integration.test.js` ("60 points passes with percent 100") | Đã có |
| QZ-SC-03 | Multiple choice chỉ đúng khi chọn đúng toàn bộ tập đáp án | Câu có 2 đáp án đúng | Chọn 1 trong 2 đáp án đúng | Câu đó 0 điểm | API | `quiz.api.spec.js` (QZ-SC-03, đã merge #118) | Đã có |
| QZ-SC-04 | Chọn thêm đáp án sai trong câu multiple choice → 0 điểm | Câu có 2 đáp án đúng (a, b) và 1 sai (c) | Chọn a, b, c | Câu đó 0 điểm, không đạt | API | `quiz.api.spec.js` (QZ-SC-04, đã merge #121) | Đã có |
| QZ-SC-05 | Làm tròn không được làm đạt sai | Tổng 20000, 13 câu đúng cho 11999 | Nộp | Hiển thị score 60 nhưng `passed = false` (không ghi expected là 59,995%) | API | `quiz-threshold.integration.test.js` | Đã có |

## D. Nộp bài và tính bất biến (FR-12)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-SUB-01 | Hai bài nộp khác nhau đồng thời, chỉ một được ghi | Cùng một lượt đang làm | Gửi đồng thời đáp án đúng hoàn toàn và đáp án rỗng | Một request 200, một request 409; điểm lưu khớp với request 200 | API, DB | `sprint5.integration.test.js` ("competing different submissions ...") | Đã có |
| QZ-SUB-02 | Nộp lại đáp án khác sau khi đã nộp phải bị khóa | Lượt đã nộp | Nộp lại đáp án khác | HTTP 409 `SUBMISSION_LOCKED`; `submittedAt`, answers, options, progress, số lượt không đổi | API, DB | `sprint5.integration.test.js` ("sequential changed-answer resubmission ...") | Đã có |
| QZ-SUB-03 | Lỗi khi ghi progress phải rollback toàn bộ | Có trigger giả lỗi trên `lesson_progress` | Nộp bài | HTTP 500; không lưu answers, score | API, DB | `sprint5.integration.test.js` (trigger trong try/finally) | Đã có |
| QZ-SUB-04 | Completion đã đạt thì không bị hạ lại | Đã đạt bài trước đó | Nộp lượt sau với điểm thấp hơn | Completion vẫn giữ nguyên | API, DB | `sprint5.integration.test.js` ("... sticky completion ...") | Đã có |
| QZ-SUB-05 | Migration bị lỗi giữa chừng không để dữ liệu nửa vời | Dữ liệu cũ đã có | Chạy migration lỗi | Rollback, schema và dữ liệu không đổi | DB | `quiz-migration.integration.test.js` | Đã có (kiểm tra thêm ở D2) |
| QZ-SUB-06 | Nộp lại cùng đáp án vẫn được chấp nhận, điểm không đổi | Lượt đã nộp | Nộp lại cùng đáp án | HTTP 200, điểm không đổi | API | `quiz.api.spec.js` (tên trong log: "QZ-SUB-01: nộp lại cùng đáp án vẫn 200 và điểm không đổi") | Đã có |

## E. Công khai đáp án (BR-03)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-REV-01 | Chưa từng đạt và còn lượt thì không lộ đáp án | Sinh viên chưa từng đạt quiz ở lượt nào, lượt hiện tại chưa đạt, còn quota | Xem kết quả | `answersRevealed = false`, không có đáp án đúng | API | `backend/tests/quiz-threshold.integration.test.js` (dòng 61, 79); `backend/tests/sprint5.integration.test.js` (dòng 83) | Đã có |
| QZ-REV-02 | Đạt thì lộ đáp án | Lượt đã đạt | Xem kết quả | `answersRevealed = true`. Kể cả khi lượt sau trượt (ví dụ maxAttempts=3: lượt 1 đạt 100, lượt 2 trượt 0, vẫn còn lượt 3 thì answersRevealed = true) | API | `backend/tests/quiz-threshold.integration.test.js` (dòng 85, 88); `backend/tests/sprint5.integration.test.js` (dòng 112) | Đã có |
| QZ-REV-03 | Hết lượt, không còn lượt đang làm thì được mở đáp án dù chưa đạt | Đã dùng hết `maxAttempts`, không đạt, không có active attempt | Xem kết quả (`GET /submissions/:id`) | `answersRevealed = true` | API | `quiz.api.spec.js` (QZ-REV-03) | Đã có |
| QZ-REV-04 | FE dùng `passed` từ backend, không tự suy từ điểm | Điểm 60 nhưng `passed` từ backend | Đối chiếu response | Field `passed` là nguồn duy nhất | API (contract) | Cần kiểm tra | Cần viết |
| QZ-REV-05 | Đã từng đạt, lượt sau trượt, còn quota thì đáp án vẫn mở | maxAttempts=4; lượt 1 trượt (59.995 làm tròn 60), lượt 2 đạt thật (60), lượt 3 nộp rỗng trượt, còn lượt 4 | Nộp lượt 3, GET lại submission lượt 3 | `passed=false`, `answersRevealed=true` ở cả response và GET lại | API | `backend/tests/quiz-threshold.integration.test.js` (PR #130) | Đã có trên main (PR #130, f6044ca) |

## F. Quyền truy cập và bảo mật (BR-07, SEC-04)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-SEC-01 | Student A đọc bài nộp của student B bị từ chối | Hai student cùng quiz | A gọi `GET /submissions/:id` của B | HTTP 403 `FORBIDDEN`, không lộ dữ liệu | API | Có một phần (quyền cross-student) | Cần viết đủ endpoint |
| QZ-SEC-02 | Chưa từng đạt và còn lượt thì không mở đáp án đúng qua endpoint đọc bài nộp | Sinh viên chưa từng đạt quiz ở lượt nào, còn quota, không hết lượt | Student gọi `GET /submissions/:id` của chính mình | Không có đáp án đúng trong response (`answersRevealed = false`). Trường hợp đã từng đạt hoặc hết lượt không còn active attempt thì được mở, xem QZ-REV-02 và QZ-REV-03 | API | Chưa có | Cần viết |
| QZ-SEC-03 | Không có token khi đọc bài nộp | — | Gọi `GET /submissions/:id` không token | HTTP 401 | API | Cần kiểm tra | Cần viết |

## G. Migration 005 (multiple choice, backfill)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-MIG-01 | Cài mới (fresh) áp dụng đủ 001→005 | DB trống | Chạy migrations | Thành công, schema đúng | DB | `quiz-migration.integration.test.js` | Đã có |
| QZ-MIG-02 | Đáp án cũ được backfill sang `answer_options` | DB có dữ liệu cũ (`selected_option_id`) | Chạy 005 | Mapping đúng, đáp án cũ giữ nguyên | DB | `quiz-migration.integration.test.js` | Đã có |
| QZ-MIG-03 | Chạy lại migration không tạo trùng | Đã chạy 005 | Chạy lại | Không lỗi, dữ liệu không đổi | DB | `quiz-migration.integration.test.js` | Đã có |
| QZ-MIG-04 | Thiếu một trong năm CHECK phải được khôi phục | Schema partial | Chạy 005 | Mỗi CHECK được kiểm tra độc lập theo tên và bảng | DB | `quiz-migration.integration.test.js` | Đã có |
| QZ-MIG-05 | Phân loại multiple theo số đáp án đúng; backfill `answer_options` chỉ từ `selected_option_id` | Dữ liệu cũ có câu multiple với đáp án đúng chưa được chọn | Chạy 005 | Không thêm đáp án chưa chọn vào `answer_options`; loại câu đúng theo số đáp án đúng | DB | `quiz-migration.integration.test.js` | Đã có |

## H. Tiến độ khóa học (BR-05, FR-10)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-PRG-01 | Đạt quiz bắt buộc thì bài học hoàn thành | Bài học là quiz, bắt buộc | Nộp đạt | Lesson completed, percent = 100 | API, DB | `sprint5.integration.test.js` | Đã có |
| QZ-PRG-02 | Tiến độ khóa học theo 0/25/50/75/100%; optional không tính; mẫu số 0 | Khóa có các bài bắt buộc và bài tùy chọn | Hoàn thành dần | Phần trăm đúng ở từng mốc; bài tùy chọn không tính; mẫu số 0 không lỗi | API, DB | `sprint5.integration.test.js` ("required-only progress 0/25/50/75/100, optional ignored, zero denominator") | Đã có |

## I. Dashboard (FR-17)

| ID | Yêu cầu / rủi ro | Điều kiện đầu | Các bước | Kết quả mong đợi | Loại | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|
| QZ-DASH-01 | Dashboard học viên trả tiến độ khóa đúng | Có dữ liệu tiến độ | Gọi API dashboard | Số liệu khớp DB | API | Cần kiểm tra | Cần viết |
| QZ-DASH-02 | Thống kê giảng viên đúng | Có bài nộp | Gọi API analytics | Đúng số liệu | API | Cần kiểm tra | Cần viết |

## J. Browser E2E (D3–D4, không thuộc D1)

Các ca kiểm thử giao diện trình duyệt thực tế đã được tích hợp vào `main` qua PR [#123](https://github.com/edutrack-lms/edutrack-lms/pull/123) (chạy trên cơ sở dữ liệu test):

| ID | Luồng kiểm thử | File test thực tế | Trạng thái ghi nhận |
|---|---|---|---|
| QZ-E2E-01 | Student làm bài trắc nghiệm và nộp bài | `tests/e2e/quiz/quiz.browser.spec.js` (ca QZ-UI-01) | Đã có trên main (PR #123) |
| QZ-E2E-02 | Student xem kết quả Đạt (>= 60) / Chưa đạt (< 60) | `tests/e2e/quiz/quiz.browser.spec.js` (ca QZ-UI-01/02) | Đã có trên main (PR #123) |
| QZ-E2E-03 | Student làm lại bài thi cho đến khi hết lượt quota | Đang theo dõi bổ sung | Chưa viết / Chờ hoàn thiện |
| QZ-E2E-04 | Giảng viên tạo và xuất bản bài kiểm tra (Quiz Editor) | `tests/e2e/quiz/editor.browser.spec.js` (ca EDITOR-UI-01) | Đã có trên main (PR #123) |
| QZ-E2E-05 | Dashboard học viên (My Courses) và giảng viên cơ bản | `tests/e2e/quiz/dashboard.browser.spec.js` (ca DASH-UI-01/02) | Đã có trên main (PR #123) |

## K. Kết quả chốt các nội dung kỹ thuật (Đã giải quyết)

### 1. Bảng đối chiếu 7 Test Case cốt lõi (TC-QUIZ-01..07)

| Mã TC gốc | Yêu cầu nghiệp vụ gốc | Test Case / File test thực tế | Loại | Mốc tích hợp & PR | Trạng thái ghi nhận |
|:---:|---|---|:---:|:---:|:---:|
| **TC-QUIZ-01** | Nộp bài hợp lệ | `sprint5.integration.test.js` (ca QZ-SC-02: nộp bài hợp lệ 60đ đạt)<br>`quiz.api.spec.js` (QZ-SC-02) | API | PR #109 (main `bcbdf9a`) | **Đã có trên main (Pass)** |
| **TC-QUIZ-02** | Nộp bài rỗng | `sprint5.integration.test.js` (ca QZ-SC-01: nộp rỗng 0 điểm, không lỗi) | API | PR #109 (main `bcbdf9a`) | **Đã có trên main (Pass)** |
| **TC-QUIZ-03** | Nộp 2 lần (cùng attempt) | `sprint5.integration.test.js` (ca QZ-SUB-01/02: gửi lại cùng đáp án trả kết quả cũ - Idempotent) | API/DB | PR #109 (main `bcbdf9a`) | **Đã có trên main (Pass)** |
| **TC-QUIZ-04** | Sửa attempt đã submit bị chặn | `sprint5.integration.test.js` (ca QZ-SUB-02: nộp khác đáp án sau submit trả `409 SUBMISSION_LOCKED`) | API/DB | PR #109 (main `bcbdf9a`) | **Đã có trên main (Pass)** |
| **TC-QUIZ-05** | Đáp án sai (Multiple-choice all-or-nothing) | `quiz.api.spec.js` (ca QZ-SC-03 chọn thiếu đáp án → 0đ; ca QZ-SC-04 chọn thêm đáp án sai → 0đ) | API | PR #118, #121 (main `bcbdf9a`) | **Đã có trên main (Pass)** |
| **TC-QUIZ-06** | Đáp án đúng & Ngưỡng đạt | `quiz-threshold.integration.test.js` (đạt khi điểm thực $\ge 60\%$; ca 59.995% hiển thị 60 nhưng `passed = false`) | API/DB | PR #109 (main `bcbdf9a`) | **Đã có trên main (Pass)** |
| **TC-QUIZ-07** | Quiz không có quyền truy cập | sprint5.integration.test.js (“author validation and permissions; publish and safe learner read”: trước publish student đọc trả 404; sau publish outsider chưa enroll trả 403; không token trả 401)<br>tests/e2e/quiz/quiz.security-dashboard.api.spec.js (SEC-04: học viên chưa enroll start → 403; SEC-05: giảng viên không được làm bài → 403; SEC-06: không có token start → 401) | API | PR #109, #118, #135 (main 8c4ebbe) | Đã có trên main (Pass) |

### 2. Các kịch bản kiểm thử bổ sung (Ngoài 7 TC gốc)
- **Kiểm soát Quota (FR-13):** `QZ-ATT-01..04` kiểm tra `maxAttempts` tính cả lượt đầu; hết lượt trả về `403 ATTEMPTS_EXHAUSTED` (đã pass trên `main`).
- **Chính sách giấu/mở đáp án (BR-03):** `QZ-REV-01..03` và ca `QZ-REV-05` (từng đạt, lượt sau trượt vẫn mở đáp án) đã merge trên `main` qua PR #130 (`f6044ca`).
- **Khóa đề thi sau attempt đầu tiên:** `QZ-AUTH-03..05` trả về `409 QUIZ_LOCKED` khi sửa/xóa quiz đã có attempt (đã có ở PR #109, #123 và #135).
- **Quy định về thời gian:** Hệ thống phục vụ tự học (self-paced), **không có timer/deadline trong Sprint 5**; không đồng nhất khái niệm "quá hạn" với quota số lượt làm bài.

## L. Evidence nghiệm thu độc lập của An — review 22/10/2026

Nguồn artifact: `codex/an-neon-evidence-20261022` @
`3043276e48395d0793bd9f2d22212d61bc465312`; application SHA
`bae1560667f6001d898e219c8d8ebfd56fccdce4`. Backend/frontend/migrations/scripts
giống main `1c2e046`; một số test E2E/tài liệu khác. Đã review 18 JSON/23 PNG,
checksum 41/41 khớp. [Biên bản và IDs](SPRINT5_AN_EVIDENCE_REVIEW_20261022.md),
[bản ghi kiểm tra](evidence/sprint5-tu-an-review-20261022/verification.json).

| Mapping / phần việc | Bằng chứng thủ công đã review | Phạm vi còn thiếu |
| --- | --- | --- |
| Editor; QZ-E2E-04, một phần AUTH-03 | Ảnh draft/publish/lock và log tạo/lưu/publish, sửa sau submit trả 409 | Không thay thế toàn bộ ca khóa trường/xóa hoặc E2E tự động |
| QZ-SC-01/03, QZ-E2E-01/02 | Single/multiple, partial 50, full 100, empty 0; History ba submission IDs | Không phải toàn bộ scoring/security/quota matrix |
| QZ-SUB-04 | Quiz completion vẫn giữ sau lượt 100 rồi 0 | Transaction/rollback có evidence local riêng, không suy từ UI thành ACID test live |
| QZ-REV-01/02/03 | Reveal false/true/true ở chuỗi 50/100/0 với maxAttempts=3 | Gói An không bao phủ REV-05 còn quota; test bổ sung có ở #130, xem mục M |
| Player 90%/sticky/pause/retry | 107/120 chưa complete, 108/120 complete, seek back 20/reload vẫn complete; pause/retry có JSON/ảnh | MP4 localhost; chưa phải E2E tự động mới hoặc đầy đủ CDN/mất mạng |
| QZ-DASH-01/02, QZ-E2E-05 | Student latest0, progress50→100; Instructor best100, 1 học viên/1 cặp nộp; baseline 5 học viên/3 cặp giữ nguyên | Tài tiếp tục bộ dữ liệu kiểm mẫu số theo phân công |
| Bốn skip: durations/dropped/processing-failed/draft course | Gói có video120s và CDN46s; ảnh processing lúc mới tạo | Không bao phủ durations100/1000/7/11/333, dropped, giữ progress khi processing/failed, hoặc draft course theo vai trò |

Không thay đổi số CI 111 passed/4 skipped hoặc số backend local 202/204 theo
số artifact/phép review. Quân/Tài chốt run/SHA mới khi có kiểm thử tương ứng.

## M. Báo cáo Tài và review Quân — tiếp nhận 23/10/2026

[Nguồn, SHA và việc tiếp theo của Tú](SPRINT5_TU_REVIEW_FOLLOWUP_20261023.md).
Main Git b018eed đã merge #128. Tài báo db:check/health/instructor-student
login đạt ở 49af414 trên Neon; Player/Quiz/Editor NOT RUN trong lượt đó.
Quân chấp nhận evidence An theo đúng phạm vi, báo CI #129 204 backend,
30 frontend/lint/build và 111 Playwright/4 skip; giữ #116 mở.

Đã đọc #130 tại f6044ca: failed attempt sau một lần đạt vẫn còn quota,
submit/reload đều answersRevealed=true, completion giữ nguyên. Test có trong
PR, chưa thuộc main b018eed; không ghi chưa tồn tại hoặc đã merge/CI mới.
Bốn placeholder skip, media demo đủ 90%/retry, dashboard nhiều cặp và snapshot
admin flags/ownership/13 bảng còn cần evidence theo phân công của Quân.

## N. QA bổ sung của Tài — tiếp nhận 21:40 ngày 23/10

(Lịch sử 23/10) Đã đọc source #131–#134; main tại lần kiểm tra vẫn b018eed, các PR chưa có
trên main này. [Chi tiết source/phạm vi](SPRINT5_TU_REVIEW_FOLLOWUP_20261023.md#7-bổ-sung-chatemail-lúc-21372140-ngày-2310).
REV-05 ở mục E dùng cùng row #131. Không thực thi các nhánh QA trên Neon chung.

| Nhánh / PR | Nội dung kiểm thử bổ sung | Trạng thái ghi nhận |
|---|---|---|
| **PR [#130](https://github.com/edutrack-lms/edutrack-lms/pull/130)** (`f6044ca`) | QZ-REV-05: Từng đạt, lượt sau trượt vẫn mở đáp án đúng | **Đã merge vào `main`** (`bcbdf9a`) |
| **PR [#133](https://github.com/edutrack-lms/edutrack-lms/pull/133)** (`c98dcbf`) | Regression API latest/best qua 3 attempts (2 cặp đã nộp) | **Đã merge vào `main`** (`bcbdf9a`) |
| **PR [#134](https://github.com/edutrack-lms/edutrack-lms/pull/134)** (`7a58957`) | Bổ sung test edge cases PG-20 và **dọn sạch 4 placeholder skip** | **Đã merge vào `main`** (`bcbdf9a`) |
| **PR [#132](https://github.com/edutrack-lms/edutrack-lms/pull/132)** (Head `23dd75f`) | Browser Player completion/sticky sau tua ngược | Đã sửa điểm 108s, race condition và timeout POST 0 (lỗi 2/3 lượt ở head cũ `5f6f68e`). **Đã merge vào `main`** (`8c4ebbe`). |

Không giữ trạng thái “chưa có test” cho nhóm đã bổ sung hoặc tự đổi bốn skip
thành pass. Không cộng số CI của nhánh #132/#133/#134 vào lượt #129; ghi đúng
head, môi trường và source từng run. Phần QA Neon độc lập của Tài còn chờ URL
mới qua kênh bảo mật; cả An/Tài đã xác nhận dừng backend phục vụ rotation.