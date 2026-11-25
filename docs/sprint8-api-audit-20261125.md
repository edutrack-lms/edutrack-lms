# Đối chiếu API mục12.1 — Quân, 25/11/2026

Refs #49. Source main `b521e7f676bf465a30ca0bcf47df2c0992fd1701`. Không sửa Backend/SRS/OpenAPI trong lượt audit. **13 operation trong SRS:11 đã có,2 chưa có router/OpenAPI.** [Inventory JSON + hashes](evidence/sprint8-quan-api-audit-nfr01-20261125/api-audit.json).

## Method/path, request/response, quyền và mã lỗi

Tất cả path dưới đây có prefix `/api/v1` từ server OpenAPI. Hai placeholder `{id}` tương ứng router `:id`, không phải sai khác đường dẫn.

| Method/path | Request → response thực tế | Quyền thực tế | HTTP/code và nguồn |
| --- | --- | --- | --- |
| `POST /api/v1/auth/login` | email,password → AuthResponse: accessToken,refreshToken,user | Public | 200;400 INVALID_REQUEST/INVALID_JSON;401 AUTH_INVALID_CREDENTIALS;403 AUTH_ACCOUNT_SUSPENDED;413 PAYLOAD_TOO_LARGE;500; [backend/routes/auth.routes.js:90](../backend/routes/auth.routes.js) |
| `GET /api/v1/courses` | page=1,limit=10<=100,category optional → CoursePage:items,page,limit,total; Course includes createdAt | Public | 200;400 INVALID_REQUEST (parser permissive);500 may expose driver code; [backend/routes/course.routes.js:29](../backend/routes/course.routes.js) |
| `POST /api/v1/courses` | title nonblank<=255;description<=10000;category<=100;status draft/published → Course; instructorId set from authenticated actor | Instructor/Admin | 201;400 INVALID_REQUEST;401;403 FORBIDDEN;413;500; [backend/routes/course.routes.js:61](../backend/routes/course.routes.js) |
| `GET /api/v1/courses/{courseId}` | courseId UUID → Course + modules/lessons + isEnrolled + courseProgress; student progress only from enrollment identity | Guest metadata for published; enrolled student or owner/admin gets content | 200;400 INVALID_UUID;401 invalid/expired token;404 missing/unpublished for nonprivileged;500; [backend/routes/course.routes.js:40](../backend/routes/course.routes.js) |
| `POST /api/v1/courses/{courseId}/enroll` | courseId UUID; no body → Enrollment:id,studentId,courseId,status,enrolledAt | Student | 201;400 INVALID_UUID;401;403;404 missing/unpublished;409 ALREADY_ENROLLED;500; [backend/routes/course.routes.js:66](../backend/routes/course.routes.js) |
| `GET /api/v1/lessons/{lessonId}` | Not implemented → No standalone operation; authorized course detail contains lessons | SRS: authorized learner | Authenticated unmatched route ->404 NOT_FOUND; unauthenticated can hit global quiz auth first; [backend/index.js:37](../backend/index.js) |
| `POST /api/v1/lessons/{lessonId}/progress` | watchedSeconds integer0..2147483647 and<=server duration; lessonId UUID → LessonProgress:percent(number,max historical),completed(sticky),lastPosition(latest) | Student, active/completed enrollment, published course | 200;400 INVALID_PROGRESS/INVALID_UUID;401;403;404;413;500; [backend/routes/progress.routes.js:19](../backend/routes/progress.routes.js) |
| `POST /api/v1/quizzes/{quizId}/attempts` | quizId UUID; no body → QuizAttempt:id,quizId,attemptNo,status,score,submittedAt | Student enrolled; quiz/course published | 201 new;200 resume same active attempt;400;401;403 ATTEMPTS_EXHAUSTED or enrollment/role;404;500; [backend/routes/quiz.routes.js:28](../backend/routes/quiz.routes.js) |
| `POST /api/v1/submissions/{submissionId}/submit` | answers:[{questionId,selectedOptionIds:[]}]; submissionId UUID → QuizResult; same answers retry idempotent; changed submitted answers locked | Student owns attempt, enrolled | 200;400 INVALID_ANSWERS/INVALID_UUID;401;403;404;409 SUBMISSION_LOCKED;500; [backend/routes/quiz.routes.js:30](../backend/routes/quiz.routes.js) |
| `GET /api/v1/submissions/{submissionId}` | submissionId UUID → QuizResult with answersRevealed policy; no premature correct answers | Owner student (enrolled), course-owner instructor, admin | 200;400 INVALID_UUID;401;403;404;500; [backend/routes/quiz.routes.js:31](../backend/routes/quiz.routes.js) |
| `GET /api/v1/courses/{courseId}/progress` | Not implemented → Student: course detail.courseProgress or GET/me/courses; authors: per-learner analytics with distinct cohort | SRS: Student/Instructor/Admin | Authenticated unmatched route ->404 NOT_FOUND; [backend/index.js:37](../backend/index.js) |
| `GET /api/v1/courses/{courseId}/analytics` | courseId UUID,page=1,limit=20<=100 → CourseAnalytics:courseId,core metrics,items[studentId,name,courseProgress,...],page,limit,total | Course owner Instructor/Admin | 200;400 INVALID_UUID/INVALID_REQUEST;401;403 FORBIDDEN;404;500; [backend/routes/quiz.routes.js:33](../backend/routes/quiz.routes.js) |
| `GET /api/v1/courses/{courseId}/risk-students` | courseId UUID,page=1,limit=20<=100,riskLevel ALL/HIGH_RISK/MODERATE_RISK/ON_TRACK → Sprint7RiskPage:courseId,generatedAt,summary,items,page,limit,total; active cohort | Course owner Instructor/Admin; feature flag after auth/ownership | 200;400 INVALID_UUID/INVALID_REQUEST;401;403;404;500 INTERNAL_ERROR;503 ADVANCED_ANALYTICS_DISABLED; [backend/routes/advanced-analytics.routes.js:41](../backend/routes/advanced-analytics.routes.js) |

## Sai khác cụ thể và hướng xử lý

### API-01 — Hai GET trong SRS chưa có implementation hoặc OpenAPI (P2)

docs/SRS_Topic_16.md:390,395; router-probes-corrected.json: authenticated404 for both; backend/index.js mounted routers.

**Đề xuất:** Confirm whether obsolete SRS rows should be replaced by current course detail/MyCourses/analytics, or require new compatibility endpoints; do not add unprotected aliases. Keep role/cohort semantics separate.

### API-02 — Course detail cho guest đọc metadata, không bắt buộc Authenticated như SRS (P2)

docs/SRS_Topic_16.md: GET course detail role; docs/openapi-spec.yaml: security bearerAuth OR {} and guest description; backend/routes/course.routes.js: optionalAuthenticate, metadata/content gating.

**Đề xuất:** Update SRS role description to public published metadata; preserve enrolled/owner/admin content gate.

### API-03 — Catalog parseInt chấp nhận query không hợp lệ và số không safe (P2)

router-probes-corrected.json: page1junk,page1.5,repeatedlimit ->200; unsafe page loses precision; backend/routes/course.routes.js:29-37.

**Đề xuất:** Use strict scalar digit parser + Number.isSafeInteger(page/limit/offset); reject repeated/array/junk/decimal/overflow with400 INVALID_REQUEST; add targeted regression in future fix.

### API-04 — Thiếu400 validation và bounds trong OpenAPI một số operation (P2)

GET /courses/{courseId}: actual400 INVALID_UUID missing; path schema lacks format uuid; POST /courses: actual400 INVALID_REQUEST missing; POST /courses/{courseId}/enroll: actual400 INVALID_UUID missing; POST progress: input upper bound2147483647 and INVALID_UUID not fully documented; Global JSON32kb body parser also produces413 for course/progress/submit.

**Đề xuất:** Add operation-specific400/413 and global500 policy, matching Error envelope; document UUID and integer/body constraints without changing accepted business behavior.

### API-05 — Global500 trả nguyên driver code thay vì mã ứng dụng ổn định (P2)

router-probes-corrected.json: injected driver42P01 ->HTTP500/code42P01; backend/index.js: const code uses error.code before INTERNAL_ERROR.

**Đề xuất:** Normalize unexpected5xx to INTERNAL_ERROR with requestId; preserve known domain4xx codes; keep driver detail in controlled logs. Reproduce with stub only; no real DB failure induced.

### API-06 — SRS ví dụ hết lượt409 khác403 ATTEMPTS_EXHAUSTED; OpenAPI409 template dư (P2)

docs/SRS_Topic_16.md12.2: example exhausted409; backend/services/quiz.service.js:148 ->403 ATTEMPTS_EXHAUSTED; OpenAPI POST attempts description/403 correct;409 description names QUIZ_EXISTS/QUIZ_LOCKED/SUBMISSION_LOCKED from other handlers.

**Đề xuất:** Align SRS example and operation409 descriptions; preserve Sprint5 semantics:201 new/200 resume/403 exhausted, submit409 for changed answers.

### API-07 — Một số schema request khác validator hiện tại (P3)

LoginRequest.password minLength8 vs validateLogin nonempty only; registration still>=8; POST courses title lacks minLength/nonblank; description lacks maxLength10000.

**Đề xuất:** Document current login validation separately from registration, and exact course bounds/trim; do not silently change login legacy behavior in audit.

### API-08 — Trích đoạn12.3 còn required totalSeconds trái progress contract đã nghiệm thu (P2)

docs/SRS_Topic_16.md12.3 required[watchedSeconds,totalSeconds]; OpenAPI POST progress requires only watchedSeconds; server video_assets.duration authoritative.

**Đề xuất:** Update adjacent SRS sample to watchedSeconds only; never trust client duration.

### API-09 — Course DTO có createdAt nhưng schema Course chưa mô tả (P3)

backend/services/course.service.js: mapCourse returns createdAt; components.schemas.Course properties omit createdAt, additional properties remain allowed.

**Đề xuất:** Add createdAt date-time property and appropriate example; this is schema coverage gap, not evidence of rejected responses.

## Kiểm chứng và giới hạn

- [10 router probes cuối](evidence/sprint8-quan-api-audit-nfr01-20261125/router-probes-corrected.json) dùng Express/routes thật với DB/auth stub trên loopback; chưa là role/JWT/DB acceptance. Attempt đầu matcher user của stub không khớp whitespace SQL nên các probe cần auth bị401; giữ [attempt đầu](evidence/sprint8-quan-api-audit-nfr01-20261125/router-probes.json), chỉ dùng bản corrected cho kết luận authenticated.
- [Preparation smoke](evidence/sprint8-quan-api-audit-nfr01-20261125/preparation-smoke.json) nạp DB test mới và gọi16profile một lần/profile:17/17 kiểm đạt gồm dataset; kiểm payload/status happy path, không ép lỗi DB hoặc chạy500request trên sản phẩm.
- GET risk và ba API Analytics Sprint7 khớp contract hiện tại về quyền, query whitelist, flag503, timestamp/summary; không đổi thành route progress chung hoặc mở lại các acceptance cũ.
- Ưu tiên tiếp: sửa API-03/API-05 có regression riêng; đồng bộ tài liệu API-01/02/04/06/07/08/09 qua PR được peer review. API-01 cần chốt giữ tương thích hay cập nhật bảng SRS, không tự suy endpoint mới đã tồn tại.

[Kế hoạch NFR-01](sprint8-nfr01-plan-20261125.md) và [harness](../tests/sprint8/nfr01/README.md).
