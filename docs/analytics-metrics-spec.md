# ĐẶC TẢ CÔNG THỨC SỐ LIỆU PHÂN TÍCH & 3 BỘ DỮ LIỆU MẪU ĐỐI CHỨNG (ANALYTICS METRICS SPECIFICATION & GROUND TRUTH DATASETS)

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Phân hệ:** Learning Analytics, Khung Dashboard biểu đồ & AnalyticsSnapshot (Sprint 6)
- **Tác giả:** Trần Nguyễn Nhật Linh (M5 — PO/BA & Video Analytics Lead)
- **Mã nhiệm vụ:** `PM-METRIC-01` (Issue `#42`)
- **Tài liệu tham chiếu:** `docs/SRS_Topic_16.md` (Mục 14), `docs/analytics-events.md`, `backend/SPRINT5_HANDOFF.md`, `docs/openapi-spec.yaml`
- **Mốc code baseline:** `main` @ `1fadaa9cd446b41acee59742d223c5aaf0d03db6`

---

## 1. MỤC TIÊU & PHẠM VI SPRINT 6

1. **Mục tiêu:**
   - Chuẩn hóa định nghĩa toán học, nguồn dữ liệu và cách hiển thị cho toàn bộ chỉ số phân tích của khóa học.
   - Cung cấp 3 bộ dữ liệu mẫu có kết quả tính tay (Ground Truth) để Backend (Quân) viết câu truy vấn, Frontend (An) hiển thị giao diện và QA (Tài) đối chứng kiểm thử độc lập.
   - Thiết lập chuẩn dữ liệu lưu trữ ảnh chụp định kỳ `AnalyticsSnapshot` và pipeline thu thập thời gian xem video thực tế (`Watch Time`).
2. **Ranh giới phân hệ (Scope Boundaries):**
   - **Phạm vi Sprint 6:** Tính toán các chỉ số tổng hợp lớp học cơ bản (`Completion Rate`, `Average Quiz Score`, `Quiz Pass Rate`, `Total Watch Time`), hiển thị thẻ KPI Cards, dựng khung biểu đồ phân bố, và lưu trữ snapshot theo chu kỳ ngày.
   - **Chuyển tiếp Sprint 7:** Biểu đồ đường cong điểm rơi chi tiết (Drop-off Curve), biểu đồ phân tích tương tác nâng cao và tính năng cảnh báo sinh viên nguy cơ (`risk-students`).

---

## 2. QUY CHUẨN & NGUYÊN TẮC TÍNH TOÁN CHUNG

| Quy tắc | Chi tiết chuẩn hóa |
|:---|:---|
| **Múi giờ chuẩn** | Toàn bộ chu kỳ ngày của Snapshot và mốc thời gian phân tích sử dụng **`Asia/Ho_Chi_Minh`** (UTC+7, chu kỳ ngày tính từ `[00:00:00, 24:00:00)`). |
| **Quy tắc làm tròn** | - Tỷ lệ phần trăm (`Completion Rate`, `Pass Rate`): Làm tròn **2 chữ số thập phân** khi hiển thị (VD: `66.67%`).<br>- Điểm trung bình (`Average Score`): Tính trên điểm cao nhất đã lưu (`bestScore` dạng số làm tròn 2 chữ số thập phân).<br>- Điều kiện đạt bài Quiz: So sánh trên **điểm thô chưa làm tròn** ($\text{earnedPoints} \times 100 \ge \text{totalPoints} \times 60$). |
| **Bản chất Snapshot** | Chụp toàn bộ trạng thái tích lũy hiện tại (**Current-State**) tại thời điểm chạy lệnh. Nhãn `[period_start, period_end)` là định danh chu kỳ, **không lọc riêng các hoạt động phát sinh trong kỳ**. Snapshot là bất biến (Frozen) ngay sau lần ghi thành công đầu tiên. |
| **Tách biệt Score** | - **Cá nhân sinh viên (`My Courses`):** Hiển thị điểm của bài nộp gần nhất (`latestScore`).<br>- **Phân tích lớp học (`Course Analytics`):** Chỉ số lớp sử dụng điểm cao nhất (`bestScore`) của từng cặp sinh viên/quiz đã nộp bài. |
| **Xử lý Cold-Start** | Khi chưa có dữ liệu phát sinh (chưa có học viên, chưa có bài nộp, chưa có phiên xem), hệ thống trả về **`null`** (trên UI hiển thị nhãn *"Chưa có dữ liệu"*), tuyệt đối không gán ép về `0` gây sai lệch bản chất thống kê. |

---

## 3. ĐẶC TẢ CHI TIẾT TỪNG CHỈ SỐ (METRICS SPECIFICATION)

### 3.1. Tỷ lệ hoàn thành khóa học (Course Completion Rate)
- **Ý nghĩa:** Tỷ lệ phần trăm học viên đã hoàn thành toàn bộ các bài học bắt buộc trong khóa học.
- **Công thức:**
  $$\text{Completion Rate} = \frac{N_{\text{completed\_students}}}{N_{\text{total\_eligible\_enrollments}}} \times 100\%$$
- **Thành phần công thức:**
  - **Tử số ($N_{\text{completed\_students}}$):** Số lượng sinh viên có trạng thái `enrollments.status = 'completed'` (hoặc đã hoàn thành 100% các bài học có `lessons.required = true`).
  - **Mẫu số ($N_{\text{total\_eligible\_enrollments}}$):** Tổng số bản ghi ghi danh hợp lệ có `enrollments.status IN ('active', 'completed')`. (Loại trừ hoàn toàn trạng thái `dropped`).
- **Nguồn dữ liệu:** Bảng `enrollments`, `courses`, `lessons`, `lesson_progress`.
- **Xử lý ngoại lệ:**
  - Nếu khóa học chưa có sinh viên ghi danh hợp lệ nào ($N_{\text{mẫu}} = 0$) $\implies$ Trả về **`null`**.
  - Nếu khóa học có sinh viên ghi danh nhưng khóa học **chưa có bài học bắt buộc nào** (`required = true`) $\implies$ Trả về **`0.00%`** (chưa ai thỏa mãn điều kiện hoàn thành).

---

### 3.2. Điểm Quiz trung bình của lớp (Class Average Quiz Score)
- **Ý nghĩa:** Đánh giá năng lực tiếp thu kiến thức trung bình của các học viên đã tham gia làm bài kiểm tra trong khóa học.
- **Công thức:**
  $$\overline{\text{Score}}_{\text{class}} = \frac{\sum_{i=1}^{M} \text{best\_score}_{i}}{M}$$
- **Thành phần công thức:**
  - $M$: Tổng số cặp (Sinh viên, Quiz) đã nộp ít nhất 1 bài thi hợp lệ (`submittedStudentQuizPairs` có `submissions.status = 'submitted'`).
  - $\text{best\_score}_{i}$: Điểm số cao nhất đạt được của cặp thứ $i$ (lấy giá trị `MAX(score)` đã lưu trong bảng `submissions`).
- **Nguồn dữ liệu:** Bảng `submissions`, `quizzes`, `lessons`, `modules`.
- **Xử lý ngoại lệ:**
  - Nếu chưa có bất kỳ học viên nào nộp bài ($M = 0$) $\implies$ Trả về **`null`**.
  - Các cặp sinh viên/quiz chưa nộp bài tuyệt đối không tính điểm 0 vào tử số và không tính vào mẫu số.

---

### 3.3. Tỷ lệ đạt Quiz của lớp (Class Quiz Pass Rate)
- **Ý nghĩa:** Tỷ lệ phần trăm các cặp (Sinh viên, Quiz) đã nộp bài đạt yêu cầu chuẩn đầu ra của bài thi.
- **Công thức:**
  $$\text{Quiz Pass Rate} = \frac{M_{\text{passed\_pairs}}}{M} \times 100\%$$
- **Thành phần công thức:**
  - **Tử số ($M_{\text{passed\_pairs}}$):** Số cặp (Sinh viên, Quiz) có ít nhất 1 lượt nộp đạt chuẩn điểm thô: $\text{earnedPoints} \times 100 \ge \text{totalPoints} \times 60$. (Trường hợp điểm thô $59.995\%$ làm tròn thành 60.00 nhưng `passed = false` thì **không được tính vào tử số**).
  - **Mẫu số ($M$):** Tổng số cặp (Sinh viên, Quiz) đã nộp bài (`submittedStudentQuizPairs`).
- **Nguồn dữ liệu:** Bảng `submissions`, `answers`, `questions`, `quizzes`.
- **Xử lý ngoại lệ:**
  - Nếu $M = 0$ $\implies$ Trả về **`null`**.

---

### 3.4. Tổng thời gian xem video thực tế (Total Watch Time)
- **Ý nghĩa:** Tổng thời lượng thực tế mà học viên trong lớp đã tương tác xem bài giảng video, phục vụ đo lường mức độ gắn kết (Engagement).
- **Công thức:**
  $$\text{Total Watch Time} = \sum_{k=1}^{S} \text{session\_watch\_seconds}_{k} \quad (\text{Đơn vị: Giây})$$
- **Thành phần công thức:**
  - $S$: Tổng số phiên xem hợp lệ được ghi nhận qua pipeline theo dõi phiên (`watch_sessions`).
  - $\text{session\_watch\_seconds}_{k}$: Thời gian xem thực tế của phiên thứ $k$. Trong một phiên, chuỗi nhịp tim định kỳ $10\text{s} \rightarrow 20\text{s} \rightarrow 30\text{s}$ được tính là **$30\text{s}$** của phiên đó (loại trừ khoảng pause, buffering và tua nhảy seek).
- **Nguồn dữ liệu:** Bảng `watch_sessions` (hoặc log pipeline được chuẩn hóa tại Sprint 6).
- **Ranh giới kỹ thuật Sprint 6:**
  - Tuyệt đối không suy diễn Watch Time từ vị trí đầu phát (`watchedSeconds`, `last_position`, `max_position`) hay thời lượng `duration`.
  - Nếu khóa học chưa có phiên xem hợp lệ nào được ghi nhận qua pipeline mới $\implies$ Trả về **`null`** (hiển thị *"Chưa có dữ liệu"*).

---

### 3.5. Điểm rơi bài giảng video (Drop-off Point sơ khởi)
- **Ý nghĩa:** Mốc thời gian trong video có tỷ lệ học viên dừng xem cao nhất.
- **Công thức:** Xác định mốc vị trí $T_{\text{drop}}$ có tần suất kết thúc phiên cao nhất dựa trên phân bố `max_position` trong bảng `watch_sessions` của từng video bài giảng.
- **Ranh giới:** Sprint 6 chỉ định nghĩa công thức thu thập; biểu đồ trực quan hóa đường cong rơi rớt chi tiết sẽ triển khai tại Sprint 7.

---

### 3.6. Ma trận Ánh xạ sang Bảng `analytics_snapshots`

Khi thực thi tiến trình chụp ảnh số liệu thủ công định kỳ theo chu kỳ ngày Việt Nam (`[period_start, period_end)`), hệ thống lưu các bản ghi bất biến vào cơ sở dữ liệu:

| `metric_type` | Kiểu giá trị (`metric_value`) | Giá trị khi Cold-start | Ý nghĩa bản ghi |
|:---|:---:|:---:|:---|
| `COMPLETION_RATE` | `DECIMAL(5,2)` | `NULL` | Tỷ lệ hoàn thành khóa học tính đến thời điểm chụp (%) |
| `AVERAGE_QUIZ_SCORE` | `DECIMAL(5,2)` | `NULL` | Điểm trung bình tốt nhất của các cặp đã nộp bài (thang 100) |
| `QUIZ_PASS_RATE` | `DECIMAL(5,2)` | `NULL` | Tỷ lệ cặp bài thi đạt chuẩn $\ge 60\%$ thực tế (%) |
| `TOTAL_WATCH_TIME` | `DECIMAL(10,2)` | `NULL` | Tổng số giây xem video thực tế tích lũy của khóa học |

---

## 4. BA BỘ DỮ LIỆU MẪU ĐỐI CHỨNG TÍNH TAY CHUẨN (GROUND TRUTH DATASETS)

Ba bộ dữ liệu dưới đây là thước đo chuẩn mực (Ground Truth) để đối chứng độc lập giữa Backend API, cơ sở dữ liệu, Snapshot và giao diện Frontend.

---

### 4.1. BỘ DỮ LIỆU 1: KHỞI ĐẦU LẠNH (COLD-START / EMPTY COURSE)
*Kịch bản:* Khóa học mới được tạo, đã xuất bản nhưng chưa có học viên nào ghi danh hoặc học viên mới ghi danh nhưng chưa thực hiện bất kỳ hoạt động nào.

#### A. Dữ liệu đầu vào:
- Khóa học `crs_cold_01`: Có 2 module, gồm 2 bài video (`required = true`), 1 bài quiz (`required = true`, 100đ, đạt từ 60đ).
- Danh sách học viên ghi danh: **0 học viên** (`totalStudents = 0`).

#### B. Kết quả tính tay kỳ vọng (Expected Values):
- $N_{\text{total\_eligible\_enrollments}} = 0 \implies$ **`completionRate` = `null`**.
- $M = 0 \implies$ **`submittedStudentQuizPairs` = `0`**, **`averageScore` = `null`**, **`passRate` = `null`**.
- Phiên xem video: 0 $\implies$ **`totalWatchTime` = `null`**.

#### C. Payload JSON kỳ vọng từ API `GET /api/v1/courses/crs_cold_01/analytics`:
```json
{
  "courseId": "crs_cold_01",
  "totalStudents": 0,
  "completionRate": null,
  "totalWatchTime": null,
  "submittedStudentQuizPairs": 0,
  "averageScore": null,
  "passRate": null,
  "items": [],
  "page": 1,
  "limit": 20,
  "total": 0
}
```

#### D. Bản ghi kỳ vọng trong `analytics_snapshots`:
```sql
-- Chu kỳ: 2026-10-31 00:00:00+07 đến 2026-11-01 00:00:00+07
('crs_cold_01', 'COMPLETION_RATE', NULL, '2026-10-30 17:00:00Z', '2026-10-31 17:00:00Z')
('crs_cold_01', 'AVERAGE_QUIZ_SCORE', NULL, '2026-10-30 17:00:00Z', '2026-10-31 17:00:00Z')
('crs_cold_01', 'QUIZ_PASS_RATE', NULL, '2026-10-30 17:00:00Z', '2026-10-31 17:00:00Z')
('crs_cold_01', 'TOTAL_WATCH_TIME', NULL, '2026-10-30 17:00:00Z', '2026-10-31 17:00:00Z')
```

---

### 4.2. BỘ DỮ LIỆU 2: ĐANG HỌC DỞ DANG (IN-PROGRESS / PARTIAL DATA)
*Kịch bản:* Lớp học có học viên đang học, có bài kiểm tra đã nộp nhưng chưa có ai hoàn thành 100% khóa học; có sinh viên bị trượt kiểm tra và làm lại.

#### A. Dữ liệu đầu vào:
- **Cấu trúc khóa học `crs_prog_02`:**
  - Bài 1: Video A (Thời lượng 600s, `required = true`).
  - Bài 2: Video B (Thời lượng 1200s, `required = false` - Bài tùy chọn).
  - Bài 3: Quiz 1 (Tổng 100đ, đạt từ 60đ, `required = true`).
  - $\implies$ **Tổng số bài bắt buộc ($N_{\text{req}}$) = 2 bài** (Bài 1 và Bài 3). Bài 2 là tùy chọn không tính vào tiến độ.
- **Danh sách 3 sinh viên ghi danh (`status = 'active'`):**
  1. **Sinh viên 1 (`std_01`):**
     - Đã xem Video A đạt 550s/600s ($91.67\% \ge 90\% \implies$ `completed = true`).
     - Có 1 phiên xem hợp lệ tích lũy: $550\text{s}$.
     - Chưa làm Quiz 1.
     - $\implies$ Tiến độ: $1 / 2$ bài bắt buộc $= \mathbf{50.00\%}$, `completed = false`.
  2. **Sinh viên 2 (`std_02`):**
     - Chưa xem Video A. Có xem Video B (tùy chọn) 600s (không tính vào tiến độ khóa).
     - Làm Quiz 1 hai lần: Lần 1 nộp 40.00đ (`passed = false`); Lần 2 làm lại nộp 80.00đ (`passed = true`).
     - $\implies$ Quiz 1 hoàn thành (Sticky completed) $\implies$ `bestScore = 80.00`, `latestScore = 80.00`.
     - $\implies$ Tiến độ: $1 / 2$ bài bắt buộc $= \mathbf{50.00\%}$, `completed = false`.
     - Phiên xem video hợp lệ trên video tùy chọn: $600\text{s}$.
  3. **Sinh viên 3 (`std_03`):**
     - Xem Video A 100s/600s ($16.67\% < 90\% \implies$ `completed = false`). Phiên xem: $100\text{s}$.
     - Làm Quiz 1 một lần nộp 45.00đ (`passed = false`, `bestScore = 45.00`, `latestScore = 45.00`).
     - $\implies$ Tiến độ: $0 / 2$ bài bắt buộc $= \mathbf{0.00\%}$, `completed = false`.

#### B. Kết quả tính tay kỳ vọng (Expected Values):
1. **Completion Rate:**
   - Số học viên hoàn thành mọi bài bắt buộc = $0$.
   - Mẫu số = $3$ học viên active.
   - $\implies \mathbf{Completion\ Rate} = (0 / 3) \times 100\% = \mathbf{0.00\%}$.
2. **Submitted Student-Quiz Pairs ($M$):**
   - Chỉ có `std_02` và `std_03` nộp Quiz 1 $\implies M = \mathbf{2}$.
3. **Average Quiz Score:**
   - $\text{best\_score}(\text{std\_02}) = 80.00$.
   - $\text{best\_score}(\text{std\_03}) = 45.00$.
   - $\implies \overline{\text{Score}}_{\text{class}} = (80.00 + 45.00) / 2 = 125.00 / 2 = \mathbf{62.50}$.
4. **Quiz Pass Rate:**
   - `std_02` đạt ($80 \ge 60$); `std_03` trượt ($45 < 60$) $\implies$ Số cặp đạt = $1$.
   - $\implies \mathbf{Quiz\ Pass\ Rate} = (1 / 2) \times 100\% = \mathbf{50.00\%}$.
5. **Total Watch Time:**
   - Tổng = $550\text{s} (\text{std\_01}) + 600\text{s} (\text{std\_02}) + 100\text{s} (\text{std\_03}) = \mathbf{1250\text{s}}$.

#### C. Payload JSON kỳ vọng từ API `GET /api/v1/courses/crs_prog_02/analytics`:
```json
{
  "courseId": "crs_prog_02",
  "totalStudents": 3,
  "completionRate": 0.00,
  "totalWatchTime": 1250,
  "submittedStudentQuizPairs": 2,
  "averageScore": 62.50,
  "passRate": 50.00,
  "items": [
    {
      "studentId": "std_01",
      "name": "Học viên Một",
      "courseProgress": {
        "requiredLessons": 2,
        "completedLessons": 1,
        "percent": 50.00,
        "completed": false
      },
      "submittedStudentQuizPairs": 0,
      "averageScore": null,
      "passRate": null
    },
    {
      "studentId": "std_02",
      "name": "Học viên Hai",
      "courseProgress": {
        "requiredLessons": 2,
        "completedLessons": 1,
        "percent": 50.00,
        "completed": false
      },
      "submittedStudentQuizPairs": 1,
      "averageScore": 80.00,
      "passRate": 100.00
    },
    {
      "studentId": "std_03",
      "name": "Học viên Ba",
      "courseProgress": {
        "requiredLessons": 2,
        "completedLessons": 0,
        "percent": 0.00,
        "completed": false
      },
      "submittedStudentQuizPairs": 1,
      "averageScore": 45.00,
      "passRate": 0.00
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 3
}
```

---

### 4.3. BỘ DỮ LIỆU 3: CHUẨN ĐỐI CHỨNG TOÀN DIỆN (FULL BENCHMARK DATASET)
*Kịch bản:* Lớp học hoàn chỉnh gồm 5 học viên, 2 video bắt buộc, 2 quiz bắt buộc; bao phủ đầy đủ các ca biên điểm thô $59.995\%$, nộp lại trượt sau khi đạt, nộp rỗng, và học viên bỏ học (`dropped`).

#### A. Cấu trúc khóa học `crs_bench_03`:
- Module 1:
  - Bài 1: Video 1 (Thời lượng 600s, `required = true`).
  - Bài 2: Quiz 1 (Single-choice, 100đ, đạt từ 60đ, `required = true`).
- Module 2:
  - Bài 3: Video 2 (Thời lượng 1000s, `required = true`).
  - Bài 4: Quiz 2 (Multiple-choice all-or-nothing, tổng 20000 điểm, đạt từ 60% thô, `required = true`).
- $\implies$ **Tổng số bài bắt buộc ($N_{\text{req}}$) = 4 bài**.

#### B. Ma trận hoạt động của 5 học viên:

| Học viên | Trạng thái Enrollment | Video 1 (600s) | Video 2 (1000s) | Quiz 1 (Thang 100) | Quiz 2 (Tổng 20000đ) | Tổng Watch Time | Số bài hoàn thành / 4 |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **`std_A`** | `completed` | Xem 540s (90% $\implies$ Done) | Xem 950s (95% $\implies$ Done) | Lượt 1: 100đ (Done) | Lượt 1: 20000đ (100% $\implies$ Done) | $1490\text{s}$ | **4 / 4 (100%)** $\implies$ Đạt |
| **`std_B`** | `active` | Xem 600s (100% $\implies$ Done) | Xem 900s (90% $\implies$ Done) | Lượt 1: 70đ $\rightarrow$ Lượt 2: 40đ (`best=70`, `latest=40`, Done) | Lượt 1: 11999đ ($59.995\%$ hiển thị 60.00 nhưng `passed=false`) | $1500\text{s}$ | **3 / 4 (75%)** $\implies$ Chưa |
| **`std_C`** | `active` | Xem 300s (50% $\implies$ Not Done) | Chưa xem (0s) | Lượt 1: 0đ (nộp rỗng) | Chưa nộp bài | $300\text{s}$ | **0 / 4 (0%)** $\implies$ Chưa |
| **`std_D`** | `active` | Xem 550s (91.6% $\implies$ Done) | Xem 910s (91% $\implies$ Done) | Lượt 1: 80đ (Done) | Lượt 1: 16000đ (80% $\implies$ Done) | $1460\text{s}$ | **4 / 4 (100%)** $\implies$ Đạt |
| **`std_E`** | `dropped` | Xem 600s (Done) | Xem 1000s (Done) | Lượt 1: 90đ (Done) | Lượt 1: 18000đ (Done) | $1600\text{s}$ | *(Bị loại khỏi mẫu số)* |

#### C. Tính toán chi tiết từng chỉ số kỳ vọng (Hand-Calculated Proof):

1. **Tổng số học viên hợp lệ ($N_{\text{total\_eligible\_enrollments}}$):**
   - Học viên A, B, C, D có `status IN ('active', 'completed')` $\implies N_{\text{mẫu}} = \mathbf{4}$.
   - Học viên E có `status = 'dropped'` $\implies$ Bị loại bỏ hoàn toàn khỏi thống kê lớp.
2. **Tỷ lệ hoàn thành khóa học (Completion Rate):**
   - Sinh viên hoàn thành đủ 4/4 bài bắt buộc: `std_A` và `std_D` $\implies$ Tử số = $2$.
   - $\implies \mathbf{Completion\ Rate} = (2 / 4) \times 100\% = \mathbf{50.00\%}$.
3. **Thống kê bài nộp Quiz ($M$ - submittedStudentQuizPairs):**
   - Quiz 1: `std_A` (100), `std_B` (best 70), `std_C` (0), `std_D` (80) $\implies 4$ cặp.
   - Quiz 2: `std_A` (100), `std_B` (59.995%), `std_D` (80) $\implies 3$ cặp.
   - $\implies M = 4 + 3 = \mathbf{7\ \text{cặp}}$.
4. **Điểm Quiz trung bình của lớp (Class Average Quiz Score):**
   - Danh sách best score của 7 cặp:
     - Quiz 1: $100.00 + 70.00 + 0.00 + 80.00 = 250.00$.
     - Quiz 2: $100.00 + 60.00 (\text{điểm lưu làm tròn của 11999/20000}) + 80.00 = 240.00$.
   - Tổng điểm = $250.00 + 240.00 = 490.00$.
   - $\implies \overline{\text{Score}}_{\text{class}} = 490.00 / 7 = 70.0000 \implies \mathbf{70.00}$.
5. **Tỷ lệ đạt Quiz của lớp (Class Quiz Pass Rate):**
   - Xét điều kiện đạt từng cặp:
     - `std_A` - Quiz 1: 100đ $\implies$ ĐẠT.
     - `std_A` - Quiz 2: 100% $\implies$ ĐẠT.
     - `std_B` - Quiz 1: Best 70đ $\implies$ ĐẠT.
     - `std_B` - Quiz 2: Điểm thô $59.995\% < 60\% \implies$ **TRƯỢT** (dù hiển thị 60).
     - `std_C` - Quiz 1: 0đ $\implies$ TRƯỢT.
     - `std_D` - Quiz 1: 80đ $\implies$ ĐẠT.
     - `std_D` - Quiz 2: 80% $\implies$ ĐẠT.
   - Số cặp đạt ($M_{\text{passed\_pairs}}$) = $5$ cặp.
   - $\implies \mathbf{Quiz\ Pass\ Rate} = (5 / 7) \times 100\% = 71.42857\% \implies \mathbf{71.43\%}$.
6. **Tổng thời gian xem video (Total Watch Time):**
   - Tổng hợp các phiên xem của 4 sinh viên hợp lệ:
     $1490\text{s} (\text{std\_A}) + 1500\text{s} (\text{std\_B}) + 300\text{s} (\text{std\_C}) + 1460\text{s} (\text{std\_D}) = \mathbf{4750\text{s}}$.

#### D. Payload JSON kỳ vọng từ API `GET /api/v1/courses/crs_bench_03/analytics`:
```json
{
  "courseId": "crs_bench_03",
  "totalStudents": 4,
  "completionRate": 50.00,
  "totalWatchTime": 4750,
  "submittedStudentQuizPairs": 7,
  "averageScore": 70.00,
  "passRate": 71.43,
  "items": [
    {
      "studentId": "std_A",
      "name": "Nguyễn Văn A",
      "courseProgress": {
        "requiredLessons": 4,
        "completedLessons": 4,
        "percent": 100.00,
        "completed": true
      },
      "submittedStudentQuizPairs": 2,
      "averageScore": 100.00,
      "passRate": 100.00
    },
    {
      "studentId": "std_B",
      "name": "Trần Thị B",
      "courseProgress": {
        "requiredLessons": 4,
        "completedLessons": 3,
        "percent": 75.00,
        "completed": false
      },
      "submittedStudentQuizPairs": 2,
      "averageScore": 65.00,
      "passRate": 50.00
    },
    {
      "studentId": "std_C",
      "name": "Lê Văn C",
      "courseProgress": {
        "requiredLessons": 4,
        "completedLessons": 0,
        "percent": 0.00,
        "completed": false
      },
      "submittedStudentQuizPairs": 1,
      "averageScore": 0.00,
      "passRate": 0.00
    },
    {
      "studentId": "std_D",
      "name": "Phạm Thị D",
      "courseProgress": {
        "requiredLessons": 4,
        "completedLessons": 4,
        "percent": 100.00,
        "completed": true
      },
      "submittedStudentQuizPairs": 2,
      "averageScore": 80.00,
      "passRate": 100.00
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 4
}
```

---

## 5. HƯỚNG DẪN TÍCH HỢP & BÀN GIAO CÁC VAI TRÒ

1. **Dành cho Backend (Quân — M2):**
   - Triển khai câu truy vấn tổng hợp trên `GET /api/v1/courses/{courseId}/analytics` trả về đủ 2 trường mới: `completionRate` và `totalWatchTime`.
   - Script chụp `AnalyticsSnapshot` ghi nhận dữ liệu theo chu kỳ ngày Việt Nam (`Asia/Ho_Chi_Minh`), đảm bảo lưu đúng 4 bản ghi với kiểu dữ liệu và trường hợp `NULL` nêu tại Mục 3.6.
2. **Dành cho Frontend (An — M1):**
   - Hiển thị 4 thẻ KPI Cards chính: Tổng học viên, Tỷ lệ hoàn thành, Điểm trung bình, Thời gian xem. Nếu giá trị `null` $\implies$ hiển thị nhãn *"Chưa có dữ liệu"*.
   - Khung biểu đồ phân bố điểm số và tiến độ theo module: Dựng khung trực quan sẵn sàng nhận chuỗi dữ liệu (Data series) sau khi cấu hình bins.
   - Xử lý 3 trạng thái giao diện riêng biệt: Đang tải (Loading Skeleton), Rỗng (Empty State) và Lỗi kết nối (Error Banner).
3. **Dành cho Database (Tú — M3):**
   - Kiểm tra migration nâng cấp cho `analytics_snapshots`: cho phép `metric_value` nhận `NULL`, bổ sung `created_at` và ràng buộc `UNIQUE (course_id, metric_type, period_start, period_end)`.
4. **Dành cho QA (Tài — M4):**
   - Sử dụng trực tiếp 3 bộ dữ liệu tại Mục 4 làm kỳ vọng chuẩn (Expected Result) trong Test Matrix Sprint 6 để assert tự động trên API, Database Snapshot và UI.