# ĐẶC TẢ QUY TẮC PHÁT HIỆN SINH VIÊN CÓ NGUY CƠ BỎ CUỘC (AT-RISK DETECTION RULES)

> **Quyết định triển khai Sprint 7 (Quân, 08/11/2026):** dùng [contract Sprint 7 §6–7](sprint7-contract.md), [OpenAPI thiết kế](openapi-spec.yaml) và [kế hoạch](sprint7-execution-plan.md). Chốt ba mức HIGH_RISK/MODERATE_RISK/ON_TRACK, grace 7 ngày, nguồn cập nhật tiến độ video, best **stored** score aggregate và missing-quiz như contract. Endpoint chưa được triển khai trong PR tài liệu. Phần bên dưới giữ nguồn spec/proposal Sprint 5; enum/query/reasons/DTO nào khác contract mới là tài liệu lịch sử, không dùng đồng thời làm hai contract. Ví dụ aggregate 49.995 có thể tạo từ best stored scores 49.99 và 50.00; không phục dựng raw của một submission đã bị làm tròn. Không đổi kết luận nghiệm thu #38/Sprint 5.

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Phân hệ:** Advanced Scope — Learning Analytics & Student Retention (Mục 7.2 SRS)
- **Tác giả (PO/BA):** Trần Nguyễn Nhật Linh (M5 — Video Analytics Lead)
- **Mã nhiệm vụ:** `PM-AI-01`
- **Phiên bản:** 2.0 (Đồng bộ chính thức Hợp đồng Sprint 7 — 08/11/2026)
- **Tình trạng:** Bản đặc tả quy tắc nghiệp vụ đã chốt theo `docs/sprint7-contract.md`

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
- **Nguồn dữ liệu:** Trường `updated_at` mới nhất trong bảng `lesson_progress` (hoặc `enrolled_at` nếu chưa từng học bài nào).
- **Điều kiện vi phạm ($C_1$):**
  $$\text{last\_activity\_at} < (\text{CURRENT\_TIMESTAMP} - \text{INTERVAL '7 days'})$$
  *(Sinh viên không có hoạt động học tập nào trong hơn 7 ngày thực tế).*
- **Ví dụ kiểm chứng biên thời gian:**
  - $\Delta t = 7 \text{ ngày } 0 \text{ giờ } 0 \text{ giây} \implies$ Không vi phạm $C_1$.
  - $\Delta t = 7 \text{ ngày } 0 \text{ giờ } 1 \text{ giây} \implies$ **Vi phạm $C_1$** (so sánh trực tiếp timestamp, không làm tròn xuống ngày).

### 2.2 Tiêu chí 2: Năng lực tiếp thu kiến thức (Quiz Performance Indicator)
- **Định nghĩa:** Điểm số trung bình cộng dựa trên **Điểm số cao nhất (Best Score)** của từng bài Quiz mà sinh viên đã nộp trong khóa học (đồng bộ với quy tắc tính toán Analytics PR #109).
- **Nguồn dữ liệu:** Bảng `submissions` trạng thái `submitted`, lấy `MAX(score)` theo từng `(student_id, quiz_id)`.
- **Công thức:**
  $$\overline{Score}_{raw} = \frac{\sum \text{best\_score các bài quiz đã nộp}}{\text{Tổng số bài quiz đã nộp}}$$
- **Điều kiện vi phạm ($C_2$):**
  $$\overline{Score}_{raw} < 50.0 \text{ điểm}$$
  *(Xét trên giá trị thực tế trước khi làm tròn, chỉ làm tròn 2 chữ số thập phân khi hiển thị).*
- **Ví dụ kiểm chứng biên điểm số:**
  - Sinh viên làm Quiz 1 được 0đ, làm lại lần 2 được 80đ $\implies$ Điểm tính toán là $80.0 \ge 50.0 \implies$ Không vi phạm $C_2$.
  - Điểm trung bình thực tế $\overline{Score}_{raw} = 49.995$ (hiển thị làm tròn là $50.00$) nhưng $49.995 < 50.0 \implies$ **Vi phạm $C_2$**.
  - Điểm trung bình thực tế $\overline{Score}_{raw} = 50.000 \implies$ Không vi phạm $C_2$.

---

## 3. MA TRẬN PHÂN LOẠI NGUY CƠ (RISK CLASSIFICATION MATRIX)

> **Ghi chú về phạm vi & Đề xuất nghiệp vụ (PO/BA Proposal):**
> - **Quy tắc cốt lõi (Core AC #38):** Phân loại `HIGH_RISK` khi đồng thời thỏa mãn không học > 7 ngày và điểm quiz < 50%.
> - **Đề xuất mở rộng (Business Proposal - M5):** Bổ sung phân tầng `MODERATE_RISK`, `ON_TRACK` và cơ chế ân hạn 7 ngày đầu cho học viên mới nhằm tăng độ mịn cho dữ liệu phân tích và tránh báo động giả (False Positive). Đề xuất này làm tài liệu tham khảo cho Sprint 6/7.

| Mức độ cảnh báo (`riskLevel`) | Điều kiện kích hoạt | Mã nhãn UI | Ý nghĩa nghiệp vụ |
|:---|:---|:---:|:---|
| **`HIGH_RISK`** *(Trọng tâm)* | **Thỏa mãn ĐỒNG THỜI cả $C_1$ VÀ $C_2$**<br>(Không học video > 7 ngày **VÀ** Điểm Quiz TB < 50%) | 🔴 Đỏ | **Nguy cơ bỏ cuộc rất cao.** Sinh viên vừa mất kết nối với bài giảng vừa có kết quả thi kém. Cần gửi email nhắc nhở ngay. |
| **`MODERATE_RISK`** *(Cảnh báo nhẹ)* | **Chỉ thỏa mãn $C_1$ HOẶC chỉ thỏa mãn $C_2$**<br>- Case A: Không học > 7 ngày nhưng điểm tốt ($\ge 50\%$).<br>- Case B: Vẫn học đều nhưng điểm thi kém ($< 50\%$). | 🟡 Vàng | **Cần lưu ý theo dõi.** Có thể học viên đang bận việc riêng hoặc đang gặp khó khăn với một phần kiến thức cụ thể. |
| **`ON_TRACK`** *(An toàn)* | **Không vi phạm cả $C_1$ lẫn $C_2$**<br>(Học trong vòng 7 ngày gần nhất **VÀ** Điểm Quiz TB $\ge 50\%$) | 🟢 Xanh | **Học tập bình thường / Tích cực.** Không cần can thiệp. |

---

## 4. QUY TẮC XỬ LÝ NGOẠI LỆ (EDGE CASES & FALLBACK RULES)

Để tránh gắn nhãn sai (False Positive) làm phiền giảng viên, hệ thống áp dụng các luật loại trừ:

1. **Học viên mới đăng ký (Fresh Enrollment):**
   - Sinh viên có `enrolled_at >= (CURRENT_TIMESTAMP - INTERVAL '7 days')` được hưởng thời gian ân hạn làm quen khóa học (Grace Period).
   - **Xử lý trong API:** Vẫn được trả về trong danh sách kết quả nhưng **mặc định xếp loại `ON_TRACK`** (không đánh giá vi phạm $C_1$), kèm lý do trong mảng reasons: `NEW_ENROLLMENT_GRACE_PERIOD`.
   - - **Ví dụ kiểm chứng biên ân hạn:** Sinh viên đăng ký đúng 7 ngày trước (`enrolled_at = CURRENT_TIMESTAMP - INTERVAL '7 days'`), dù chưa xem video và điểm Quiz trung bình chỉ đạt 40.0% ($< 50\%$) $\implies$ **Vẫn được xếp loại `ON_TRACK`** do thỏa điều kiện ân hạn $\le 7$ ngày, kèm lý do `NEW_ENROLLMENT_GRACE_PERIOD`.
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
- **Cơ chế Feature Flag:** Nếu biến môi trường `ADVANCED_ANALYTICS_ENABLED = false`, API trả về mã lỗi HTTP 503 `ADVANCED_ANALYTICS_DISABLED` **chỉ sau khi** đã hoàn tất xác thực danh tính (JWT) và kiểm tra quyền sở hữu (Ownership).

### 5.2 Tham số yêu cầu (Request Parameters)

- **Path Parameter:**
  - `courseId` (string, UUID, bắt buộc): Mã định danh khóa học cần tra cứu.
- **Query Parameters (Hỗ trợ phân trang & lọc):**
  - `page` (integer, optional, default: `1`, min: `1`): Trang hiện tại.
  - `limit` (integer, optional, default: `20`, min: `1`, max: `100`): Số lượng sinh viên trên mỗi trang (đồng bộ chuẩn `openapi-spec.yaml`).
  - `riskLevel` (string, optional, enum: `[HIGH_RISK, MODERATE_RISK, ALL]`, default: `ALL`):
    - `HIGH_RISK`: Chỉ lọc sinh viên có nguy cơ cao.
    - `MODERATE_RISK`: Chỉ lọc sinh viên có nguy cơ trung bình.
    - `ALL`: Trả về toàn bộ danh sách học viên active (gồm cả `ON_TRACK`), sắp xếp ưu tiên nguy cơ từ cao xuống thấp.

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
      "enrolledAt": "2026-09-15T08:30:00.000000Z",
      "riskLevel": "HIGH_RISK",
      "reasons": [
        "NO_VIDEO_ACTIVITY_OVER_7_DAYS",
        "AVERAGE_QUIZ_SCORE_BELOW_50"
      ],
      "metrics": {
        "daysInactive": 9,
        "lastActivityAt": "2026-10-08T14:20:00.000000Z",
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
      "enrolledAt": "2026-09-20T10:00:00.000000Z",
      "riskLevel": "MODERATE_RISK",
      "reasons": [
        "NO_VIDEO_ACTIVITY_OVER_7_DAYS"
      ],
      "metrics": {
        "daysInactive": 8,
        "lastActivityAt": "2026-10-09T09:15:00.000000Z",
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
2. `reasons`: Mảng chứa mã nguyên nhân vi phạm:
   - `NO_VIDEO_ACTIVITY_OVER_7_DAYS`: Không có hoạt động học tập quá 7 ngày.
   - `AVERAGE_QUIZ_SCORE_BELOW_50`: Điểm trung bình (best score) các bài kiểm tra < 50.0.
   - `NEW_ENROLLMENT_GRACE_PERIOD`: Đang trong thời gian ân hạn 7 ngày đầu kể từ lúc đăng ký.
3. `metrics`: Các chỉ số chi tiết minh chứng:
   - `daysInactive`: Số ngày không học (dạng số nguyên/thập phân để tham khảo hiển thị).
   - `lastActivityAt`: Mốc thời gian tương tác gần nhất (hoặc `enrolledAt` nếu chưa từng học).
   - `averageQuizScore`: Điểm trung bình tốt nhất (best score) các quiz đã nộp (làm tròn 2 chữ số thập phân khi hiển thị; trả về `null` nếu chưa nộp quiz nào).
   - `completedQuizCount`: **Số lượng bài Quiz bắt buộc sinh viên đã ĐẠT** (từng đạt điểm thực $\ge 60\%$, tức bài học quiz bắt buộc có `completed = true`).
   - `totalQuizCount`: **Tổng số bài Quiz BẮT BUỘC** (`required = true`) hiện có trong khóa học.
   - `courseProgress`: Object tiến độ tổng thể kế thừa từ DTO `CourseProgressSummary` của Sprint 5.

### 6.3 Phản hồi lỗi chuẩn hóa (Error Responses)
Tuân thủ 100% quy chuẩn `{ code, message, requestId }`:
- **`400 Bad Request`:** Tham số truy vấn `page`, `limit` hoặc `riskLevel` không hợp lệ (`INVALID_QUERY_PARAMS`).
- **`401 Unauthorized`:** Chưa truyền JWT token hoặc token hết hạn (`AUTH_REQUIRED`).
- **`403 Forbidden`:** Giảng viên không phải chủ sở hữu của khóa học (`FORBIDDEN_COURSE_ACCESS`).
- **`404 Not Found`:** `courseId` không tồn tại trong hệ thống (`COURSE_NOT_FOUND`).
- **`500 Internal Server Error`:** Lỗi xử lý dữ liệu bất thường hoặc sự cố máy chủ (`INTERNAL_ERROR`).

---

## 7. ĐẶC TẢ THUẬT TOÁN TRUY VẤN SQL TỐI ƯU (BACKEND REFERENCE)

Để đảm bảo hiệu năng và không gây nghẽn cho Database, câu truy vấn At-risk được thiết kế chạy dạng **Read-only Aggregation** sử dụng Common Table Expressions (CTE), liên kết trực tiếp trên các bảng sẵn có mà không cần tạo thêm bảng mới:

```sql
-- Tham số đầu vào: :courseId, :now = CURRENT_TIMESTAMP
WITH active_learners AS (
    -- 1. Lấy toàn bộ sinh viên đang học (active), không loại trừ người dưới 7 ngày
    SELECT 
        e.student_id,
        u.name AS student_name,
        u.email AS student_email,
        e.enrolled_at,
        -- Kiểm tra xem có đang trong thời gian ân hạn 7 ngày đầu không
        (e.enrolled_at >= (:now - INTERVAL '7 days')) AS is_fresh_enrollment
    FROM enrollments e
    JOIN users u ON e.student_id = u.id
    WHERE e.course_id = :courseId
      AND e.status = 'active'
),
video_inactivity AS (
    -- 2. Tính thời điểm học gần nhất và so sánh chính xác theo interval
    SELECT 
        al.student_id,
        COALESCE(MAX(lp.updated_at), al.enrolled_at) AS last_activity_at,
        -- So sánh chính xác theo interval (không dùng EXTRACT(DAY) để tránh làm tròn xuống)
        (COALESCE(MAX(lp.updated_at), al.enrolled_at) < (:now - INTERVAL '7 days')) AS is_inactive_over_7_days,
        ROUND(EXTRACT(EPOCH FROM (:now - COALESCE(MAX(lp.updated_at), al.enrolled_at))) / 86400.0, 1) AS days_inactive
    FROM active_learners al
    LEFT JOIN lessons l ON l.module_id IN (SELECT id FROM modules WHERE course_id = :courseId) AND l.type = 'video'
    LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.student_id = al.student_id
    GROUP BY al.student_id, al.enrolled_at
),
quiz_performance AS (
    -- 3. Tính điểm trung bình tốt nhất (Best Score) theo từng quiz đã nộp
    SELECT 
        al.student_id,
        COUNT(sub.quiz_id) AS submitted_quiz_count,
        -- Điểm trung bình thô (chưa làm tròn) dùng để so ngưỡng < 50.0
        AVG(sub.best_score) AS avg_quiz_score_raw,
        -- Điểm hiển thị làm tròn 2 chữ số thập phân
        ROUND(AVG(sub.best_score), 2) AS avg_quiz_score_display
    FROM active_learners al
    LEFT JOIN (
        -- Lấy best score của từng sinh viên trên mỗi quiz thuộc khóa học
        SELECT s.student_id, qz.id AS quiz_id, MAX(s.score) AS best_score
        FROM submissions s
        JOIN quizzes qz ON s.quiz_id = qz.id
        JOIN lessons ls ON qz.lesson_id = ls.id
        JOIN modules md ON ls.module_id = md.id
        WHERE md.course_id = :courseId AND s.status = 'submitted'
        GROUP BY s.student_id, qz.id
    ) sub ON al.student_id = sub.student_id
    GROUP BY al.student_id
),
quiz_progress_summary AS (
    -- 4. Đếm số quiz bắt buộc đã hoàn thành (từng đạt >= 60%)
    SELECT 
        al.student_id,
        COUNT(lp.lesson_id) FILTER (WHERE lp.completed = true) AS completed_quiz_count,
        (SELECT COUNT(ls.id) 
         FROM lessons ls 
         JOIN modules md ON ls.module_id = md.id 
         WHERE md.course_id = :courseId AND ls.type = 'quiz' AND ls.required = true) AS total_required_quizzes
    FROM active_learners al
    LEFT JOIN lessons l ON l.module_id IN (SELECT id FROM modules WHERE course_id = :courseId) AND l.type = 'quiz' AND l.required = true
    LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.student_id = al.student_id
    GROUP BY al.student_id
)
-- 5. Đánh giá phân loại nguy cơ và sắp xếp
SELECT 
    al.student_id,
    al.student_name,
    al.student_email,
    al.enrolled_at,
    vi.last_activity_at,
    vi.days_inactive,
    qp.avg_quiz_score_display AS average_quiz_score,
    qps.completed_quiz_count,
    qps.total_required_quizzes,
    CASE 
        -- Học viên mới đăng ký <= 7 ngày: Mặc định ON_TRACK (Ân hạn)
        WHEN al.is_fresh_enrollment THEN 'ON_TRACK'
        -- HIGH_RISK: Đồng thời không học > 7 ngày VÀ điểm TB thực < 50.0
        WHEN vi.is_inactive_over_7_days AND qp.avg_quiz_score_raw IS NOT NULL AND qp.avg_quiz_score_raw < 50.0 THEN 'HIGH_RISK'
        -- MODERATE_RISK: Vi phạm một trong hai điều kiện
        WHEN vi.is_inactive_over_7_days OR (qp.avg_quiz_score_raw IS NOT NULL AND qp.avg_quiz_score_raw < 50.0) THEN 'MODERATE_RISK'
        -- ON_TRACK: Không vi phạm
        ELSE 'ON_TRACK'
    END AS risk_level
FROM active_learners al
JOIN video_inactivity vi ON al.student_id = vi.student_id
LEFT JOIN quiz_performance qp ON al.student_id = qp.student_id
LEFT JOIN quiz_progress_summary qps ON al.student_id = qps.student_id
ORDER BY 
    CASE 
        WHEN vi.is_inactive_over_7_days AND qp.avg_quiz_score_raw < 50.0 AND NOT al.is_fresh_enrollment THEN 1
        WHEN (vi.is_inactive_over_7_days OR qp.avg_quiz_score_raw < 50.0) AND NOT al.is_fresh_enrollment THEN 2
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
