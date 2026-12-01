# DỮ LIỆU ĐỐI CHỨNG BỔ SUNG SPRINT 7: CÁC CA BIÊN COV-04, COV-11, COV-12
# (SUPPLEMENTARY EDGE CASES GROUND TRUTH)

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Tác giả:** Trần Nguyễn Nhật Linh (M5 — PO/BA)
- **Mã nhiệm vụ:** `PM-DROPOFF-01` (Refs `#48`, `#47`)
- **Tài liệu nền tảng (Frozen Oracle):** `docs/sprint7-ground-truth.md` (SHA-256 `07ef924240f8f5edc7b47341c8bf553e5e293e84feab2623d163cfc828b90bc6` trên `main`, không chỉnh sửa file gốc).
- **Trạng thái:** **PENDING_REPLAY** (Chờ Quân chạy kiểm thử độc lập tại Q09).

---

## 1. QUY CHUẨN MÔI TRƯỜNG & CLOCK RIÊNG BIỆT
- **Ca COV-04 (Grading thô 59.995% vs 60.000%):** Sử dụng clock gói ABC-14Z (`generatedAt = 2026-11-18T14:00:00.000Z`).
- **Ca COV-11 & COV-12 (At-Risk Time Boundaries):** Sử dụng clock gói D-12Z (`asOf = 2026-11-18T12:00:00.000Z`).
- Wire format: `generatedAt` dùng 3 chữ số (`.000Z`); `enrolledAt` và `lastActivityAt` dùng 6 chữ số (`.000000Z`).

---

## 2. CA COV-04: CHẤM ĐIỂM THÔ 59.995% VS 60.000% (GRADING BOUNDARY)

### 2.1 Ánh xạ UUID & Cấu trúc đề thi (23 câu hỏi, Tổng = 20.000 điểm)
- **Khóa học:** `crs_cov04` (`e4000000-0000-4000-8000-000000000000`), status = `published`.
- **Module:** `mod_cov04` (`e4010000-0000-4000-8000-000000000001`), orderIndex = 1.
- **Bài học Quiz:** `les_cov04_q` (`e4100000-0000-4000-8000-000000000001`), type = `quiz`, required = `true`.
- **Quiz:** `quiz_cov04` (`e4200000-0000-4000-8000-000000000001`), gắn với `les_cov04_q`, `max_attempts = 2`, status = `published`.
- **Danh sách 23 câu hỏi (`type = 'single'`, thỏa mãn ràng buộc DB `1 <= points <= 999`):**
  - Câu $Q_1$ (`e4300000-0000-4000-8000-000000000001`): `points = 1`, `order_index = 1`.
  - Câu $Q_2 \dots Q_{13}$ (`e4300000-0000-4000-8000-000000000002` đến `0013` — 12 câu): mỗi câu `points = 999`, `order_index = 2..13` (Tổng 11.988đ).
  - Câu $Q_{14}$ (`e4300000-0000-4000-8000-000000000014`): `points = 11`, `order_index = 14`.
  - Câu $Q_{15} \dots Q_{22}$ (`e4300000-0000-4000-8000-000000000015` đến `0022` — 8 câu): mỗi câu `points = 999`, `order_index = 15..22` (Tổng 7.992đ).
  - Câu $Q_{23}$ (`e4300000-0000-4000-8000-000000000023`): `points = 8`, `order_index = 23`.
  - $\implies$ **Tổng điểm đề thi** = $1 + 11.988 + 11 + 7.992 + 8 = \mathbf{20.000\ \text{điểm}}$.
- **Cấu trúc Options cho mỗi câu $Q_k$ ($k = 1..23$):**
  - Option Đúng: UUID `e4310000-0000-4000-8000-0000000000<kk>`, `text = "Option A"`, `is_correct = true`.
  - Option Sai: UUID `e4320000-0000-4000-8000-0000000000<kk>`, `text = "Option B"`, `is_correct = false`.

### 2.2 Dữ liệu bài nộp & Kết quả kỳ vọng (Ngưỡng đạt: $\text{earnedPoints} \ge 12.000$)

| Học viên (`student_id`) | Enrollment (`status = 'active'`) | Submission (`submission_id`) | Lựa chọn câu trả lời (`answers`) | Tổng điểm đạt (`earnedPoints`) | Điểm lưu DB (`score`) | `passed` | `lesson_progress.completed` |
|:---|:---|:---|:---|:---:|:---:|:---:|:---:|
| `std_cov04_fail`<br>(`e4400000-0000-4000-8000-000000000001`) | `e4410000-0000-4000-8000-000000000001` | `e4500000-0000-4000-8000-000000000001` (`attempt_no=1`, `submitted`) | Chọn Option Đúng (A) cho **$Q_2 \dots Q_{14}$**; chọn Option Sai (B) cho $Q_1, Q_{15} \dots Q_{23}$ | **11.999**<br>*(59.995%)* | **`60.00`** | **`false`** | **`false`** (`percent = 0.00`) |
| `std_cov04_pass`<br>(`e4400000-0000-4000-8000-000000000002`) | `e4410000-0000-4000-8000-000000000002` | `e4500000-0000-4000-8000-000000000002` (`attempt_no=1`, `submitted`) | Chọn Option Đúng (A) cho **$Q_1$ VÀ $Q_2 \dots Q_{14}$**; chọn Option Sai (B) cho $Q_{15} \dots Q_{23}$ | **12.000**<br>*(60.000%)* | **`60.00`** | **`true`** | **`true`** (`percent = 100.00`) |

- **Kết quả kỳ vọng API Quiz Analytics (`GET /courses/e4000000-.../analytics/quizzes`):**
  - `submittedStudents = 2`, `averageScore = 60.00`, **`passRate = 50.00`** (1/2 học viên đạt).
  - Trong `scoreHistogram` của `/analytics/overview`: Cả 2 bài nộp đều rơi vào bin `[60, 80)` (`count = 2`).

---

## 3. CA COV-11 & COV-12: BIÊN INACTIVITY HỌC VIÊN CŨ & TIMESTAMP TƯƠNG LAI

### 3.1 Cấu trúc khóa học kiểm chứng (`crs_s7_edge`)
- **Khóa học:** `crs_s7_edge` (`e7000000-0000-4000-8000-000000000000`), status = `published`.
- **Module:** `mod_edge` (`e7010000-0000-4000-8000-000000000001`), orderIndex = 1.
- **2 Bài học bắt buộc:**
  - `les_edge_v1` (`e7020000-0000-4000-8000-000000000001`): `type = 'video'`, `required = true`.
  - `les_edge_q1` (`e7020000-0000-4000-8000-000000000002`): `type = 'quiz'`, `required = true` (gắn với `quiz_edge_1`: `e7030000-0000-4000-8000-000000000001`).
- **Đồng hồ cố định:** `asOf = 2026-11-18T12:00:00.000Z`. Mốc ngưỡng cắt 7 ngày: `2026-11-11T12:00:00.000000Z`.

### 3.2 Bảng hàng dữ liệu nguồn & Kết quả kỳ vọng

| Alias học viên & UUID | Enrollment (`active`) | `enrolled_at` | `lesson_progress` trên `les_edge_v1` (`updated_at`) | Submission Quiz (`quiz_edge_1`) | `inactive` | `daysInactive` | `riskLevel` kỳ vọng | `reasons` kỳ vọng |
|:---|:---|:---:|:---|:---|:---:|:---:|:---:|:---|
| **`std_cov11_exact`**<br>`e7100000-0000-4000-8000-000000000001` | `e7200000-...-0001` | `2026-10-01T00:00:00.000000Z` | `completed=true`, `percent=90.00`, `last_position=540`, `updated_at='2026-11-11T12:00:00.000000Z'` | `submitted`, `score = 80.00` (`passed = true`) | **`false`** | `7.00` | **`ON_TRACK`** | `[]` |
| **`std_cov11_over`**<br>`e7100000-0000-4000-8000-000000000002` | `e7200000-...-0002` | `2026-10-01T00:00:00.000000Z` | `completed=true`, `percent=90.00`, `last_position=540`, `updated_at='2026-11-11T11:59:59.000000Z'` | `submitted`, `score = 80.00` (`passed = true`) | **`true`** | `7.00` | **`MODERATE_RISK`** | `["NO_VIDEO_PROGRESS_OVER_7_DAYS"]` |
| **`std_cov12_future`**<br>`e7100000-0000-4000-8000-000000000003` | `e7200000-...-0003` | `2026-10-01T00:00:00.000000Z` | `completed=false`, `percent=50.00`, `last_position=300`, `updated_at='2026-11-19T12:00:00.000000Z'` | `submitted`, `score = 40.00` (`passed = false`) | **`false`** | `0.00` | **`MODERATE_RISK`** | `["AVERAGE_QUIZ_SCORE_BELOW_50"]` |

*(Ghi chú UUID Enrollment đầy đủ: `e7200000-0000-4000-8000-000000000001`, `...0002`, `...0003`; Submission IDs tương ứng: `e7300000-0000-4000-8000-000000000001`, `...0002`, `...0003`).*