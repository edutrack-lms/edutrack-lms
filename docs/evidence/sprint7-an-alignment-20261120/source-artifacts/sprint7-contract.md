# Contract Sprint 7 — Analytics nâng cao và At-risk

Ngày chốt thiết kế: 08/11/2026. Quân quyết định theo phạm vi được giao; Linh đối chiếu nghiệp vụ/expected, Tú review nguồn/quyền, An dùng DTO này để chuẩn bị UI. Refs #14, #15, #43, #44, #45, #46, #47, #48.

**Trạng thái:** contract thiết kế trên nhánh chore/sprint7-contract; chưa phải API đã triển khai hoặc hồ sơ đã merge. Các quyết định trong tài liệu này thay các mục “cần chốt” ở kế hoạch khởi động, và thay phần proposal liên quan của at-risk-rules.md/analytics-events.md khi triển khai Sprint 7. Không đổi kết luận hoặc công thức Sprint 5/6.

## 1. Phạm vi và nguyên tắc đã chốt

- Baseline: main sau #148, 1fa32e5480174afbb6274cf430481dc2e242990b. Giữ 001–006, sáu KPI/Snapshot/Audit/Watch đã nghiệm thu.
- Analytics mới là current-state khi đọc, toàn bộ dữ liệu hợp lệ hiện có; không có date range, snapshot history hoặc daily trend. SRS 14.3 mô tả line chart là bố cục đề xuất; không dựng lịch sử hoạt động từ timestamp cập nhật cuối.
- Hoàn thiện module completion, phổ điểm, bảng video và quiz; At-risk theo luật. Dùng chart.js đã có trong frontend; không thêm thư viện biểu đồ thứ hai.
- Không thêm hệ thống event bus, scheduler, gửi email tự động hoặc mô hình học máy. Các mã BE-AI-01/FE-AI-01 giữ để trace issue cũ; nhãn giao diện là “Cảnh báo học viên”.
- Không cần bảng mới hay migration nghiệp vụ để thực hiện contract. Tú chỉ đề xuất migration 007 cho index nếu EXPLAIN trên DB test chứng minh cần; một người sở hữu migration là Tú, Quân review. Không sửa 001–006.
- Các API mới chỉ đọc. Không gọi hàm tính Analytics/risk trong transaction submit/progress/watch. Có thể tắt phần nâng cao bằng cấu hình, LMS lõi và API Analytics cơ bản vẫn hoạt động.

## 2. Tập dữ liệu và số học chung

- Analytics: enrollment active/completed của khóa học; loại dropped khỏi mọi tử số, mẫu số và telemetry liên quan.
- Nội dung: module/lesson/quiz/video hiện còn thuộc khóa học, không phục dựng nội dung bị xóa. Video chỉ tính asset ready, duration >0.
- Quiz Analytics: chỉ submission submitted, best stored score = MAX(submissions.score) mỗi cặp learner/quiz. Điểm chưa có không là 0. Không đổi My Courses latest hoặc raw pass >=60% đã chốt.
- Invariant nguồn điểm: submission submitted trong cohort/phạm vi quiz đang đọc phải có score khác NULL. Schema vẫn cho NULL để hỗ trợ in_progress; không thêm migration/backfill. Nếu gặp submitted/NULL, các API dùng điểm (overview/quizzes/risk) dừng response với HTTP500 INTERNAL_ERROR trong cùng read transaction, không ép thành0, bỏ mẫu âm thầm hoặc dùng reason NO_QUIZ_SUBMISSION. Kiểm nguồn trước lượt QA/load và sửa dữ liệu qua quy trình riêng nếu phát hiện; API không tự ghi sửa. Video Analytics không phụ thuộc invariant điểm này. Đây là xử lý dữ liệu bất thường cho API Sprint7, không đổi hành vi API Sprint6.
- Tỷ lệ/điểm JSON là number, làm tròn 2 chữ số ở đầu ra; aggregate và so ngưỡng bằng NUMERIC trước làm tròn đầu ra. Dùng cùng quy tắc làm tròn cho expected/API; 0 là dữ liệu thật, null là không có mẫu số/điểm.
- Các count trả 0 khi rỗng; arrays vẫn chứa bins cố định; không trả NaN, Infinity hoặc chuỗi thay số. Keys histogram là 0_20, 20_40, 40_60, 60_80, 80_100; keys position là 0_10, 10_20, ... 90_100.
- Mỗi response có generatedAt = một thời điểm UTC ISO-8601 do server xác định. Thời gian DB legacy TIMESTAMP được diễn giải theo quy ước UTC của ứng dụng. Không dùng đồng hồ client hoặc timezone phiên DB để quyết định risk.
- Quy ước wire format timestamp Sprint 7, chốt bổ sung ngày 19/11/2026: `generatedAt` dùng UTC ISO-8601 với đúng 3 chữ số phần giây (millisecond); `enrolledAt` và `metrics.lastActivityAt` trong row Risk dùng UTC ISO-8601 với đúng 6 chữ số phần giây (microsecond), giữ nguyên độ chính xác nguồn DB. Không ép các mốc DB qua JavaScript Date/millisecond hoặc cắt phần microsecond để khớp expected. Quy ước này không sửa timestamp hay API Sprint 5/6.
- Expected phải ghi đúng wire format đã chốt; giữ nguyên thời điểm và phép tính nghiệp vụ. Fixture A/B/C giữ clock `2026-11-18T14:00:00.000Z`, D giữ `2026-11-18T12:00:00.000Z`; giữ nguyên literal `asOf` và raw/hash binding đã bàn giao, không thêm query clock hay đổi guard đầu vào. Comparator tiếp tục so strict; không normalize/drop các trường thời gian.
- Nếu response dùng nhiều query, đọc trong transaction READ ONLY REPEATABLE READ với cùng instant, bảo đảm count/rows/aggregate đồng nhất trong response. Không hứa hai request riêng có cùng snapshot dữ liệu.

## 3. Module completion và phổ điểm

### 3.1 Module completion

Mỗi module trả moduleId, title, orderIndex, requiredLessons, completedStudents, eligibleStudents, completionRate.

- eligibleStudents = số enrollment active/completed của khóa.
- completedStudents = số học viên có completed=true trên mọi lesson required hiện tại trong module.
- requiredLessons=0: completedStudents=0, completionRate=null, UI “Module chưa có bài bắt buộc”.
- requiredLessons>0 nhưng eligibleStudents=0: completionRate=null.
- Các trường hợp còn lại: completedStudents / eligibleStudents *100.
- Sort module theo orderIndex ASC, id ASC. Không bình quân các phần trăm lesson hoặc module để suy headline toàn khóa.

### 3.2 Phổ điểm

Đơn vị đếm là **cặp học viên/quiz đã submitted**, dùng best stored score như KPI Average Score Sprint 6.

Bins cố định: [0,20), [20,40), [40,60), [60,80), [80,100]. Biên trái gồm, biên phải không gồm; bin cuối gồm 100. So trên best stored score, không làm tròn thêm trước xếp bin.

Response scoreHistogram gồm basis=BEST_STORED_STUDENT_QUIZ_PAIR, sampleCount, bins (key, lower, upper, upperInclusive, count). Tổng count = sampleCount; không có bài nộp: năm count=0, sampleCount=0 và UI “Chưa có bài nộp”. Histogram không bị lọc theo trang học viên hay query lọc tên ở bảng hiện tại.

## 4. Video Analytics và giới hạn Drop-off

### 4.1 Nguồn và mẫu số

Với mỗi video, xét watch_sessions của eligible learners, có tracking_started_at khác null, session_watch_seconds >0, max_position từ 0 tới duration. Đây là **position sample session**, không phải người dùng duy nhất hay xác nhận xem liên tục.

- totalWatchTime: SUM(session_watch_seconds) của mọi eligible session có counter hợp lệ, kể cả 0; null nếu chưa có counter. Giữ semantics Sprint 6.
- positionSampleSessions: số session đủ điều kiện ở trên.
- excludedPositionSessions: số session eligible còn lại không được đưa vào mẫu vị trí; giúp giải thích legacy/start-0/invalid telemetry. Không đưa chúng vào completion/drop-off mẫu số.
- completionSessions: số position sample có max_position*10 >= duration*9.
- videoCompletionRate = completionSessions / positionSampleSessions *100; mẫu số 0 → null.
- UI gọi “Phiên đạt vị trí 90%”; ghi rõ vị trí có thể tăng do tua. Chỉ số này không là chứng nhận thời gian xem hoặc thay lesson_progress.completed.

### 4.2 Drop-off proxy đã chọn

Đáp ứng cách tiếp cận maxPosition trong SRS 14.2 với tên và giới hạn đúng dữ liệu:

- Chia tỷ lệ max_position/duration thành 10 bins [0,10), ... [80,90), [90,100], mỗi session vào đúng một bin.
- positionBins trả key, lowerPercent, upperPercent, upperInclusive, count cho đủ 10 bins. Tổng count = positionSampleSessions.
- dropOffProxy xét 9 bins dưới 90%; chọn bin có count lớn nhất >0. Đồng hạng chọn bin sớm hơn.
- Response dropOffProxy=null nếu không có mẫu dưới 90%. Nếu có: method=MAX_POSITION_SESSION_PROXY, binKey, count, shareOfSample = count/positionSampleSessions*100.
- UI nhãn “Điểm rơi ước tính theo vị trí tối đa”; tooltip ghi rõ có thể chịu ảnh hưởng seek và phiên chưa kết thúc. Không gọi là “điểm thoát thực”, “retention curve” hoặc kết luận người dùng bỏ học ở mốc đó.
- Không dùng ended_at để suy phiên đóng hoàn chỉnh, không backfill giả endpoint/close reason, không thêm lifecycle timeout chỉ để dựng số liệu Sprint 7.

Chốt proxy này là quyết định scope Sprint 7 mới; không nhận metric Drop-off đã có trong #139 hoặc evidence Sprint 6.

## 5. Quiz Analytics

Một row/quiz hiện tại: quizId, lessonId, title, eligibleStudents, attemptedStudents, submittedStudents, submittedAttempts, averageScore, passRate, attemptRate, hardestQuestion.

- attemptedStudents: distinct eligible learner có ít nhất một submission in_progress hoặc submitted của quiz.
- submittedStudents: distinct eligible learner đã submitted; submittedAttempts đếm toàn bộ submission submitted.
- attemptRate = attemptedStudents/eligibleStudents*100; eligibleStudents=0 → null.
- averageScore: AVG(best stored score) của các eligible learners đã submitted quiz đó; rỗng → null.
- passRate: phần trăm learner có ít nhất một submission raw-pass >=60% trong số submittedStudents; tái dùng quy tắc earned points/total points, không dùng score đã làm tròn.
- Question Success Rate: mọi lượt submitted, không chỉ best attempt. Mỗi câu trong đề có một lượt quan sát cho mỗi submitted attempt; thiếu answer được tính không đúng, không bị loại mẫu số. Success khi awarded_points = questions.points và questions.points>0.
- hardestQuestion là câu có successRate thấp nhất (tie orderIndex ASC, id ASC), gồm questionId, orderIndex, correctAttempts, submittedAttempts, successRate. Chưa có lượt submitted hoặc không có câu có points>0 → null. Row title lấy title của lesson quiz theo lựa chọn DTO; schema hiện có cả lessons.title và quizzes.title.
- Analytics chỉ trả id/order/chỉ số; không đưa options.is_correct hay đáp án đúng/đáp án học viên vào DTO mới.

## 6. At-risk — toàn bộ quyết định đã chốt

### 6.1 Cohort và nguồn

- Chỉ enrollment status=active; loại dropped và completed theo trạng thái enrollment. Đây là cohort vận hành của risk; khác cohort eligible của Analytics.
- lastActivityAt = MAX(lesson_progress.updated_at) trên lesson type=video hiện thuộc khóa; chưa có thì enrolledAt. Đây là mốc **cập nhật tiến độ video**, không phải bằng chứng lần phát cuối. UI/reasons dùng tên chính xác; quiz activity không reset tiêu chí này. Tú kiểm quy ước timezone của DB test/target; không tự backfill timestamp legacy chưa rõ nguồn. Fixed asOf dùng clock injection nội bộ cho test, không thêm query cho client tùy chỉnh thời điểm đánh giá.
- Nếu timestamp nguồn ở tương lai: không phát cờ inactive; daysInactive=0. Không chỉnh dữ liệu nguồn.
- averageQuizScore = AVG(MAX(score)) mỗi quiz đã submitted của learner, trên điểm stored NUMERIC; không làm tròn aggregate trước so ngưỡng.
- Có thể đạt aggregate 49.995 từ hai best stored scores 49.99 và 50.00: lowScore=true dù JSON hiển thị 50.00. Một attempt raw=49.995 đã lưu thành 50.00 được tính 50.00; không phục dựng phần số đã mất. Không đổi raw pass của quiz.
- Không có submitted quiz → averageQuizScore=null, lowScore=false và reason NO_QUIZ_SUBMISSION; không tự coi là 0 điểm.
- enrolledAt >= asOf-7*24h → grace=true (đúng 7 ngày còn grace). inactive khi lastActivityAt < asOf-7*24h; lowScore khi aggregate <50.0. So timestamp chính xác, không so daysInactive đã làm tròn.

### 6.2 Phân loại

| Điều kiện | riskLevel | reasons |
|---|---|---|
| grace=true | ON_TRACK | NEW_ENROLLMENT_GRACE_PERIOD; thêm NO_QUIZ_SUBMISSION nếu thiếu điểm; không đưa reasons vi phạm bị grace ghi đè |
| Không grace, inactive và lowScore | HIGH_RISK | NO_VIDEO_PROGRESS_OVER_7_DAYS, AVERAGE_QUIZ_SCORE_BELOW_50 |
| Không grace, chỉ một trong inactive/lowScore | MODERATE_RISK | Mã vi phạm tương ứng; thêm NO_QUIZ_SUBMISSION nếu thiếu điểm |
| Không grace, cả hai false | ON_TRACK | Rỗng hoặc NO_QUIZ_SUBMISSION |

Tên hiển thị ON_TRACK là “Chưa có cảnh báo”, không khẳng định học viên an toàn khi thiếu quiz. HIGH_RISK chỉ là hỗ trợ giảng viên quan sát; không tự khóa học viên, chấm điểm, gửi email hay đưa ra quyết định học vụ.

### 6.3 Trường row

studentId, name, enrolledAt, riskLevel, reasons; metrics gồm lastActivityAt, daysInactive (2 decimals, chỉ để hiển thị), averageQuizScore nullable, submittedQuizCount, courseProgress (requiredLessons/completedLessons/percent/completed theo Sprint 5). Không thêm email nếu UI không cần.

risk endpoint mặc định riskLevel=ALL, sort HIGH_RISK → MODERATE_RISK → ON_TRACK, rồi lastActivityAt ASC, studentId ASC. total là số row sau filter, trước pagination. summary={activeStudents,highRisk,moderateRisk,onTrack} tính toàn cohort trước filter/page; tổng ba mức = activeStudents.

## 7. API mới và quyền

Prefix /api/v1. Giữ nguyên GET /courses/{courseId}/analytics và DTO/KPI cũ; thêm bốn GET:

| Endpoint | Query | Response |
|---|---|---|
| /courses/{courseId}/analytics/overview | Không có | courseId, generatedAt, eligibleStudents, modules[], scoreHistogram |
| /courses/{courseId}/analytics/videos | page=1, limit=20 | courseId, generatedAt, items[] theo §4, page, limit, total |
| /courses/{courseId}/analytics/quizzes | page=1, limit=20 | courseId, generatedAt, items[] theo §5, page, limit, total |
| /courses/{courseId}/risk-students | page=1, limit=20, riskLevel=ALL | courseId, generatedAt, summary, items[] theo §6, page, limit, total |

- page: integer>=1; limit: integer1–100. Reject malformed/repeated/array/object values. Chưa có search/date/bin-width/sort tùy ý.
- Video/quiz rows sort module.orderIndex, lesson.orderIndex, lesson.id, asset/quiz.id ASC. Page ngoài phạm vi: items=[], giữ total.
- JWT bắt buộc; student bị403. Instructor chỉ course của mình; admin được đọc mọi course. Guest/expired401. Thực hiện role/path/query validation, course lookup và ownership trước khi đọc aggregate.
- Dùng mã hiện có: INVALID_UUID/INVALID_REQUEST400; FORBIDDEN403; NOT_FOUND404; lỗi server INTERNAL_ERROR500 theo {code,message,requestId}. Không đưa SQL/stack/secrets vào error.
- ADVANCED_ANALYTICS_ENABLED mặc định true; cấu hình false làm bốn endpoint mới trả503 ADVANCED_ANALYTICS_DISABLED sau auth/ownership; không ảnh hưởng endpoint cũ, watch/progress/quiz.
- Query parameter hóa, aggregate theo tập; không gọi summary một lần mỗi learner. Dùng read snapshot nhất quán; không cache kết quả chứa dữ liệu learner giữa các course/user.

## 8. UI và dữ liệu mẫu

- #14 là UI-08 Analytics + UI-10 Responsive; không tạo một trang UI-10 khác.
- Chart.js đã có: bar module, histogram và video position bins; bảng quiz và bảng video. Data series lấy từ API server, không tính từ trang student đang tải.
- Tab/cụm riêng At-risk ở Dashboard cho owner/admin; filter ALL/HIGH_RISK/MODERATE_RISK/ON_TRACK. Khi module risk lỗi, KPI/biểu đồ khác vẫn dùng được.
- Mỗi request có loading, empty, error/retry riêng. Không gộp lỗi503/mạng thành empty; không biến null thành0. Đổi course bỏ response cũ hoặc bỏ qua kết quả stale.
- Check desktop 1440, tablet 768 và mobile 375px; màn hình không tràn ngang toàn trang; bảng có vùng cuộn riêng. Chart có nhãn/số hoặc bảng đọc được.
- data-testid tối thiểu: analytics-module-chart, analytics-score-histogram, analytics-video-table, analytics-quiz-table, analytics-position-chart, risk-students-table, risk-level-filter, risk-summary, advanced-loading, advanced-empty, advanced-error, advanced-retry. Cấu trúc row dùng data-student-id/data-video-id/data-quiz-id.
- An dùng DTO trong tài liệu này và mock tự lập từ contract; mock phải được đánh dấu, không trình thành evidence API thật. Linh bàn giao fixtures/expected chính thức độc lập.

## 9. Phạm vi chưa phải kết quả hoàn thành

Contract không phải evidence pass. [OpenAPI](openapi-spec.yaml) đã mô tả bốn API/schema mới với trạng thái planned; [DTO mẫu](examples/sprint7-responses.json) dùng cho UI/mock, không phải official expected hoặc seed. Implementation/tests/feature flag mới cần hoàn thiện trong PR #43/#44. Linh đồng bộ phần nội dung spec cũ theo các quyết định trên, không phải đặt lại câu hỏi “chọn phương án nào”. Nếu phát hiện mâu thuẫn kỹ thuật hoặc nghiệp vụ với nguồn đã chấp nhận, ghi ví dụ cụ thể trong issue; Quân xử lý delta và nhóm tiếp tục phần không phụ thuộc.

Target rollout, cấu hình credential riêng, tài nguyên máy load và lịch rảnh thật của các thành viên chưa được cung cấp. Kế hoạch dùng ngày tương đối và các điều kiện môi trường; không tự nhận đã được cấp tài nguyên hoặc cho phép ghi lên môi trường chung.
