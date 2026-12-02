# Đặc tả Use Case — EduTrack LMS

Mốc source: `7a0547a80015e29e88ba60edba7c86dd97e0cf7c`. Các API dưới đây dùng prefix **`/api/v1`**; đường dẫn trong từng mục đã bỏ prefix để ngắn gọn. Đây là đặc tả chức năng đã triển khai, đọc cùng [sơ đồ](README.md) và [bảng truy vết](traceability.md).

## 1. Actor và quy tắc dùng chung

| Actor | Trách nhiệm/phạm vi |
| --- | --- |
| Student — học viên | Public catalog; sau xác thực được ghi danh và học trong course published với enrollment active/completed; tự xem và ghi dữ liệu học tập. |
| Instructor — giảng viên | Biên soạn, preview, quan sát progress/Analytics của khóa sở hữu; không được giả danh student để ghi dữ liệu học tập. |
| Admin — quản trị viên | Quyền tác giả/đọc trên mọi khóa ở những API được hỗ trợ; không đồng nghĩa đã có HTTP quản lý người dùng/role. |

Người chưa đăng nhập chỉ dùng các chức năng public của ST-01/ST-02. Actor Student ở sơ đồ bao gồm người dự định đăng ký; không yêu cầu đã có account mới được register. Không tạo actor “chấm điểm tự động” vì đó là xử lý nội bộ. Media origin/CDN ở Sequence là hệ thống ngoài; operator CLI Snapshot không phải use case HTTP của ba actor này.

Các API protected dùng Bearer JWT và kiểm lại account active. Response lỗi có code/message/requestId; trạng thái/code chi tiết tùy endpoint. 401 biểu thị xác thực không hợp lệ; 403 thiếu quyền; 404 có thể là không tồn tại hoặc bị ẩn vì chưa publish. Lỗi server bất thường trả 500 INTERNAL_ERROR, không trả chi tiết SQL.

## 2. Liên hệ giữa sơ đồ tổng quan và chi tiết

| Tổng quan | Use case chi tiết |
| --- | --- |
| UC-01 Đăng ký | ST-01 nhánh đăng ký |
| UC-02 Đăng nhập/hồ sơ | ST-01 nhánh đăng nhập; Instructor/Admin cũng dùng login/me |
| UC-03 Catalog/outline | ST-02 |
| UC-04 Ghi danh/My Courses | ST-03–04 |
| UC-05 Học video/tiến độ | ST-05–08 |
| UC-06 Quiz/kết quả/lịch sử | ST-09–14 |
| UC-07 Biên soạn nội dung | AU-01–04, AU-11 |
| UC-08 Biên soạn quiz | AU-05 |
| UC-09 Analytics/Risk | AU-08–10 |
| UC-10 Tiến độ học viên | AU-07; AU-06 bổ sung preview/kết quả |

## 3. Nhóm học viên — ST-01 đến ST-14

### ST-01 — Đăng ký, đăng nhập và xem hồ sơ

- **Actor:** người học mới ở register; cả ba vai trò ở login/me.
- **Tiền điều kiện:** dữ liệu đăng ký/đăng nhập đúng cấu trúc; login cần account đã tồn tại và active.
- **Đầu vào/API:** POST `/auth/register` (name,email,password); POST `/auth/login` (email,password); GET `/auth/me` với Bearer JWT.
- **Luồng chính:** (1) register chuẩn hóa email và kiểm hợp lệ, hash mật khẩu, tạo user **student**; (2) login tìm user và kiểm mật khẩu/status; (3) trả access/refresh token và public user theo route; (4) me trả public user được middleware xác thực.
- **Hậu điều kiện:** register thành công 201, lưu password_hash; login/me 200. Public user không chứa hash mật khẩu.
- **Ngoại lệ:** email trùng 409; thông tin đăng nhập sai 401; login account bị suspended trả 403; token/account không hợp lệ khi gọi protected endpoint bị middleware từ chối.
- **Giới hạn:** register không nhận quyền instructor/admin do client tự chọn. Có refresh token trong kết quả không có nghĩa đã có HTTP refresh endpoint. Logout trên client không phải API revoke server.

### ST-02 — Tra cứu catalog và xem outline

- **Actor:** public; cả ba vai trò có thể dùng.
- **Tiền điều kiện:** tham số page/limit hợp lệ; category tùy chọn.
- **API:** GET `/courses`; GET `/courses/{courseId}` với optional auth.
- **Luồng chính:** (1) lấy các khóa published theo phân trang/category; (2) chọn khóa; (3) xem thông tin, module và lesson outline; (4) nếu đã được phép học/preview, course detail có thêm content, asset ready và progress tương ứng.
- **Hậu điều kiện:** chỉ đọc; không tự ghi danh, không tạo progress/Watch Session.
- **Ngoại lệ:** page/limit/UUID sai 400; khóa draft ẩn với người không có quyền tác giả trả 404. Token được gửi kèm vẫn phải hợp lệ, optional auth không biến token sai thành anonymous hợp lệ.
- **Bảo vệ:** public outline không đồng nghĩa public storageUrl/content/tiến độ học viên.

### ST-03 — Ghi danh khóa học

- **Actor:** Student đã xác thực.
- **Tiền điều kiện:** course published, chưa có enrollment cho cặp student/course.
- **API:** POST `/courses/{courseId}/enroll`; identity lấy từ JWT, không nhận studentId tùy ý.
- **Luồng chính:** (1) kiểm role và course; (2) INSERT enrollment active; (3) trả 201 enrollment.
- **Hậu điều kiện:** tồn tại đúng một enrollment cho cặp khóa/học viên; chưa tự hoàn thành bài hoặc tạo quiz attempt.
- **Ngoại lệ:** non-student 403; course không tồn tại/chưa publish 404; trùng enrollment 409 ALREADY_ENROLLED. Đây không phải API re-enroll tự chuyển dropped về active.

### ST-04 — Xem khóa của tôi và tiến độ của mình

- **Actor:** Student đã xác thực.
- **API:** GET `/me/courses`; GET `/courses/{courseId}/progress` **không có studentId query**. Course detail cũng trả own progress khi đủ quyền.
- **Luồng chính:** (1) lọc own enrollment active/completed và course published; (2) tính completed/required hiện tại; (3) My Courses đính kèm kết quả quiz submitted mới nhất nếu có; (4) endpoint progress trả đúng course/student cùng summary.
- **Hậu điều kiện:** chỉ đọc; percent khóa là số required hoàn thành chia số required, không có required thì 0 và completed=false.
- **Ngoại lệ:** student truyền studentId bị từ chối; không enrolled hợp lệ 403; khóa không thấy 404; page/limit sai 400. My Courses không dùng best score thay latest quiz result.

### ST-05 — Mở nội dung bài học

- **Actor:** Student đủ điều kiện học; Instructor/Admin dùng preview ở AU-06.
- **Tiền điều kiện:** course published và enrollment active/completed.
- **API:** GET `/courses/{courseId}` là đường UI CourseDetail hiện dùng; GET `/lessons/{lessonId}` là endpoint đọc riêng đã có.
- **Luồng chính:** (1) xác thực/quyền; (2) đọc content/metadata; (3) video chỉ trả videoAsset có URL khi status ready; quiz trả quizId/quizStatus; (4) đính kèm progress của student nếu có.
- **Hậu điều kiện:** không ghi progress chỉ vì GET hoặc chọn lesson.
- **Ngoại lệ:** không enrolled 403 trên endpoint đọc riêng; draft/lesson không thấy 404; asset chưa ready không được thay bằng legacy contentUrl. Endpoint đọc riêng không chấp nhận query tùy ý.
- **Lưu ý:** GET lesson dùng một repeatable-read read-only snapshot; không tự gán đặc tính đó cho mọi query của GET course detail.

### ST-06 — Phát video và resume

- **Actor:** Student; hình Sequence 08.
- **Tiền điều kiện:** ST-05 trả videoAsset ready, duration hợp lệ; media origin truy cập được.
- **Luồng chính:** (1) browser nạp media; (2) sau loadedmetadata, nếu 0<lastPosition<video.duration thì đặt currentTime; (3) học viên play/pause/seek; (4) các sự kiện kích hoạt ST-07 và ST-08 độc lập.
- **Hậu điều kiện:** vị trí resume theo lastPosition, không tính ngược từ percent. Resume đơn thuần không tự ghi progress mới.
- **Ngoại lệ:** lỗi media/asset chưa sẵn sàng là trạng thái player; tải media trực tiếp không phải API proxy video của Express. Không nhận đã xem đủ thời lượng chỉ vì đã seek tới cuối.

### ST-07 — Lưu vị trí và tiến độ video

- **Actor:** Student; frontend tự gọi theo sự kiện học.
- **Tiền điều kiện:** lesson video trong khóa published, enrollment active/completed, asset ready.
- **Đầu vào/API:** POST `/lessons/{lessonId}/progress`, `{watchedSeconds: integer}`; giá trị là **vị trí đầu phát**, từ 0 tới duration DB.
- **Luồng chính:** (1) client lấy floor currentTime; (2) gửi theo chu kỳ 10s khi playing/pause/seeked/ended hoặc cleanup; (3) server khóa dữ liệu, tính percent và ngưỡng 90% thô; (4) UPSERT progress; (5) sync enrollment cùng transaction; (6) COMMIT, log best effort, trả progress.
- **Hậu điều kiện:** percent và completed không giảm; lastPosition có thể giảm do tua ngược. Completion event chỉ khi vừa chuyển completed.
- **Ngoại lệ:** 400 INVALID_PROGRESS với vị trí/lesson/asset không phù hợp; 403 thiếu quyền/enrollment; 404 lesson ẩn. SQL lỗi rollback. Frontend gộp pending mới nhất, retry mạng/5xx sau 5s khi còn mount; 400/403 ngừng tracking. Cleanup không có đảm bảo durable delivery.

### ST-08 — Ghi nhận Watch Time

- **Actor:** Student; hình Sequence 09.
- **Tiền điều kiện:** canTrackProgress=true, content/enrollment/asset hợp lệ; sessionId UUID do tracker tạo.
- **API:** POST `/lessons/{lessonId}/watch-sessions`, `{sessionId}`; PUT `/lessons/{lessonId}/watch-sessions/{sessionId}`, `{sessionWatchSeconds,currentTime,ended?}`.
- **Luồng chính:** (1) mở session gắn JWT student/video; (2) sau ACK bắt đầu đo wall clock playing; (3) dừng cộng khi pause/buffer/seeking; (4) flush counter tích lũy khi heartbeat/sự kiện; (5) server kiểm binding và elapsed+2s, lưu MAX counter/position.
- **Hậu điều kiện:** retry không đếm hai lần; không cập nhật LessonProgress/Enrollment từ luồng này. playbackRate không nhân counter.
- **Ngoại lệ:** counter/vị trí sai 400; thiếu quyền 403; session không thấy 404; binding sai/legacy không marker 409 WATCH_SESSION_CONFLICT. Mọi 4xx dừng tracker; mạng/5xx giữ counter/session để thử lại. Không hứa gửi cuối khi tắt browser.

### ST-09 — Bắt đầu hoặc tiếp tục lượt quiz

- **Actor:** Student; hình Sequence 10 phần đầu.
- **Tiền điều kiện:** course và quiz published, lesson type quiz, enrolled hợp lệ.
- **API:** GET `/quizzes/{quizId}` để đọc đề; POST `/quizzes/{quizId}/attempts` để mở/tiếp tục lượt.
- **Luồng chính:** (1) server khóa course/context/enrollment; (2) nếu có in_progress, trả lại 200; (3) nếu chưa có và còn lượt, INSERT attempt_no kế tiếp; (4) COMMIT rồi trả 201.
- **Hậu điều kiện:** tối đa một in_progress cho cặp quiz/student. Đọc đề cho student ẩn isCorrect.
- **Ngoại lệ:** hết lượt 403 ATTEMPTS_EXHAUSTED; chưa enrolled 403; course/quiz chưa publish hoặc lesson không đúng loại 404. Instructor/Admin không mở lượt học viên bằng API này.

### ST-10 — Nộp bài quiz mới

- **Actor:** Student sở hữu Submission in_progress; hình Sequence 10.
- **Đầu vào/API:** POST `/submissions/{submissionId}/submit`, `{answers:[{questionId,selectedOptionIds:[]}]}`.
- **Tiền điều kiện:** vẫn được phép học quiz lúc nộp, không chỉ lúc mở lượt. Không tin điểm/isCorrect/passed do client gửi.
- **Luồng chính:** (1) kiểm auth/UUID và ownership; (2) khóa context/enrollment/submission; (3) chuẩn hóa/kiểm membership; (4) include ST-11 chấm điểm; (5) lưu bài submitted; (6) include ST-12 cập nhật tiến độ; (7) xây Result theo ST-13/14; (8) COMMIT rồi trả 200.
- **Hậu điều kiện:** answers, lựa chọn, điểm, progress và enrollment cùng commit. Không có Audit sửa điểm hoặc Snapshot tự chạy ở submit.
- **Ngoại lệ:** 400 INVALID_ANSWERS; 403 người không sở hữu/không còn quyền; 404 không thấy; lỗi giữa chừng rollback. Bài đã submitted đi theo hình 11: cùng đáp án trả kết quả không chấm lại; khác đáp án 409 SUBMISSION_LOCKED.

### ST-11 — Chấm điểm tự động

- **Actor kích hoạt:** Student qua ST-10; xử lý nội bộ, không có endpoint grade riêng.
- **Luồng chính:** (1) mỗi câu so tập lựa chọn với toàn bộ tập option đúng; (2) khớp nhận toàn bộ points, còn lại 0; (3) cộng earned/total; (4) score làm tròn hai chữ số; (5) passed dùng earned*100>=total*60 trước làm tròn.
- **Hậu điều kiện:** điểm tổng 0–100; awarded_points lưu trên Answer. Không có partial credit cho multiple-choice; câu bỏ trống 0.
- **Ngoại lệ:** đề không có total hợp lệ bị lỗi và rollback. 59.995% có thể hiển thị 60.00 nhưng không đạt; 60% thô mới đạt. Grading từng câu nằm trong QuizService; helper QuizGrading chỉ phụ trách điều kiện pass/SQL tương ứng.

### ST-12 — Cập nhật tiến độ quiz và trạng thái enrollment

- **Actor kích hoạt:** Student qua ST-10; xử lý nội bộ cùng transaction.
- **Luồng chính:** (1) raw-pass đặt percent=100, completed=true cho lesson quiz; (2) fail không hạ completed/percent đã lưu trước; (3) tính required summary; (4) nếu có required và tất cả completed thì nâng enrollment completed, giữ completed_at cũ nếu đã có.
- **Hậu điều kiện:** nếu bước này lỗi thì submit cũng rollback; không có trường hợp đã trả success rồi mới cố ghi progress nền.
- **Ngoại lệ:** không required thì summary completed=false; optional quiz hoàn thành không tự làm course completed nếu required còn thiếu. Không tự hạ enrollment completed về active.

### ST-13 — Xem kết quả và lịch sử của mình

- **Actor:** Student; tác giả có GET result được phép ở AU-06.
- **API:** GET `/submissions/{submissionId}`; GET `/quizzes/{quizId}/attempts` theo page/limit.
- **Luồng chính:** (1) kiểm context/ownership/quyền học; (2) trả attemptNo/status/score/submittedAt và Result; (3) lịch sử sắp theo attemptNo giảm dần của chính student; (4) extend ST-14 khi đủ reveal.
- **Hậu điều kiện:** chỉ đọc, không chấm lại hay tự mở attempt mới. Result in_progress có thể có score/passed null.
- **Ngoại lệ:** không sở hữu 403; quiz/course không còn cho học có thể 404; không có bài 404. Endpoint attempts không phải lịch sử toàn lớp cho Instructor/Admin.

### ST-14 — Xem đáp án và điểm từng câu

- **Actor:** Student khi đã đủ điều kiện; phần mở rộng ST-13.
- **Điều kiện:** có bất kỳ raw-pass của student/quiz, **hoặc** đã hết maxAttempts và không còn in_progress. Privileged tác giả/admin đọc Result được reveal theo AU-06.
- **Luồng chính:** (1) Result đọc các trạng thái/raw-pass; (2) đặt answersRevealed=true; (3) trả isCorrect và awardedPoints cùng đáp án đã chọn.
- **Hậu điều kiện:** trước reveal các field này bị bỏ, không chỉ bị ẩn bằng CSS. GET quiz definition cho student vẫn ẩn isCorrect; xem lời giải qua Result.
- **Ngoại lệ:** còn lượt và chưa pass thì chỉ có kết quả được sanitize. answersRevealed của Result cũ có thể đổi sau lượt mới; không được nhận cả DTO bất biến chỉ vì score lịch sử không bị sửa.

## 4. Nhóm tác giả/quản trị — AU-01 đến AU-11

Tiền điều kiện chung: JWT/account active; Instructor sở hữu course hoặc Admin. Một số thao tác đã có API nhưng không có màn hình riêng; đặc tả không dùng sự tồn tại API để nhận UI hoàn chỉnh.

### AU-01 — Tạo, sửa, xóa khóa

- **API:** POST `/courses`; PATCH/DELETE `/courses/{courseId}`.
- **Luồng chính:** tạo từ title/description/category/status hợp lệ, lưu actor làm instructor_id; sửa các trường được cho phép; xóa course nếu qua guard lịch sử.
- **Hậu điều kiện:** tạo 201; sửa 200; xóa 204 và include xử lý Audit course.deleted trong cùng transaction.
- **Ngoại lệ:** non-owner 403; không có course 404; input 400; có quiz submission liên quan thì xóa 409 QUIZ_LOCKED. Metadata course vẫn được sửa khi có lịch sử; chỉ các guard cụ thể mới chặn.

### AU-02 — Chuyển trạng thái khóa Draft ↔ Published

- **API:** PATCH `/courses/{courseId}`, body có status.
- **Luồng chính:** khóa course và kiểm lại owner/status; update; nếu status đổi thật, include AU-11 ghi course.published/course.unpublished; COMMIT rồi trả 200.
- **Hậu điều kiện:** mutation và Audit nguyên tử. Unpublish ảnh hưởng quyền học ở request sau, không xóa bài nộp/progress.
- **Ngoại lệ:** giữ nguyên status không sinh Audit mới; tạo course ban đầu published không đi qua event chuyển trạng thái này. Audit lỗi rollback cả đổi status.

### AU-03 — Tạo, sửa, xóa module/lesson

- **API:** POST `/courses/{courseId}/modules`; PATCH/DELETE `/courses/modules/{moduleId}`; POST `/courses/modules/{moduleId}/lessons`; PATCH/DELETE `/courses/lessons/{lessonId}`.
- **Luồng chính:** kiểm course owner, dữ liệu và thứ tự; tạo/sửa các trường hợp lệ; khi xóa kiểm submission trong phạm vi trước khi DELETE.
- **Hậu điều kiện:** tạo 201, sửa 200, xóa 204. required/type là thuộc tính Lesson, không tạo bảng loại bài riêng.
- **Ngoại lệ:** sửa lesson có quiz submission hoặc xóa course/module/lesson chứa lịch sử trả 409 QUIZ_LOCKED. Sửa module không bị khóa chung vì có bài làm. Module/lesson delete không sinh ba event Audit course đã nêu.

### AU-04 — Khai báo và cập nhật metadata video

- **API:** đi cùng POST/PATCH lesson của AU-03, nested `videoAsset`.
- **Luồng chính:** kiểm lesson type video; validate metadata; upsert asset; UI nhận metadata phù hợp. Trạng thái ready/failed được công cụ vận hành kiểm soát.
- **Hậu điều kiện:** video dùng storageUrl và duration của VideoAsset; không fallback contentUrl legacy làm nguồn phát. Khi đổi loại lesson, asset cũ có thể được giữ để không mất watch data.
- **Ngoại lệ:** browser không được tự đặt videoStatus/status; videoAsset cho lesson quiz hoặc contentUrl cho video bị từ chối. Không khẳng định API này đã upload/transcode file hay kiểm nội dung media hoàn chỉnh.

### AU-05 — Biên soạn và publish quiz

- **API:** POST `/lessons/{lessonId}/quiz`; GET/PUT/DELETE `/quizzes/{quizId}`; POST `/quizzes/{quizId}/publish`.
- **Luồng chính:** tạo quiz draft trên lesson quiz chưa có quiz; khai báo title/maxAttempts/questions/options; validate single/multiple và trọng số; publish sau khi đủ câu hợp lệ. Tác giả đọc đề được thấy đáp án đúng.
- **Hậu điều kiện:** tạo 201; update/publish 200; delete 204; publish làm quiz có thể được student học khi course cũng published.
- **Ngoại lệ:** quiz trùng 409 QUIZ_EXISTS; input 400 INVALID_QUIZ; bất kỳ submission đã có khiến update/publish/delete 409 QUIZ_LOCKED. Không vẽ API unpublish quiz riêng vì router không có endpoint đó.

### AU-06 — Preview bài học và xem kết quả được phép

- **API:** GET `/courses/{courseId}`; GET `/lessons/{lessonId}`; GET `/quizzes/{quizId}`; GET `/submissions/{submissionId}`.
- **Luồng chính:** kiểm tác giả/admin theo course; cho preview cả course draft; đọc lesson/quiz hoặc Result thuộc course được phép. Result privileged được reveal đáp án/điểm câu.
- **Hậu điều kiện:** preview không tạo enrollment, LessonProgress, WatchSession hoặc quiz attempt thay student.
- **Ngoại lệ:** instructor khác course 403 hoặc 404 theo endpoint; không có đối tượng 404. Không dùng GET quiz attempts để lấy toàn lớp vì endpoint đó là student-only.

### AU-07 — Xem tiến độ của một học viên

- **API:** GET `/courses/{courseId}/progress?studentId={studentId}`.
- **Tiền điều kiện:** student target có enrollment active/completed trong course; Instructor owner hoặc Admin.
- **Luồng chính:** kiểm quyền course trước; kiểm studentId; đọc enrollment/summary trong cùng read snapshot; trả courseId/studentId/enrollmentStatus/courseProgress.
- **Hậu điều kiện:** chỉ đọc đúng target được phép; không ghi lại trạng thái học.
- **Ngoại lệ:** tác giả thiếu studentId 400; target không enrolled hợp lệ 404; instructor không sở hữu 403. Student dùng endpoint này theo ST-04, không được truyền studentId.

### AU-08 — Xem sáu KPI và bảng học viên

- **API:** GET `/courses/{courseId}/analytics?page=...&limit=...`.
- **Luồng chính:** kiểm course owner/admin; đọc cohort active+completed và nguồn metrics; trả totalStudents, submittedStudentQuizPairs, averageScore, passRate, completionRate, totalWatchTime cùng bảng học viên/phân trang.
- **Hậu điều kiện:** best stored score theo student/quiz phục vụ Analytics; thiếu mẫu số/nguồn trả null theo contract, không bịa 0. Endpoint độc lập flag advanced.
- **Ngoại lệ:** student/non-owner 403; không có khóa 404; page/limit sai 400. Không lấy latestQuizResult của My Courses để thay best score.

### AU-09 — Xem Analytics nâng cao

- **API:** GET `/courses/{courseId}/analytics/overview`; GET `/courses/{courseId}/analytics/videos`; GET `/courses/{courseId}/analytics/quizzes`.
- **Luồng chính:** auth/role/ownership; kiểm feature flag; đọc cùng repeatable-read snapshot và generatedAt; trả module completion/score histogram, video position/drop-off proxy, quiz/question statistics theo DTO tương ứng.
- **Hậu điều kiện:** chỉ đọc; không sinh Snapshot mỗi lần mở Dashboard, không ghi “at-risk” vào DB. Watch Time và position samples/proxy giữ nguồn riêng.
- **Ngoại lệ:** flag off trả 503 ADVANCED_ANALYTICS_DISABLED sau kiểm quyền; invalid query 400; student/non-owner 403; khóa không có 404; lỗi nguồn/SQL bất thường 500 được sanitize. Overview không nhận query page/limit; videos/quizzes nhận page/limit.

### AU-10 — Xem và lọc cảnh báo học viên

- **API:** GET `/courses/{courseId}/risk-students?page=...&limit=...&riskLevel=...`.
- **Luồng chính:** giữ quyền/snapshot/flag của AU-09; cohort enrollment active; tính grace/inactivity/average best quiz score; phân HIGH_RISK/MODERATE_RISK/ON_TRACK; lọc ALL hoặc từng riskLevel; trả reasons, metrics, summary và phân trang.
- **Hậu điều kiện:** cảnh báo là DTO, không phải điểm học vụ hay tự đổi enrollment. completed/dropped không thuộc cohort này.
- **Ngoại lệ:** riskLevel/query sai 400; đủ quyền nhưng flag tắt 503. Missing quiz score giữ null và reason NO_QUIZ_SUBMISSION; không tự đổi thành low score 0. Xem công thức/clock chính xác ở RiskStudents source, không suy heuristic chỉ từ màu UI.

### AU-11 — Ghi Audit cho course mutation

- **Actor kích hoạt:** Instructor/Admin qua mutation hợp lệ; xử lý nội bộ, không có HTTP ghi Audit tùy ý.
- **Đầu vào tin cậy:** actor từ auth; resource_id từ course đã kiểm; action thuộc course.deleted/course.published/course.unpublished.
- **Luồng chính:** nhận PostgreSQL client của mutation; INSERT audit_logs; COMMIT cùng mutation. Khi xóa, log giữ UUID resource logic dù course không còn.
- **Hậu điều kiện:** chỉ ghi cho thao tác thành công thực sự. Không ghi false success khi mutation rollback.
- **Ngoại lệ:** INSERT Audit lỗi làm rollback mutation; no-op status không log mới. Không tự bổ sung sửa điểm/đổi role/job actor hoặc endpoint đọc Audit vào phạm vi này.

## 5. Điểm kiểm khi review tài liệu

1. Ba actor là role trên cùng users; quyền ownership luôn gắn tài nguyên.
2. Chưa đăng nhập chỉ public catalog/outline; preview tác giả không ghi dữ liệu student.
3. Progress vị trí và Watch Time thực là hai API/transaction riêng.
4. Quiz pass dùng điểm thô; không suy từ score đã làm tròn.
5. Gửi lại bài cùng đáp án không ghi đè lịch sử; điểm/reveal là hai khái niệm khác nhau.
6. Audit course nguyên tử với mutation; logger tiến độ best effort sau commit.
7. Capture Snapshot là thao tác vận hành riêng, không được nhận là Dashboard GET tự tạo snapshot.
8. File thiết kế không tự thay trạng thái nghiệm thu issue hay nhận NFR/rollout PASS.
