# ĐẶC TẢ QUY TẮC PHÁT HIỆN SINH VIÊN CÓ NGUY CƠ BỎ CUỘC (AT-RISK DETECTION RULES)

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Phân hệ:** Advanced Scope — Learning Analytics & Student Retention (Mục 7.2 SRS)
- **Tác giả (PO/BA):** Trần Nguyễn Nhật Linh (M5 — Video Analytics Lead)
- **Mã nhiệm vụ:** `PM-AI-01`
- **Phiên bản:** 1.0 (Sprint 5 Baseline)
- **Tình trạng:** Bản đặc tả quy tắc nghiệp vụ (Chờ phản hồi để thiết kế API)

---

## 1. MỤC TIÊU & NGUYÊN TẮC THIẾT KẾ (BUSINESS GOALS & PRINCIPLES)

### 1.1 Mục tiêu nghiệp vụ
- **Cảnh báo sớm (Early Warning System):** Tự động lọc và gắn nhãn những sinh viên có dấu hiệu chán học, tụt lại phía sau hoặc có nguy cơ bỏ dở khóa học, giúp Giảng viên chủ động nhắc nhở và can thiệp kịp thời.
- **Tính minh bạch & Giải thích được (Explainable Rule-based):** Sử dụng thuật toán luật (Heuristic / Rule-based) tường minh thay vì hộp đen (Black-box AI phức tạp), giúp Giảng viên hiểu rõ **chính xác vì sao sinh viên bị cảnh báo** (do lười xem video hay do điểm kiểm tra quá thấp).

### 1.2 Nguyên tắc cô lập luồng lõi (Non-blocking & Graceful Degradation — Mục 7.2 SRS)
- **Độc lập tuyệt đối:** Module cảnh báo At-risk là tính năng nâng cao (Advanced Scope), **hoàn toàn không can thiệp** vào luồng nghiệp vụ lõi (Xem video, Làm bài quiz, Cập nhật tiến độ).
- **Không gây nghẽn (Zero Overhead):** Thao tác tính toán At-risk không được chèn vào Transaction nộp bài hay sự kiện xem video; chỉ tính toán khi Giảng viên gọi API hoặc truy cập Dashboard.
- **Nếu module tắt/lỗi:** Hệ thống LMS cốt lõi vẫn vận hành bình thường 100%.

---

## 2. ĐẶC TẢ THUẬT TOÁN LUẬT (RULE-BASED LOGIC SPECIFICATION)

Hệ thống đánh giá hành vi sinh viên trên từng khóa học cụ thể (`courseId`) dựa trên **2 chiều dữ liệu độc lập**:

```
[Mức độ tương tác Video]   +   [Năng lực học tập (Quiz)]   ──►   [Phân loại Nguy cơ (Risk Level)]
 (Thời gian không học > 7d)         (Điểm TB Quiz < 50%)              (HIGH_RISK / MODERATE / NORMAL)
```

### 2.1 Tiêu chí 1: Mức độ tương tác Video (Video Inactivity Indicator)
- **Định nghĩa:** Khoảng thời gian từ lần tương tác học tập gần nhất đến thời điểm hiện tại.
- **Nguồn dữ liệu:** Trường `updated_at` mới nhất trong bảng `lesson_progress` (hoặc `started_at` trong `watch_sessions`) của cặp `(student_id, course_id)`.
- **Điều kiện vi phạm ($C_1$):**
  $$\Delta t = \text{CURRENT\_TIMESTAMP} - \text{last\_activity\_at} > 7 \text{ ngày}$$
  *(Sinh viên không mở bất kỳ video bài học nào trong hơn 7 ngày liên tục).*

### 2.2 Tiêu chí 2: Năng lực tiếp thu kiến thức (Quiz Performance Indicator)
- **Định nghĩa:** Điểm số trung bình cộng của tất cả các bài Quiz sinh viên đã nộp trong khóa học đó (chỉ tính các lượt nộp hợp lệ trạng thái `SUBMITTED`).
- **Nguồn dữ liệu:** Bảng `submissions` liên kết với các `quizzes` thuộc khóa học.
- **Công thức:**
  $$\overline{Score} = \frac{\sum \text{score các bài nộp}}{\text{Tổng số bài đã nộp}} \quad (\text{Quy đổi thang 100})$$
- **Điều kiện vi phạm ($C_2$):**
  $$\overline{Score} < 50.0 \text{ điểm}$$
  *(Điểm kiểm tra trung bình dưới mức trung bình chuẩn).*

---

## 3. MA TRẬN PHÂN LOẠI NGUY CƠ (RISK CLASSIFICATION MATRIX)

| Mức độ cảnh báo (`riskLevel`) | Điều kiện kích hoạt | Mã nhãn UI | Ý nghĩa nghiệp vụ |
|:---|:---|:---:|:---|
| **`HIGH_RISK`** *(Trọng tâm)* | **Thỏa mãn ĐỒNG THỜI cả $C_1$ VÀ $C_2$**<br>(Không học video > 7 ngày **VÀ** Điểm Quiz TB < 50%) | 🔴 Đỏ | **Nguy cơ bỏ cuộc rất cao.** Sinh viên vừa mất kết nối với bài giảng vừa có kết quả thi kém. Cần gửi email nhắc nhở ngay. |
| **`MODERATE_RISK`** *(Cảnh báo nhẹ)* | **Chỉ thỏa mãn $C_1$ HOẶC chỉ thỏa mãn $C_2$**<br>- Case A: Không học > 7 ngày nhưng điểm tốt ($\ge 50\%$).<br>- Case B: Vẫn học đều nhưng điểm thi kém ($< 50\%$). | 🟡 Vàng | **Cần lưu ý theo dõi.** Có thể học viên đang bận việc riêng hoặc đang gặp khó khăn với một phần kiến thức cụ thể. |
| **`ON_TRACK`** *(An toàn)* | **Không vi phạm cả $C_1$ lẫn $C_2$**<br>(Học trong vòng 7 ngày gần nhất **VÀ** Điểm Quiz TB $\ge 50\%$) | 🟢 Xanh | **Học tập bình thường / Tích cực.** Không cần can thiệp. |

---

## 4. QUY TẮC XỬ LÝ NGOẠI LỆ (EDGE CASES & FALLBACK RULES)

Để tránh gắn nhãn sai (False Positive) làm phiền giảng viên, hệ thống áp dụng các luật loại trừ:

1. **Học viên mới đăng ký (Fresh Enrollment):**
   - Nếu `enrolled_at` chưa quá 7 ngày $\rightarrow$ Mặc định gán nhãn `ON_TRACK` (chưa đủ thời gian 7 ngày để đánh giá bỏ học).
2. **Khóa học chưa có Quiz hoặc Học viên chưa làm bài Quiz nào:**
   - Nếu học viên chưa có bản ghi `submission` nào $\rightarrow$ Không đánh giá tiêu chí $C_2$ là 0 điểm; chỉ theo dõi tiêu chí thời gian $C_1$ (tối đa xếp loại `MODERATE_RISK`, không bao giờ gán `HIGH_RISK` nếu chưa có bài kiểm tra).
3. **Sinh viên đã hoàn thành khóa học (`status = completed`):**
   - Loại bỏ khỏi danh sách quét At-risk, vì học viên đã học xong toàn bộ chương trình.

---

## 5. THIẾT KẾ CHI TIẾT API CONTRACT

### 5.1 Thông tin Endpoint

- **Đường dẫn (URL):** `GET /api/v1/courses/{courseId}/risk-students`
- **Mục đích:** Cung cấp danh sách sinh viên có nguy cơ bỏ cuộc kèm các chỉ số phân tích minh bạch cho Giảng viên sở hữu khóa học hoặc Quản trị viên.
- **Tiêu chuẩn:** RESTful, Contract-First OpenAPI 3.1.
- **Bảo mật:** `bearerAuth` (JWT Token bắt buộc)
- **Phân quyền (RBAC & Ownership):**
  - `admin`: Được phép xem bất kỳ khóa học nào.
  - `instructor`: Bắt buộc phải là chủ sở hữu của khóa học (`courses.instructor_id == currentUser.id`). Nếu không sở hữu $\rightarrow$ Phản hồi `403 Forbidden`.
  - `student` / `guest`: Từ chối truy cập $\rightarrow$ Phản hồi `403 Forbidden` hoặc `401 Unauthorized`.

### 5.2 Tham số yêu cầu (Request Parameters)

- **Path Parameter:**
  - `courseId` (string, UUID, bắt buộc): Mã định danh khóa học cần tra cứu.
- **Query Parameters (Hỗ trợ phân trang & lọc):**
  - `page` (integer, optional, default: `1`, min: `1`): Trang hiện tại.
  - `limit` (integer, optional, default: `20`, min: `1`, max: `100`): Số lượng sinh viên trên mỗi trang (đồng bộ chuẩn `openapi-spec.yaml`).
  - `riskLevel` (string, optional, enum: `[HIGH_RISK, MODERATE_RISK, ALL]`, default: `ALL`): Bộ lọc theo mức độ cảnh báo.

---

## 6. CẤU TRÚC DỮ LIỆU & DTO (DATA TRANSFER OBJECT)

### 6.1 Phản hồi thành công (HTTP 200 OK — `RiskStudentPage`)
Dữ liệu phản hồi kế thừa cấu trúc phân trang chuẩn của hệ thống, đồng thời cung cấp đầy đủ các chỉ số định lượng giúp Giảng viên hiểu rõ lý do cảnh báo (Explainable):

```json
{
  "items": [
    {
      "studentId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "name": "Nguyễn Văn B",
      "email": "student_b@example.com",
      "enrolledAt": "2026-09-15T08:30:00.000Z",
      "riskLevel": "HIGH_RISK",
      "reasons": [
        "NO_VIDEO_ACTIVITY_OVER_7_DAYS",
        "AVERAGE_QUIZ_SCORE_BELOW_50"
      ],
      "metrics": {
        "daysInactive": 9,
        "lastActivityAt": "2026-10-08T14:20:00.000Z",
        "averageQuizScore": 42.50,
        "completedQuizCount": 2,
        "totalQuizCount": 3,
        "courseProgress": {
          "requiredLessons": 10,
          "completedLessons": 3,
          "percent": 30.00,
          "completed": false
        }
      }
    },
    {
      "studentId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "name": "Trần Thị C",
      "email": "student_c@example.com",
      "enrolledAt": "2026-09-20T10:00:00.000Z",
      "riskLevel": "MODERATE_RISK",
      "reasons": [
        "NO_VIDEO_ACTIVITY_OVER_7_DAYS"
      ],
      "metrics": {
        "daysInactive": 8,
        "lastActivityAt": "2026-10-09T09:15:00.000Z",
        "averageQuizScore": 75.00,
        "completedQuizCount": 1,
        "totalQuizCount": 3,
        "courseProgress": {
          "requiredLessons": 10,
          "completedLessons": 4,
          "percent": 40.00,
          "completed": false
        }
      }
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 2
}
```

### 6.2 Mô tả chi tiết các trường trong DTO
1. `riskLevel`: Giá trị phân loại (`HIGH_RISK`, `MODERATE_RISK`, `ON_TRACK`).
2. `reasons`: Mảng chứa các mã nguyên nhân vi phạm cụ thể:
   - `NO_VIDEO_ACTIVITY_OVER_7_DAYS`: Quá 7 ngày không xem video bài học nào.
   - `AVERAGE_QUIZ_SCORE_BELOW_50`: Điểm trung bình các bài kiểm tra < 50.
3. `metrics`: Các chỉ số chi tiết minh chứng:
   - `daysInactive`: Số ngày không tương tác tính từ lần xem video gần nhất đến thời điểm gọi API.
   - `lastActivityAt`: Mốc thời gian tương tác video gần nhất (hoặc `enrolledAt` nếu chưa từng học bài nào).
   - `averageQuizScore`: Điểm trung bình cộng (thang 100) của các bài thi đã nộp (lấy theo điểm cao nhất của từng cặp quiz để đồng bộ với Analytics PR #109; trả về `null` nếu chưa làm bài nào).
   - `courseProgress`: Object tiến độ tổng thể kế thừa từ DTO `CourseProgressSummary` của Sprint 5.

### 6.3 Phản hồi lỗi chuẩn hóa (Error Responses)
Tuân thủ 100% quy chuẩn `{ code, message, requestId }`:
- **`400 Bad Request`:** Tham số truy vấn `page`, `limit` hoặc `riskLevel` không hợp lệ (`INVALID_QUERY_PARAMS`).
- **`401 Unauthorized`:** Chưa truyền JWT token hoặc token hết hạn (`AUTH_REQUIRED`).
- **`403 Forbidden`:** Giảng viên không phải chủ sở hữu của khóa học (`FORBIDDEN_COURSE_ACCESS`).
- **`404 Not Found`:** `courseId` không tồn tại trong hệ thống (`COURSE_NOT_FOUND`).
- **`500 Internal Server Error`:** Lỗi truy vấn tổng hợp dữ liệu tại Backend (`INTERNAL_SERVER_ERROR`).

---

## 7. ĐẶC TẢ THUẬT TOÁN TRUY VẤN SQL TỐI ƯU (BACKEND REFERENCE)

Để đảm bảo hiệu năng và không gây nghẽn cho Database, câu truy vấn At-risk được thiết kế chạy dạng **Read-only Aggregation** sử dụng Common Table Expressions (CTE), liên kết trực tiếp trên các bảng sẵn có mà không cần tạo thêm bảng mới:

```sql
-- Tham số đầu vào: :courseId, :now = CURRENT_TIMESTAMP
WITH active_learners AS (
    -- 1. Lọc các sinh viên đang học (loại trừ đã hoàn thành hoặc đã drop)
    -- Và loại trừ sinh viên mới đăng ký dưới 7 ngày
    SELECT 
        e.student_id,
        u.name AS student_name,
        u.email AS student_email,
        e.enrolled_at
    FROM enrollments e
    JOIN users u ON e.student_id = u.id
    WHERE e.course_id = :courseId
      AND e.status = 'active'
      AND e.enrolled_at <= (:now - INTERVAL '7 days')
),
video_inactivity AS (
    -- 2. Tính thời điểm hoạt động video gần nhất và số ngày không học
    SELECT 
        al.student_id,
        COALESCE(MAX(lp.updated_at), al.enrolled_at) AS last_activity_at,
        EXTRACT(DAY FROM (:now - COALESCE(MAX(lp.updated_at), al.enrolled_at))) AS days_inactive
    FROM active_learners al
    LEFT JOIN lessons l ON l.module_id IN (SELECT id FROM modules WHERE course_id = :courseId) AND l.type = 'video'
    LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.student_id = al.student_id
    GROUP BY al.student_id, al.enrolled_at
),
quiz_performance AS (
    -- 3. Tính điểm trung bình tốt nhất (best score) của các bài Quiz thuộc khóa học
    SELECT 
        al.student_id,
        COUNT(DISTINCT q.id) AS total_quizzes_taken,
        ROUND(AVG(sub.best_score), 2) AS avg_quiz_score
    FROM active_learners al
    JOIN (
        -- Lấy điểm cao nhất của từng sinh viên trên từng bài quiz
        SELECT s.student_id, s.quiz_id, MAX(s.score) AS best_score
        FROM submissions s
        JOIN quizzes qz ON s.quiz_id = qz.id
        JOIN lessons ls ON qz.lesson_id = ls.id
        JOIN modules md ON ls.module_id = md.id
        WHERE md.course_id = :courseId AND s.status = 'submitted'
        GROUP BY s.student_id, s.quiz_id
    ) sub ON al.student_id = sub.student_id
    JOIN quizzes q ON sub.quiz_id = q.id
    GROUP BY al.student_id
)
-- 4. Phân loại mức độ nguy cơ theo Rule-based Heuristics
SELECT 
    al.student_id,
    al.student_name,
    al.student_email,
    al.enrolled_at,
    vi.last_activity_at,
    vi.days_inactive,
    qp.avg_quiz_score,
    qp.total_quizzes_taken,
    CASE 
        -- HIGH_RISK: Đồng thời không học > 7 ngày VÀ điểm TB < 50 (hoặc có điểm < 50)
        WHEN vi.days_inactive > 7 AND qp.avg_quiz_score IS NOT NULL AND qp.avg_quiz_score < 50.0 THEN 'HIGH_RISK'
        -- MODERATE_RISK: Vi phạm một trong hai điều kiện
        WHEN vi.days_inactive > 7 OR (qp.avg_quiz_score IS NOT NULL AND qp.avg_quiz_score < 50.0) THEN 'MODERATE_RISK'
        -- ON_TRACK: Không vi phạm
        ELSE 'ON_TRACK'
    END AS risk_level
FROM active_learners al
JOIN video_inactivity vi ON al.student_id = vi.student_id
LEFT JOIN quiz_performance qp ON al.student_id = qp.student_id
ORDER BY 
    CASE 
        WHEN vi.days_inactive > 7 AND qp.avg_quiz_score < 50.0 THEN 1
        WHEN vi.days_inactive > 7 OR qp.avg_quiz_score < 50.0 THEN 2
        ELSE 3
    END ASC,
    vi.days_inactive DESC;
```

---

## 8. LỘ TRÌNH VÀ RANH GIỚI TRIỂN KHAI (ROADMAP & BOUNDARIES)

1. **Phạm vi Sprint 5:**
   - Hoàn tất tài liệu đặc tả nghiệp vụ và API contract tại `docs/at-risk-rules.md` (Issue `PM-AI-01`).
   - Đóng vai trò làm tài liệu tham chiếu (Reference Spec) cho nhóm, **chưa ép buộc triển khai Backend code ngay trong Sprint 5** để ưu tiên ngân sách thời gian cho 3 luồng demo cốt lõi (Quiz, Course Progress, Basic Dashboard).
2. **Kế hoạch tích hợp Sprint 6 & Sprint 7:**
   - **Backend (Quân — M2):** Hiện thực hóa route `GET /api/v1/courses/{courseId}/risk-students` dựa trên câu query SQL tối ưu ở Mục 7.
   - **Frontend (An — M1):** Nhúng danh sách thẻ cảnh báo sinh viên nguy cơ (gắn badge Đỏ / Vàng) vào bảng quản trị lớp học của Giảng viên (`InstructorAnalyticsDashboard` - UI-08/UI-09).
   - **QA (Tài — M4):** Viết integration test tự động kiểm tra tính chính xác của bộ luật Heuristic trên dữ liệu giả lập.