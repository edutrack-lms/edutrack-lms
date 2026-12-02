# Giải thích thiết kế và các quy tắc cần giữ đúng

Revision đối chiếu: `7a0547a80015e29e88ba60edba7c86dd97e0cf7c`. Các ID hình tham chiếu [danh mục](README.md); các đường dẫn source đã pin trong [truy vết](traceability.md).

## 1. Phạm vi chức năng và ranh giới hệ thống

EduTrack gồm frontend React, API Express, PostgreSQL và nơi lưu/phát media. Browser tải video trực tiếp từ `videoAsset.storageUrl`; API chịu trách nhiệm cấp dữ liệu bài học được phép và ghi nhận học tập. Việc API có JWT không đồng nghĩa media origin/CDN tự thực thi cùng cơ chế JWT; sơ đồ không suy diễn có proxy stream hay signed URL.

Use Case mô tả ba vai trò theo yêu cầu SRS. Student có public catalog/outline, ghi danh, học video, làm quiz và xem dữ liệu của mình. Instructor biên soạn và đọc dữ liệu trong khóa sở hữu. Admin có quyền tác giả/đọc trên mọi khóa ở các API đã triển khai. Operator chạy công cụ vận hành riêng không được gộp thành Admin trong sơ đồ người dùng.

Không đưa vào nhóm đã triển khai: API quản lý user/đổi role, quên mật khẩu, refresh token qua HTTP, HTTP logout/revoke, API đọc Audit, API capture Snapshot, sửa điểm thủ công, upload/transcode media hoàn chỉnh hoặc job tự can thiệp học vụ. TokenService có hàm refresh-token không tự tạo ra một HTTP endpoint tương ứng. Một màn hình/placeholder cũng không phải bằng chứng đã có API.

## 2. Mô hình lớp và schema

### 2.1. Từ tên trong SRS tới thực thể thật

| Tên khái niệm | Biểu diễn trong thiết kế/source |
| --- | --- |
| Student / Instructor / Admin | Cùng `User`, khác `role`; account active/suspended là `status`. |
| QuizAttempt | `Submission`, phân biệt in_progress/submitted, `attemptNo` riêng từng student/quiz. |
| Progress | `LessonProgress`; tiến độ course là `CourseProgressSummary` suy ra. |
| Đáp án học viên chọn | `Answer` + tập `AnswerOption`; không dùng một FK duy nhất để biểu diễn multiple choice. |
| Cảnh báo học viên | `RiskStudentRow` DTO tính khi đọc, không có bảng risk_students. |

### 2.2. Mười sáu thực thể lưu trữ

| Nhóm | Lớp/bảng | Quan hệ và ràng buộc chính |
| --- | --- | --- |
| Nội dung | `User` / users | Email unique; course.instructor_id RESTRICT khi xóa user. Role không tạo kế thừa lớp. |
| Nội dung | `Course` / courses | Một tác giả; draft/published; có 0..* module. Admin tạo khóa vẫn lưu actor làm instructor_id. |
| Nội dung | `Module` / modules | Thuộc đúng một course; có 0..* lesson. |
| Nội dung | `Lesson` / lessons | Thuộc đúng một module; video/quiz; `required` mặc định true. Content được thêm qua migration 003. |
| Nội dung | `VideoAsset` / video_assets | UNIQUE lesson_id; duration dương; processing/ready/failed. |
| Học tập | `Enrollment` / enrollments | UNIQUE(student_id,course_id); active/completed/dropped. |
| Học tập | `LessonProgress` / lesson_progress | UNIQUE(student_id,lesson_id); DB kiểm percent 0–100 và completed yêu cầu percent ≥90; API kiểm lastPosition không âm. |
| Quiz | `Quiz` / quizzes | UNIQUE lesson_id; max_attempts >0; draft/published. |
| Quiz | `Question` / questions | Thuộc quiz; single/multiple; trọng số points >0. |
| Quiz | `Option` / options | Thuộc đúng một question; is_correct chỉ trả khi đủ quyền/chính sách. |
| Quiz | `Submission` / submissions | UNIQUE(quiz,student,attempt_no); partial UNIQUE(quiz,student) WHERE in_progress. |
| Quiz | `Answer` / answers | UNIQUE(submission,question); awarded_points; selected_option_id giữ tương thích legacy. |
| Quiz | `AnswerOption` / answer_options | PK(answer_id,option_id); option phải thuộc đúng question do service kiểm. |
| Analytics | `WatchSession` / watch_sessions | Student + video; counter/tracking marker mới có thể null ở dữ liệu legacy. |
| Analytics | `AnalyticsSnapshot` / analytics_snapshots | Course + metric + kỳ unique; giá trị metric và created_at có thể null với dữ liệu cũ/thiếu nguồn. |
| Lịch sử | `AuditLog` / audit_logs | actor_id FK RESTRICT; resource_id là UUID logic, không FK để log tồn tại sau xóa course. |

Hình thoi ở Course–Module, Module–Lesson, Lesson–VideoAsset/Quiz, Quiz–Question và Question–Option thể hiện vòng đời sở hữu. Tuy nhiên service vẫn chặn xóa course/module/lesson có quiz submission liên quan. Không suy từ `ON DELETE CASCADE` rằng API được phép xóa lịch sử vô điều kiện.

Hai bảng video_assets và quizzes có UNIQUE lesson_id riêng, không có constraint XOR xuyên bảng. Source có thể giữ video asset khi chuyển lesson sang quiz để bảo toàn dữ liệu cũ. Vì vậy hình 04–05 dùng hai quan hệ 0..1 độc lập và ghi rõ service kiểm type; không khẳng định DB bắt buộc chỉ còn một loại tài nguyên vật lý.

Multiplicity 0..* của Question/Option là trạng thái lưu trữ/draft có thể tồn tại. API biên soạn kiểm tối đa 100 câu, 2–20 options/câu, trọng số nguyên 1–999; publish phải có ít nhất một câu. Class Diagram không thay toàn bộ các điều kiện validation này bằng bội số đơn giản.

### 2.3. Dữ liệu suy ra và giá trị null

`CourseProgressSummary` đếm **các bài required hiện tại**, không dựa riêng `enrollment.status`. Không có required lesson: `requiredLessons=0`, `completedLessons=0`, `percent=0`, `completed=false`. Một enrollment đã completed không tự chuyển lại active khi nội dung required thay đổi; summary hiện tại và trạng thái lưu có thể khác nhau.

`RiskStudentRow` chỉ xét enrollment active. Các field trong `metrics` được trải ra ở hình 06 để dễ đọc; JSON thật vẫn có `metrics.lastActivityAt`, `metrics.averageQuizScore`, `metrics.courseProgress`… Thiếu quiz không có nghĩa điểm 0: averageQuizScore là null, số quiz đã nộp là 0. Timestamp Risk được format UTC với 6 chữ số thập phân; không dùng `Date.toISOString()` để tự thay đổi literal expected của báo cáo.

## 3. Xác thực và quyền theo tài nguyên

1. Middleware đọc Bearer JWT, kiểm chữ ký/thời hạn và tải lại user từ DB; account phải active. Identity ghi dữ liệu lấy từ `req.auth.user`, không lấy studentId/actorId trong body.
2. Public catalog chỉ liệt kê course published. Published outline có thể xem public; nội dung, media metadata và progress cần kiểm quyền. Course draft ẩn với người không có quyền tác giả.
3. Student học khi course published và enrollment active/completed. Instructor chỉ khóa sở hữu; admin có quyền trên mọi khóa ở API cho phép. Hai vai trò tác giả không được gửi progress/Watch Time thay student.
4. `GET /courses/{id}/progress`: student không được truyền studentId; lấy chính user. Instructor/admin phải chỉ định studentId của học viên enrolled trong course được phép. Việc kiểm quyền course có trước tra cứu target student.
5. `GET /lessons/{id}` và `GET /courses/{id}/progress` sử dụng một read-only repeatable-read snapshot cho quyền và dữ liệu. GET course detail mà CourseDetail hiện gọi là đường code khác; hình 08 không tự gán transaction của endpoint mới cho đường cũ.

## 4. Video Progress và Watch Time là hai luồng độc lập

| Nội dung | Progress — hình 08 | Watch Session — hình 09 |
| --- | --- | --- |
| Nguồn đo | `floor(video.currentTime)`, giới hạn duration | Wall clock khi ready và playing, sau ACK mở session |
| API | POST `/lessons/{lessonId}/progress` | POST mở session; PUT cùng sessionId |
| Giá trị gửi | watchedSeconds: vị trí đầu phát nguyên | sessionWatchSeconds: counter tích lũy; currentTime riêng |
| DB ghi | lesson_progress và có thể enrollment | watch_sessions |
| Hoàn thành | Vị trí ≥90% duration **trước làm tròn** | Không tự hoàn thành lesson/course |
| Tua ngược | lastPosition có thể giảm; percent và completed không giảm | max_position không giảm; counter không cộng thời gian seeking |
| Pause/buffer/rate | Lưu vị trí; không suy ra thời lượng thực từ vị trí | Không cộng pause/buffer/seek; không nhân playbackRate |
| Retry | Gộp snapshot mới nhất; mạng/5xx retry sau 5s khi còn mount | Cùng sessionId/counter; server giữ MAX thay vì cộng thêm |

### 4.1. Lưu tiến độ

Sau kiểm role/UUID/input, transaction khóa course trước, rồi nội dung, enrollment và asset. Duration/status dùng DB; không nhận thời lượng hay completed do browser khai báo. Với vị trí p và duration d: `percent=round(p*100/d,2)`, `completedNew=(p*10 >= d*9)`. UPSERT dùng `GREATEST(percent)`, `old.completed OR new.completed`; last_position luôn là vị trí request mới nhất được xử lý.

Ví dụ d=600, p=540 thì hoàn thành; p=539 thì chưa. Với duration rất lớn, percent làm tròn có thể đạt 90.00 trong khi tỉ lệ thô chưa đủ 90%; điều kiện nhân nguyên vẫn quyết định chưa hoàn thành.

`syncEnrollment` dùng cùng client/transaction; chỉ nâng enrollment khi có ít nhất một required lesson và tất cả đã completed. Log video_progress_updated/video_completed là **best effort sau COMMIT**, khác Audit transaction. Log lỗi không làm mất progress đã commit.

Resume chỉ gán currentTime khi `0 < lastPosition < video.duration` và loadedmetadata đã xảy ra. Resume không tự phát sinh save progress. Pause/seeked/ended, chu kỳ 10 giây khi playing và cleanup có thể gửi snapshot; cleanup là best effort. Frontend không bảo đảm lưu được request cuối khi trình duyệt bị tắt đột ngột.

### 4.2. Ghi thời gian playing

Server mở phiên với student từ JWT và video từ lesson, counter 0. Trùng sessionId chỉ dùng lại nếu đúng student/video và có tracking marker; binding khác hoặc session legacy không marker trả 409. Counter phải hữu hạn, không âm, ≤1e9 và không vượt elapsed server +2s. currentTime không được vượt duration.

Gửi counter 10 →20 →30 lưu 30 giây cho phiên; retry 20 sau 30 vẫn giữ 30. Server không dùng phép cộng 10+20+30. max_position là MAX vị trí, khác counter. ended_at được điền một lần khi ended=true nhưng không khóa update tiếp; không dùng ended_at làm bằng chứng người dùng đã rời video hay session lifecycle đã đóng hoàn toàn.

Counter là telemetry từ browser được kiểm giới hạn, không phải bằng chứng chống gian lận hay chứng minh người học xem liên tục mọi giây từ 0 đến max_position. Lỗi ở Watch Session không rollback progress trong transaction khác.

## 5. Quiz, chấm điểm và lịch sử

### 5.1. Mở lượt

Sau auth, `start()` mở transaction, khóa course trước rồi context quiz/lesson, kiểm learner/enrollment, đọc các lượt của chính student. Có in_progress thì trả lượt đó HTTP 200, không tiêu thụ lượt mới. Hết maxAttempts mà không có lượt active thì 403 ATTEMPTS_EXHAUSTED. Còn lượt thì tạo Submission in_progress và trả 201 sau COMMIT. Partial unique index là lớp bảo vệ bổ sung ở DB cho một lượt active.

### 5.2. Nộp mới và chấm điểm

1. Kiểm UUID, mở transaction, lookup submission, kiểm student sở hữu; khóa course/content/enrollment/submission.
2. Chuẩn hóa answers: question thuộc đề, option thuộc câu, không trùng question/option; single tối đa một lựa chọn. Câu không gửi được chuẩn hóa thành tập rỗng. Thứ tự body không làm thay đổi đáp án chuẩn hóa.
3. Chấm mỗi câu bằng **so khớp chính xác tập lựa chọn** với toàn bộ option đúng. Đúng đủ nhận toàn bộ points; thiếu, thừa, sai hoặc bỏ trống nhận 0. Không có điểm thành phần cho multiple-choice.
4. Ghi Answer và AnswerOption; tính `earned` và `total`. `score=round(earned*100/total,2)` để lưu/hiển thị. Quyết định đạt dùng `earned*100 >= total*60` trước làm tròn.
5. Update Submission submitted/score/submitted_at; nếu raw-pass thì lesson_progress được nâng lên 100/completed; lần fail không hạ completed cũ. Đồng bộ enrollment cùng client.
6. Đọc và sanitize Result trong transaction; chỉ sau COMMIT router trả 200.

Ví dụ earned=11999, total=20000 cho 59.995%: score có thể lưu 60.00 nhưng passed=false. Với earned=12000, total=20000: raw 60% nên passed=true. Có thể biểu diễn tổng điểm này bằng nhiều câu hợp lệ, không phải gán một câu vượt validation trọng số 999.

Chấm từng câu nằm trong QuizService; QuizGrading chứa helper raw-pass/SQL. Không vẽ một dịch vụ chấm điểm tách biệt đang nhận toàn bộ bài qua HTTP/queue vì source không có kiến trúc đó.

### 5.3. Gửi lại, đồng thời và rollback

Gửi lại bài submitted với cùng câu trả lời sau chuẩn hóa trả kết quả mà không ghi lại answers/score/submitted_at. Khác câu trả lời trả 409 SUBMISSION_LOCKED. Khóa hàng serialize các writer; không có cơ chế hàng đợi phân tán được suy diễn thêm.

Nếu một bước ghi/chấm/sync enrollment lỗi, transaction rollback toàn bộ Answer, AnswerOption, Submission, LessonProgress và Enrollment của lần submit. Response thành công luôn sau COMMIT; chi tiết SQL bất thường không trả ra client.

Một quiz đã có bất kỳ submission nào, kể cả in_progress, bị khóa sửa/publish lại/xóa. Lesson chứa quiz đó không được sửa; course/module/lesson chứa lịch sử không được xóa. Sửa metadata course/module không bị chặn chung chỉ vì có lịch sử quiz. Vì đề và trọng số được bảo vệ, passed có thể suy ra từ awarded_points khi đọc, không cần cột passed riêng.

### 5.4. Quy tắc lộ đáp án

Result cho student được reveal khi đã có ít nhất một raw-pass, hoặc đã dùng hết lượt **và không còn in_progress**. Instructor chủ khóa/admin là privileged khi xem Result. Trước reveal, response bỏ isCorrect và awardedPoints; điểm tổng và passed vẫn có thể trả theo Result.

`GET /quizzes/{id}` cho student vẫn ẩn isCorrect theo nhánh `read()`, kể cả sau khi đã pass; lời giải thuộc Result API. `answersRevealed` của kết quả cũ có thể thay đổi sau các lượt mới; tính bất biến của bài nộp không đồng nghĩa mọi field DTO kết quả mãi giống byte.

`GET /quizzes/{id}/attempts` là lịch sử của chính student, không phải endpoint giảng viên lấy mọi bài nộp trong lớp. Tác giả đọc bài nộp được phép qua GET submission cụ thể.

## 6. Analytics, Snapshot và Audit

Analytics cơ bản lấy sáu KPI từ nguồn đã thống nhất. My Courses hiển thị **kết quả quiz mới nhất**; Analytics dùng **điểm tốt nhất theo student/quiz**. Không thay hai khái niệm bằng một quan hệ “latest result” duy nhất trong Class Diagram.

Advanced overview/videos/quizzes/risk dùng read-only repeatable-read và một generatedAt từ server. Auth/ownership được kiểm trước feature flag; flag off trả 503 ADVANCED_ANALYTICS_DISABLED cho người đã có quyền. Sáu KPI cơ bản và học tập không phụ thuộc flag này. Risk là heuristic read-time trên cohort active; không phải mô hình dự đoán hay job tác động enrollment.

Watch Time lấy session_watch_seconds có tracking hợp lệ; max_position chỉ dùng chỉ số vị trí/proxy phù hợp. Không suy duration từ contentUrl hoặc cộng các heartbeat tích lũy. Thiếu nguồn đo khác với số đo thật 0.

Snapshot đã có bảng từ **migration 001**; migration 006 mở rộng kiểu/nullability, counter và constraint, không tạo lại từ đầu. Capture bằng CLI operator, batch sáu metrics, kỳ ngày Asia/Ho_Chi_Minh `[start,end)`. Nhãn kỳ không biến capture thành truy vấn chỉ các activity phát sinh trong ngày: source được **chụp tại thời điểm chạy**. Lần capture thành công đầu tiên được giữ; retry/concurrent không ghi đè; batch thiếu/khác metric bị conflict, lỗi rollback cả batch. FOR SHARE và advisory lock bảo vệ phạm vi tương ứng; operator riêng có UPDATE(id) là quyết định vận hành đã chốt, không tự cấp quyền từ gói UML.

Audit chỉ có course.deleted, course.published, course.unpublished của API hiện hữu. Publish/unpublish chỉ ghi khi PATCH đổi status thật; PATCH không đổi status và tạo course published không tự phát sinh event này. Audit dùng actor từ xác thực và client của mutation; Audit lỗi làm rollback mutation. Audit khác console/logger tiến độ. resource_id không FK course nên không mất log khi course bị xóa. Không suy diễn có sửa điểm/đổi role/job actor hoặc giao diện đọc log.

Trong hình 03, ghi chú gắn trực tiếp với AU-11 nêu cả hai điều kiện gọi Audit: AU-02 thực sự đổi trạng thái, hoặc nhánh xóa course thành công của AU-01. Nhánh xóa được mô tả bằng điều kiện thay vì nối `include` từ toàn bộ AU-01, để không ngụ ý tạo/sửa course cũng luôn phải ghi Audit.

## 7. Những điều bộ sơ đồ không chứng minh

Mô hình và đối chiếu source không phải lần chạy official API/DB/UI trên raw/expected mới, không chứng minh NFR-05 đạt và không xác nhận rollout shared/production. Những gate này tiếp tục theo issue/evidence của nhóm. Tài liệu giữ mốc revision riêng; khi sản phẩm thay đổi phải review delta trước dùng cho bản báo cáo cuối.
