# BẢN DỮ LIỆU ĐỐI CHỨNG TÍNH TAY CHUẨN SPRINT 7 (GROUND TRUTH DATASETS)

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Phân hệ:** Analytics nâng cao & Cảnh báo học viên At-risk (Sprint 7)
- **Tác giả:** Trần Nguyễn Nhật Linh (M5 — PO/BA & Video Analytics Lead)
- **Mã nhiệm vụ:** `PM-DROPOFF-01` (Refs `#48`)
- **Tài liệu tham chiếu:** `docs/sprint7-contract.md`, `docs/sprint7-execution-plan.md`
- **Mục đích:** Cung cấp nguồn dữ liệu thô (raw inputs), ánh xạ UUID cố định, công thức tính tay chi tiết và kết quả JSON kỳ vọng độc lập để Backend (Quân), Frontend (An) và QA (Tài/Quân) đối chứng kiểm thử.

---

## 1. BẢNG ÁNH XẠ ĐỊNH DANH ĐẦY ĐỦ (ALIAS → UUIDv4 MAPPING)

Tất cả các định danh alias được ánh xạ sang UUIDv4 chuẩn theo cấu trúc nạp của adapter (`linh-peer-intake.json`):

| Thực thể | Tên Alias đại diện | Chuỗi UUIDv4 cố định | Gói | Ghi chú quan hệ / Schema |
|:---|:---|:---|:---:|:---|
| **Giảng viên** | `usr_instructor_01` | `11111111-1111-4111-8111-111111111111` | Chung | Owner của các khóa học S7 |
| **Khóa học A** | `crs_s7_empty` | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | S7-A | Khóa học rỗng (Cold-start) |
| Module A1 | `mod_a1` | `a1000000-0000-4000-8000-000000000001` | S7-A | orderIndex: 1, requiredLessons: 2 |
| Module A2 | `mod_a2` | `a2000000-0000-4000-8000-000000000002` | S7-A | orderIndex: 2, requiredLessons: 0 |
| Bài học A1.1 | `les_a1_v1` | `a1100000-0000-4000-8000-000000000001` | S7-A | type: video, required: true |
| Bài học A1.2 | `les_a1_q1` | `a1200000-0000-4000-8000-000000000002` | S7-A | type: quiz, required: true |
| Quiz A1 | `quiz_a1` | `40a0b8b6-8f42-463f-852e-a3be8085190e` | S7-A | Gắn 1-1 với `les_a1_q1` |
| Bài học A2.1 | `les_a2_v2` | `a2100000-0000-4000-8000-000000000001` | S7-A | type: video, required: false |
| **Khóa học B** | `crs_s7_boundary` | `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | S7-B | Khóa học kiểm tra biên phổ điểm/module |
| Module B1 | `mod_b1` | `b1000000-0000-4000-8000-000000000001` | S7-B | orderIndex: 1, requiredLessons: 2 |
| Module B2 | `mod_b2` | `b2000000-0000-4000-8000-000000000002` | S7-B | orderIndex: 2, requiredLessons: 0 (chứa Quiz B3 optional) |
| Module B3 | `mod_b3` | `b3000000-0000-4000-8000-000000000003` | S7-B | orderIndex: 3, requiredLessons: 1 |
| Bài học B1.1 | `les_b1_v1` | `b1100000-0000-4000-8000-000000000001` | S7-B | type: video, required: true |
| Bài học B1.2 | `les_b1_q1` | `b1200000-0000-4000-8000-000000000002` | S7-B | type: quiz, required: true |
| Bài học B2.1 | `les_b2_v2` | `b2100000-0000-4000-8000-000000000001` | S7-B | type: video, required: false |
| Bài học B2.2 | `les_b2_q3` | `b2200000-0000-4000-8000-000000000002` | S7-B | type: quiz, required: false (Quiz B3 optional) |
| Bài học B3.1 | `les_b3_q2` | `b3100000-0000-4000-8000-000000000001` | S7-B | type: quiz, required: true |
| Quiz B1 | `quiz_b1` | `3bdb6add-f1af-43bc-819f-b85e08f87ce0` | S7-B | Gắn với `les_b1_q1` |
| Quiz B2 | `quiz_b2` | `72b3f40a-f159-4b2c-849e-ef0af439e5bb` | S7-B | Gắn với `les_b3_q2` |
| Quiz B3 | `quiz_b3` | `5fd6e164-1ba3-47d0-83d9-81fc6059e53c` | S7-B | Gắn với `les_b2_q3` (optional) |
| Học viên B1 | `std_b01` | `b0100000-0000-4000-8000-000000000001` | S7-B | Enrollment: `cd75f677-0cfa-4ac6-8a56-dfd9cca8c6a0` (active) |
| Học viên B2 | `std_b02` | `b0200000-0000-4000-8000-000000000002` | S7-B | Enrollment: `39488da8-99ae-4dce-865d-c7b998913f25` (active) |
| Học viên B3 | `std_b03` | `b0300000-0000-4000-8000-000000000003` | S7-B | Enrollment: `7c421921-069a-414d-81e5-ab2237208d20` (active) |
| Học viên B4 | `std_b04` | `b0400000-0000-4000-8000-000000000004` | S7-B | Enrollment: `97fbee2d-61f8-4177-8766-d3c542000f9d` (active) |
| Học viên B5 | `std_b05` | `b0500000-0000-4000-8000-000000000005` | S7-B | Enrollment: `391fd940-9253-4cfc-8c3d-48cce31e74a2` (dropped) |
| **Khóa học C** | `crs_s7_videoquiz` | `cccccccc-cccc-4ccc-8ccc-cccccccccccc` | S7-C | Khóa học phân tích Video, Drop-off & Quiz |
| Module C1 | `mod_c1` | `c1000000-0000-4000-8000-000000000000` | S7-C | orderIndex: 1 (đồng bộ f81fb53) |
| Bài học C1.1 | `les_c_v1` | `c1000000-0000-4000-8000-000000000001` | S7-C | type: video, required: true |
| Bài học C1.2 | `les_c_q1` | `c1000000-0000-4000-8000-000000000002` | S7-C | type: quiz, required: true |
| Video Asset C1 | `vid_c1` | `c0000000-0000-4000-8000-000000000001` | S7-C | duration: 600s, status: ready |
| Quiz C1 | `quiz_c1` | `c0000000-0000-4000-8000-000000000002` | S7-C | Gắn với `les_c_q1` |
| Câu hỏi C1.1 | `ques_c1` | `cbd91926-dc90-42fb-8d3a-89e1f580e1a6` | S7-C | Single choice, 50 điểm |
| Câu hỏi C1.2 | `ques_c2` | `c2000000-0000-4000-8000-000000000002` | S7-C | Multiple choice, 50 điểm (hardestQuestion) |
| Học viên C1..C5 | `std_c1` .. `std_c5` | `c0100000-0000-4000-8000-000000000001` .. `c0500000-0000-4000-8000-000000000005` | S7-C | std_c1..c4 active, std_c5 dropped |
| **Khóa học D** | `crs_s7_risk` | `dddddddd-dddd-4ddd-8ddd-dddddddddddd` | S7-D | Khóa học đánh giá At-risk |
| Module D1 | `mod_d1` | `9a59f6e9-ff45-4141-8af1-5f50f65261fd` | S7-D | orderIndex: 1 |
| Bài học D1.1 (Video) | `les_d_v1` | `75fe9cfc-7929-4363-8106-243e60bf8d9c` | S7-D | type: video, required: true |
| Bài học D1.2 (Quiz 1) | `les_d_q1` | `68efc747-ba13-4b07-8582-d9c346788bc2` | S7-D | type: quiz, required: true |
| Quiz D1 | `quiz_d1` | `2665300e-cbd8-4920-84e1-81029d960994` | S7-D | Gắn với `les_d_q1` |
| Bài học D1.3 (Quiz 2) | `les_d_q2` | `1fa1eb4c-e871-4045-87ac-ca1d0cabd88e` | S7-D | type: quiz, required: false (Optional) |
| Quiz D2 | `quiz_d2` | `02de8fb9-2e36-4227-8dd7-f1123e39aa60` | S7-D | Gắn với `les_d_q2` (Optional) |
| Học viên D1..D6 | `std_d1` .. `std_d6` | `d0100000-0000-4000-8000-000000000001` .. `d0600000-0000-4000-8000-000000000006` | S7-D | std_d1..d5 active, std_d6 completed |

---

## 2. BỘ DỮ LIỆU S7-A: KHỞI ĐẦU LẠNH (COLD-START / EMPTY COURSE)

> **Quy chuẩn Môi trường & Hai Clock Test Riêng biệt:**
> - **Gói ABC-14Z (Bộ S7-A, S7-B, S7-C):** Cố định thời điểm server phát sinh báo cáo là `generatedAt = 2026-11-18T14:00:00.000Z`.
> - **Gói D-12Z (Bộ S7-D At-Risk):** Cố định thời điểm đánh giá đồng hồ nội bộ server là `asOf = 2026-11-18T12:00:00.000Z`.
> - Hai gói dữ liệu chạy trên hai schema/môi trường test độc lập, không ép buộc gộp chung mốc giờ để đảm bảo tính toàn vẹn của các phép so sánh thời gian.

### 2.1 Kịch bản & Dữ liệu nguồn thô (Raw Seed Data)
- **Khóa học:** `crs_s7_empty` (`aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`), trạng thái `published`.
- **Học viên ghi danh:** **0 học viên** (`enrollments` rỗng).
- **Cấu trúc nội dung:**
  - **Module 1 (`mod_a1`):** `orderIndex = 1`, gồm 1 video bắt buộc (`les_a1_v1`, `required = true`) và 1 quiz bắt buộc (`les_a1_q1`, `required = true`). $\implies \text{requiredLessons} = 2$.
  - **Module 2 (`mod_a2`):** `orderIndex = 2`, gồm 1 video tùy chọn (`les_a2_v2`, `required = false`). $\implies \text{requiredLessons} = 0$.

### 2.2 Các bước tính toán số học độc lập (Hand Calculations)

1. **Tổng học viên đủ điều kiện (`eligibleStudents`):**
   - Không có bản ghi ghi danh nào $\implies \mathbf{eligibleStudents} = \mathbf{0}$.
2. **Tiến độ Module 1 (`mod_a1`):**
   - $\text{requiredLessons} = 2 > 0$ nhưng $\text{eligibleStudents} = 0 \implies \mathbf{completedStudents} = \mathbf{0}$, $\mathbf{completionRate} = \mathbf{null}$.
3. **Tiến độ Module 2 (`mod_a2`):**
   - Module không có bài học bắt buộc ($\text{requiredLessons} = 0$) $\implies \mathbf{completedStudents} = \mathbf{0}$, $\mathbf{completionRate} = \mathbf{null}$.
4. **Phổ điểm thi (`scoreHistogram`):**
   - Không có bài nộp nào $\implies \mathbf{sampleCount} = \mathbf{0}$.
   - Tất cả 5 bins cố định đều có số lượng bằng 0: `[0,20) = 0`, `[20,40) = 0`, `[40,60) = 0`, `[60,80) = 0`, `[80,100] = 0`.

### 2.3 JSON Payload kỳ vọng từ `GET /api/v1/courses/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/analytics/overview`

```json
{
  "courseId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "generatedAt": "2026-11-18T14:00:00.000Z",
  "eligibleStudents": 0,
  "modules": [
    {
      "moduleId": "a1000000-0000-4000-8000-000000000001",
      "title": "Module A1 - Co ban",
      "orderIndex": 1,
      "requiredLessons": 2,
      "completedStudents": 0,
      "eligibleStudents": 0,
      "completionRate": null
    },
    {
      "moduleId": "a2000000-0000-4000-8000-000000000002",
      "title": "Module A2 - Tu chon",
      "orderIndex": 2,
      "requiredLessons": 0,
      "completedStudents": 0,
      "eligibleStudents": 0,
      "completionRate": null
    }
  ],
  "scoreHistogram": {
    "basis": "BEST_STORED_STUDENT_QUIZ_PAIR",
    "sampleCount": 0,
    "bins": [
      { "key": "0_20", "lower": 0, "upper": 20, "upperInclusive": false, "count": 0 },
      { "key": "20_40", "lower": 20, "upper": 40, "upperInclusive": false, "count": 0 },
      { "key": "40_60", "lower": 40, "upper": 60, "upperInclusive": false, "count": 0 },
      { "key": "60_80", "lower": 60, "upper": 80, "upperInclusive": false, "count": 0 },
      { "key": "80_100", "lower": 80, "upper": 100, "upperInclusive": true, "count": 0 }
    ]
  }
}
```

---

## 3. BỘ DỮ LIỆU S7-B: KIỂM CHỨNG CÁC ĐIỂM BIÊN (BOUNDARIES & HISTOGRAM TEST)

### 3.1 Kịch bản & Dữ liệu nguồn thô (Raw Seed Data)

- **Khóa học:** `crs_s7_boundary` (`bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb`), trạng thái `published`.
- **Cấu trúc nội dung khóa học S7-B:**
  - **Module 1 (`mod_b1`, orderIndex: 1):** 2 bài bắt buộc gồm Video 1 (`les_b1_v1`) và Quiz 1 (`les_b1_q1`). $\implies \text{requiredLessons} = 2$.
  - **Module 2 (`mod_b2`, orderIndex: 2):** 0 bài bắt buộc. Gồm Video 2 (`les_b2_v2`, required = false) và **Quiz 3 (`les_b2_q3`, required = false — bài thi tùy chọn)**. $\implies \text{requiredLessons} = 0$.
  - **Module 3 (`mod_b3`, orderIndex: 3):** 1 bài bắt buộc gồm Quiz 2 (`les_b3_q2`, required = true). $\implies \text{requiredLessons} = 1$.
- **Tính nhất quán của việc đặt Quiz 3 vào Module B2:**
  - Giữ nguyên số bài bắt buộc của 3 module: `2 / 0 / 1`.
  - Module B2 có `requiredLessons = 0 \implies completedStudents = 0` và `completionRate = null`.
  - Đồng thời, toàn bộ các bài nộp của Quiz 3 vẫn là bài nộp hợp lệ của khóa học $\implies$ Được tính trọn vẹn vào `sampleCount = 10` của biểu đồ phổ điểm (`scoreHistogram`), bảo toàn tính đúng đắn của 5 bins.
- **Danh sách 5 học viên ghi danh:**
  - `std_b01`, `std_b02`, `std_b03`, `std_b04`: Trạng thái `active` hoặc `completed` $\implies \mathbf{eligibleStudents} = \mathbf{4}$.
  - `std_b05`: Trạng thái **`dropped`** $\implies$ **Bị loại bỏ hoàn toàn** khỏi mẫu số và phân tích.
- **Dữ liệu hoàn thành bài học (lesson_progress):**
  - `std_b01`: Hoàn thành cả 2 bài của Mod 1 (`completed = true`) và 1 bài của Mod 3 (`completed = true`).
  - `std_b02`: Chỉ hoàn thành 1/2 bài của Mod 1; hoàn thành 1/1 bài của Mod 3.
  - `std_b03`: Hoàn thành 0/2 bài của Mod 1; hoàn thành 1/1 bài của Mod 3.
  - `std_b04`: Hoàn thành cả 2 bài Mod 1 và 1 bài Mod 3.
  - `std_b05` (dropped): Đã hoàn thành hết nhưng bị loại do status dropped.
- **Xác nhận hoàn thành bài học của học viên std_b02 trong Module B1:**
  - `std_b02` hoàn thành **Bài học Video 1 (`les_b1_v1`, `completed = true`)**.
  - `std_b02` **chưa hoàn thành Bài học Quiz 1 (`les_b1_q1`, `completed = false`)** vì điểm thi Quiz 1 của học viên này là 20.00đ (< 60đ chuẩn đạt).
  - Điều này xác nhận Module B1 của `std_b02` đạt tiến độ 1/2 bài bắt buộc, bảo toàn hoàn toàn giả định của adapter.

- **Dữ liệu điểm thi các cặp (Student, Quiz) đã nộp:**
  Khóa học có 3 bài Quiz (Quiz 1, Quiz 2, Quiz 3). Bảng dưới đây thể hiện điểm số các attempt và giá trị **Best Stored Score** tương ứng của 4 học viên hợp lệ:

| Cặp (Student, Quiz) | Điểm Attempt 1 | Điểm Attempt 2 | Best Stored Score | Thuộc Bin Histogram nào? | Ghi chú kiểm thử biên |
|:---|:---:|:---:|:---:|:---:|:---|
| `(std_b03, Quiz 1)` | 0.00 | - | **0.00** | `[0,20)` | Điểm thấp nhất tuyệt đối |
| `(std_b03, Quiz 2)` | 19.99 | - | **19.99** | `[0,20)` | Cận trên không gồm của Bin 1 |
| `(std_b02, Quiz 1)` | 20.00 | - | **20.00** | `[20,40)` | Cận dưới gồm của Bin 2 |
| `(std_b02, Quiz 2)` | 39.99 | - | **39.99** | `[20,40)` | Cận trên không gồm của Bin 2 |
| `(std_b01, Quiz 1)` | 40.00 | - | **40.00** | `[40,60)` | Cận dưới gồm của Bin 3 |
| `(std_b01, Quiz 2)` | 59.99 | - | **59.99** | `[40,60)` | Cận trên không gồm của Bin 3 |
| `(std_b04, Quiz 1)` | 40.00 | 60.00 | **60.00** | `[60,80)` | Cận dưới gồm của Bin 4 (Retry cải thiện) |
| `(std_b04, Quiz 2)` | 79.99 | - | **79.99** | `[60,80)` | Cận trên không gồm của Bin 4 |
| `(std_b01, Quiz 3)` | 80.00 | - | **80.00** | `[80,100]` | Cận dưới gồm của Bin 5 |
| `(std_b02, Quiz 3)` | 100.00 | - | **100.00** | `[80,100]` | Điểm tối đa tuyệt đối (Cận trên gồm) |
| *(std_b05, Quiz 1)* | 100.00 | - | *100.00* | *(Bị loại)* | *Học viên dropped không được tính vào mẫu* |

#### 3.1.1 Đặc tả Dữ liệu Thô Ca Kiểm chứng Biên Điểm thô 59.995% vs 60.000% (COV-04)
Để chứng minh thuật toán chấm điểm (Grading Engine) phân biệt chính xác giữa điểm thô chưa làm tròn và điểm lưu hiển thị mà không phụ thuộc vào 10 cặp histogram của Bộ S7-B:

- **Khóa học kiểm chứng độc lập:** `crs_cov04` (`e4000000-0000-4000-8000-000000000000`), Bài học Quiz: `les_cov04_q` (`e4100000-0000-4000-8000-000000000001`), Quiz: `quiz_cov04` (`e4200000-0000-4000-8000-000000000001`).
- **Cấu trúc 23 câu hỏi chuẩn điểm số (Tổng = 20.000 điểm, mỗi câu có 2 options text "A" isCorrect=true, "B" isCorrect=false):**
  - Câu $Q_1$: 1 điểm (`e4300000-0000-4000-8000-000000000001`, Single choice)
  - Câu $Q_2 \dots Q_{13}$ (12 câu): mỗi câu 999 điểm (`e4300000-...-0002` đến `0013`) $\implies$ tổng 11.988 điểm
  - Câu $Q_{14}$: 11 điểm (`e4300000-0000-4000-8000-000000000014`)
  - Câu $Q_{15} \dots Q_{22}$ (8 câu): mỗi câu 999 điểm (`e4300000-...-0015` đến `0022`) $\implies$ tổng 7.992 điểm
  - Câu $Q_{23}$: 8 điểm (`e4300000-0000-4000-8000-000000000023`)
  - $\implies$ Tổng điểm bài quiz: $1 + 11.988 + 11 + 7.992 + 8 = \mathbf{20.000\ \text{điểm}}$.
  - Ngưỡng đạt theo luật: $\text{earnedPoints} \times 100 \ge 20.000 \times 60 \iff \text{earnedPoints} \ge 12.000\ \text{điểm}$.

- **Bảng hàng dữ liệu bài nộp (`submissions` & `answers`):**

| Học viên | Mã Submission | Danh sách câu trả lời đúng (chọn Option A) | Điểm đạt được (`earnedPoints`) | Điểm lưu DB (`score`) | Trạng thái `passed` | Hoàn thành bài học |
|:---|:---|:---|:---:|:---:|:---:|:---:|
| **`std_cov04_fail`** (`e4400000-0000-4000-8000-000000000001`) | `e4500000-0000-4000-8000-000000000001` | Trả lời đúng 13 câu: $Q_2 \dots Q_{14}$ (chọn sai hoặc bỏ trống $Q_1, Q_{15} \dots Q_{23}$) | **11.999** (tỷ lệ $59.995\%$) | **`60.00`** | **`false`** | `completed = false` |
| **`std_cov04_pass`** (`e4400000-0000-4000-8000-000000000002`) | `e4500000-0000-4000-8000-000000000002` | Trả lời đúng 14 câu: $Q_1$ VÀ $Q_2 \dots Q_{14}$ | **12.000** (tỷ lệ $60.000\%$) | **`60.00`** | **`true`** | `completed = true` |

- **Kết quả đối chứng độc lập:**
  - Cả 2 bài nộp đều hiển thị điểm làm tròn là `60.00`, và nếu xếp vào phổ điểm Histogram thì cả hai đều nằm trong bin `[60, 80)`.
  - Nhưng trong bảng phân tích Quiz (`CourseAnalytics` / `quizzes`), chỉ có `std_cov04_pass` được tính là đạt $\implies \mathbf{passRate} = (1 / 2) \times 100\% = \mathbf{50.00\%}$, chứng minh hệ thống không bị lỗi làm tròn điểm đạt.

### 3.2 Các bước tính toán số học độc lập (Hand Calculations)
1. **Số lượng học viên hợp lệ (`eligibleStudents`):**
   - 4 học viên (`std_b01`, `std_b02`, `std_b03`, `std_b04`) $\implies \mathbf{eligibleStudents} = \mathbf{4}$.

2. **Tiến độ từng Module:**
   - **Module 1 (`mod_b1`, requiredLessons = 2):**
     - Sinh viên hoàn thành cả 2 bài bắt buộc: `std_b01`, `std_b04` $\implies \mathbf{completedStudents} = \mathbf{2}$.
     - $\implies \mathbf{completionRate} = (2 / 4) \times 100\% = \mathbf{50.00\%}$.
   - **Module 2 (`mod_b2`, requiredLessons = 0):**
     - Không có bài bắt buộc $\implies \mathbf{completedStudents} = \mathbf{0}$, $\mathbf{completionRate} = \mathbf{null}$.
   - **Module 3 (`mod_b3`, requiredLessons = 1):**
     - Cả 4 sinh viên đều hoàn thành bài bắt buộc $\implies \mathbf{completedStudents} = \mathbf{4}$.
     - $\implies \mathbf{completionRate} = (4 / 4) \times 100\% = \mathbf{100.00\%}$.

3. **Phổ điểm thi (`scoreHistogram`):**
   - Tổng số cặp hợp lệ đã nộp bài: $M = \mathbf{10}$ cặp.
   - Phân bố vào 5 bins cố định:
     - Bin `0_20` $[0, 20)$: gồm cặp có điểm 0.00 và 19.99 $\implies \mathbf{count} = \mathbf{2}$.
     - Bin `20_40` $[20, 40)$: gồm cặp có điểm 20.00 và 39.99 $\implies \mathbf{count} = \mathbf{2}$.
     - Bin `40_60` $[40, 60)$: gồm cặp có điểm 40.00 và 59.99 $\implies \mathbf{count} = \mathbf{2}$.
     - Bin `60_80` $[60, 80)$: gồm cặp có điểm 60.00 và 79.99 $\implies \mathbf{count} = \mathbf{2}$.
     - Bin `80_100` $[80, 100]$: gồm cặp có điểm 80.00 và 100.00 $\implies \mathbf{count} = \mathbf{2}$.
   - Tổng cộng: $2 + 2 + 2 + 2 + 2 = \mathbf{10} = \mathbf{sampleCount}$ (Khớp tuyệt đối 100%).

### 3.3 JSON Payload kỳ vọng từ `GET /api/v1/courses/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/analytics/overview`

```json
{
  "courseId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "generatedAt": "2026-11-18T14:00:00.000Z",
  "eligibleStudents": 4,
  "modules": [
    {
      "moduleId": "b1000000-0000-4000-8000-000000000001",
      "title": "Module B1 - Co ban",
      "orderIndex": 1,
      "requiredLessons": 2,
      "completedStudents": 2,
      "eligibleStudents": 4,
      "completionRate": 50.00
    },
    {
      "moduleId": "b2000000-0000-4000-8000-000000000002",
      "title": "Module B2 - Bo tro",
      "orderIndex": 2,
      "requiredLessons": 0,
      "completedStudents": 0,
      "eligibleStudents": 4,
      "completionRate": null
    },
    {
      "moduleId": "b3000000-0000-4000-8000-000000000003",
      "title": "Module B3 - Nang cao",
      "orderIndex": 3,
      "requiredLessons": 1,
      "completedStudents": 4,
      "eligibleStudents": 4,
      "completionRate": 100.00
    }
  ],
  "scoreHistogram": {
    "basis": "BEST_STORED_STUDENT_QUIZ_PAIR",
    "sampleCount": 10,
    "bins": [
      { "key": "0_20", "lower": 0, "upper": 20, "upperInclusive": false, "count": 2 },
      { "key": "20_40", "lower": 20, "upper": 40, "upperInclusive": false, "count": 2 },
      { "key": "40_60", "lower": 40, "upper": 60, "upperInclusive": false, "count": 2 },
      { "key": "60_80", "lower": 60, "upper": 80, "upperInclusive": false, "count": 2 },
      { "key": "80_100", "lower": 80, "upper": 100, "upperInclusive": true, "count": 2 }
    ]
  }
}
```

---

## 4. BỔ SUNG ÁNH XẠ ĐỊNH DANH CHO BỘ S7-C & S7-D

| Thực thể | Tên Alias đại diện | Chuỗi UUIDv4 cố định | Ghi chú |
|:---|:---|:---|:---|
| **Khóa học S7-C** | `crs_s7_videoquiz` | `cccccccc-cccc-4ccc-8ccc-cccccccccccc` | Khóa học phân tích Video, Drop-off & Quiz |
| **Video Asset C1** | `vid_c1` | `c0000000-0000-4000-8000-000000000001` | Video duration 600s, status = 'ready' |
| **Quiz C1** | `quiz_c1` | `c0000000-0000-4000-8000-000000000002` | Quiz 2 câu (50đ Single, 50đ Multiple), tổng 100đ |
| **Học viên S7-C** | `std_c1` | `c0100000-0000-4000-8000-000000000001` | Active, xem video 2 lần, làm quiz 2 lần |
| **Học viên S7-C** | `std_c2` | `c0200000-0000-4000-8000-000000000002` | Active, xem video 1 lần, nộp quiz rỗng 0đ |
| **Học viên S7-C** | `std_c3` | `c0300000-0000-4000-8000-000000000003` | Active, xem video 1 lần, làm quiz đạt 50đ |
| **Học viên S7-C** | `std_c4` | `c0400000-0000-4000-8000-000000000004` | Active, xem đạt 90%, session counter = 0 |
| **Học viên S7-C** | `std_c5` | `c0500000-0000-4000-8000-000000000005` | **Dropped** (bị loại khỏi mẫu số) |
| **Khóa học S7-D** | `crs_s7_risk` | `dddddddd-dddd-4ddd-8ddd-dddddddddddd` | Khóa học đánh giá rủi ro bỏ cuộc (At-risk) |
| **Học viên S7-D** | `std_d1` | `d0100000-0000-4000-8000-000000000001` | Active, inactive > 7d, quiz < 50đ $\implies$ HIGH_RISK |
| **Học viên S7-D** | `std_d2` | `d0200000-0000-4000-8000-000000000002` | Active, inactive > 7d, quiz $\ge$ 50đ $\implies$ MODERATE_RISK |
| **Học viên S7-D** | `std_d3` | `d0300000-0000-4000-8000-000000000003` | Active, active video, aggregate biên 49.995đ $\implies$ MODERATE_RISK |
| **Học viên S7-D** | `std_d4` | `d0400000-0000-4000-8000-000000000004` | Active, ghi danh đúng 7d (Grace) $\implies$ ON_TRACK |
| **Học viên S7-D** | `std_d5` | `d0500000-0000-4000-8000-000000000005` | Active, học video đều, chưa làm quiz $\implies$ ON_TRACK |
| **Học viên S7-D** | `std_d6` | `d0600000-0000-4000-8000-000000000006` | **Completed** (bị loại khỏi cohort đánh giá risk) |

---

## 5. BỘ DỮ LIỆU S7-C: PHÂN TÍCH VIDEO, DROP-OFF PROXY & BÀI THI QUIZ

### 5.1 Kịch bản & Dữ liệu nguồn thô (Raw Seed Data)
- **Khóa học:** `crs_s7_videoquiz` (`cccccccc-cccc-4ccc-8ccc-cccccccccccc`), trạng thái `published`.
- **Học viên hợp lệ:** `std_c1`, `std_c2`, `std_c3`, `std_c4` (đều có enrollment `active`) $\implies \mathbf{eligibleStudents} = \mathbf{4}$. Học viên `std_c5` trạng thái `dropped` bị loại khỏi mọi phân tích.
- **Nội dung khóa học:**
  - **Bài 1:** Lesson Video (`les_c_v1`, required = true) gắn Video Asset `vid_c1` có `duration = 600s`, status = 'ready'.
  - **Bài 2:** Lesson Quiz (`les_c_q1`, title = *"Bài 2 - Kiểm tra kiến thức C1"*, required = true) gắn Quiz `quiz_c1` gồm:
    - Câu 1: Single choice, 50 điểm (`orderIndex: 1`).
    - Câu 2: Multiple choice all-or-nothing, 50 điểm (`orderIndex: 2`).
    - Tổng điểm quiz = 100 điểm; đạt khi điểm thô $\ge 60\%$.
- **Dữ liệu phiên xem video (`watch_sessions`) của bài 1:**
  - *Phiên 1 (`std_c1`):* `session_watch_seconds = 100`, `max_position = 30` (30/600 = 5% $\implies$ rơi vào bin `[0,10)`).
  - *Phiên 2 (`std_c1`):* `session_watch_seconds = 100`, `max_position = 50` (50/600 = 8.33% $\implies$ rơi vào bin `[0,10)`).
  - *Phiên 3 (`std_c2`):* `session_watch_seconds = 100`, `max_position = 90` (90/600 = 15% $\implies$ rơi vào bin `[10,20)`).
  - *Phiên 4 (`std_c3`):* `session_watch_seconds = 100`, `max_position = 100` (100/600 = 16.67% $\implies$ rơi vào bin `[10,20)`).
  - *Phiên 5 (`std_c4`):* `session_watch_seconds = 540`, `max_position = 540` (540/600 = 90% $\implies$ rơi vào bin `[90,100]`, đạt mốc 90%).
  - *Phiên 6 (`std_c4`):* `session_watch_seconds = 0`, `max_position = 0` $\implies$ Counter = 0 nên **bị loại khỏi mẫu vị trí** (`excludedPositionSessions = 1`), nhưng vẫn cộng vào `totalWatchTime` (0s).
  - *Phiên 7 (`std_c5` - dropped):* `session_watch_seconds = 500`, `max_position = 550` $\implies$ Bị loại bỏ hoàn toàn do học viên dropped.
- **Dữ liệu bài nộp Quiz (`submissions` & `answers`) của bài 2:**
  - `std_c1` nộp 2 lần:
    - Attempt 1: Đúng câu 1 (50đ), sai câu 2 (0đ) $\implies$ Điểm: 50.00đ (`passed = false`).
    - Attempt 2: Đúng cả câu 1 (50đ) và câu 2 (50đ) $\implies$ Điểm: 100.00đ (`passed = true`).
    - $\implies$ `bestStoredScore = 100.00`, từng đạt `passed = true`.
  - `std_c2` nộp 1 lần:
    - Attempt 1: Sai câu 1 (0đ), bỏ trống câu 2 (0đ) $\implies$ Điểm: 0.00đ (`passed = false`).
    - $\implies$ `bestStoredScore = 0.00`, `passed = false`.
  - `std_c3` nộp 1 lần:
    - Attempt 1: Đúng câu 1 (50đ), câu 2 chọn thiếu đáp án (0đ do all-or-nothing) $\implies$ Điểm: 50.00đ (`passed = false`).
    - $\implies$ `bestStoredScore = 50.00`, `passed = false`.
  - `std_c4`: Chưa nộp bài nào.

#### 5.1.1 Bảng hàng dữ liệu thô phiên xem video (`watch_sessions`)
- **Khóa học:** `crs_s7_videoquiz`, Video Asset: `vid_c1` (duration = 600s).

| Session ID | Học viên | `tracking_started_at` | `session_watch_seconds` | `max_position` | Phân loại mẫu | Ghi chú |
|:---|:---:|:---:|:---:|:---:|:---:|:---|
| `watch_c0` | `std_c1` | `2026-11-18T13:00:00.000Z` | 100 | 30 | `positionSample` | Rơi vào bin `0_10` |
| `watch_c1` | `std_c1` | `2026-11-18T13:10:00.000Z` | 100 | 50 | `positionSample` | Rơi vào bin `0_10` |
| `watch_c2` | `std_c2` | `2026-11-18T13:20:00.000Z` | 100 | 90 | `positionSample` | Rơi vào bin `10_20` |
| `watch_c3` | `std_c3` | `2026-11-18T13:30:00.000Z` | 100 | 100 | `positionSample` | Rơi vào bin `10_20` |
| `watch_c4` | `std_c4` | `2026-11-18T13:40:00.000Z` | 540 | 540 | `positionSample` | Rơi vào bin `90_100` (đạt 90%) |
| `watch_c5` | `std_c4` | `2026-11-18T13:55:00.000Z` | 0 | 0 | `excludedPosition` | Counter = 0 (tính vào watch time = 0s) |
| `watch_c6` | `std_c5` | `2026-11-18T13:00:00.000Z` | 500 | 550 | Bị loại | Học viên dropped |

*Xác nhận:* Cả 7 phiên đều có giá trị `tracking_started_at` cụ thể.
*Giới hạn kiểm thử Quiz:* Bộ S7-C đối chiếu các chỉ số tổng hợp (`averageScore`, `passRate`, `hardestQuestion`) từ trường `awarded_points` đã ghi nhận trong bảng `answers`; **chưa bao gồm kiểm thử thuật toán chấm điểm all-or-nothing cấp options** do chưa có các mã selected options UUID cụ thể trong lượt này.

### 5.2 Các bước tính toán số học độc lập (Hand Calculations)

#### A. Chỉ số Video Analytics (`vid_c1`):
1. **Tổng thời gian xem thực tế (`totalWatchTime`):**
   - Cộng dồn counter hợp lệ của 6 phiên của học viên eligible:
     $$100 + 100 + 100 + 100 + 540 + 0 = \mathbf{940\ \text{giây}}.$$
2. **Số phiên mẫu vị trí (`positionSampleSessions`):**
   - Các phiên có `session_watch_seconds > 0` và `0 <= max_position <= 600`: Phiên 1, 2, 3, 4, 5 $\implies \mathbf{positionSampleSessions} = \mathbf{5}$.
   - Phiên 6 có counter = 0 $\implies \mathbf{excludedPositionSessions} = \mathbf{1}$.
3. **Tỷ lệ phiên đạt 90% (`videoCompletionRate`):**
   - Chỉ có Phiên 5 đạt $540\text{s} \ge 600 \times 0.9 = 540\text{s} \implies \mathbf{completionSessions} = \mathbf{1}$.
   - $\implies \mathbf{videoCompletionRate} = (1 / 5) \times 100\% = \mathbf{20.00\%}$.
4. **Phân bố 10 Bins vị trí và Điểm rơi ước tính (`dropOffProxy`):**
   - Bin `0_10` $[0, 10\%)$: Phiên 1 (5%), Phiên 2 (8.33%) $\implies \mathbf{count} = \mathbf{2}$.
   - Bin `10_20` $[10, 20\%)$: Phiên 3 (15%), Phiên 4 (16.67%) $\implies \mathbf{count} = \mathbf{2}$.
   - Bin `90_100` $[90, 100\%]$: Phiên 5 (90%) $\implies \mathbf{count} = \mathbf{1}$.
   - Các bins còn lại (`20_30`, `30_40`, `40_50`, `50_60`, `60_70`, `70_80`, `80_90`): $\mathbf{count} = \mathbf{0}$.
   - Tổng số mẫu: $2 + 2 + 0 + 0 + 0 + 0 + 0 + 0 + 0 + 1 = 5 = \text{positionSampleSessions}$.
   - **Xác định Drop-off Proxy (Quy tắc Tie-break):**
     - Xét 9 bins dưới 90%: Bin `0_10` (count = 2) và Bin `10_20` (count = 2) đồng hạng lớn nhất.
     - Theo hợp đồng Sprint 7, khi đồng hạng ưu tiên chọn bin xuất hiện sớm hơn $\implies$ Chọn **`binKey: "0_10"`** với $\mathbf{count} = \mathbf{2}$.
     - $\implies \mathbf{shareOfSample} = (2 / 5) \times 100\% = \mathbf{40.00\%}$.

#### B. Chỉ số Quiz Analytics (`quiz_c1`):
1. **Học viên tham gia & Lượt nộp bài:**
   - $\text{eligibleStudents} = 4$.
   - Có 3 học viên tham gia (`std_c1`, `std_c2`, `std_c3`) $\implies \mathbf{attemptedStudents} = \mathbf{3}$, $\mathbf{submittedStudents} = \mathbf{3}$.
   - $\implies \mathbf{attemptRate} = (3 / 4) \times 100\% = \mathbf{75.00\%}$.
   - Tổng số lượt nộp (attempts): `std_c1` (2) + `std_c2` (1) + `std_c3` (1) $\implies \mathbf{submittedAttempts} = \mathbf{4}$.
2. **Điểm trung bình lớp (`averageScore`):**
   - Danh sách best score của 3 học viên đã nộp: $100.00 (\text{std\_c1}) + 0.00 (\text{std\_c2}) + 50.00 (\text{std\_c3}) = 150.00$.
   - $\implies \mathbf{averageScore} = 150.00 / 3 = \mathbf{50.00}$.
3. **Tỷ lệ đạt của lớp (`passRate`):**
   - Trong số 3 học viên đã nộp, chỉ có `std_c1` đạt ở lần 2 (100% $\ge 60\%$). Hai bạn còn lại cao nhất chỉ đạt 0% và 50% (< 60%).
   - $\implies \mathbf{passRate} = (1 / 3) \times 100\% = 33.333\% \implies \mathbf{33.33\%}$.
4. **Câu hỏi khó nhất (`hardestQuestion`):**
   - Xét trên toàn bộ 4 lượt nộp submitted:
     - Câu 1 (Single, 50đ): `std_c1` (lần 1 đúng, lần 2 đúng), `std_c2` (sai), `std_c3` (đúng) $\implies$ Đúng 3/4 lượt $\implies \text{successRate} = (3/4) \times 100\% = \mathbf{75.00\%}$.
     - Câu 2 (Multiple, 50đ): `std_c1` (lần 1 sai, lần 2 đúng), `std_c2` (bỏ trống tính sai), `std_c3` (chọn thiếu tính sai) $\implies$ Đúng 1/4 lượt $\implies \text{successRate} = (1/4) \times 100\% = \mathbf{25.00\%}$.
   - $\implies$ Câu 2 có tỷ lệ đúng thấp nhất ($25.00\% < 75.00\%$) $\implies$ Là **`hardestQuestion`** (`orderIndex: 2`, `correctAttempts: 1`, `submittedAttempts: 4`, `successRate: 25.00`).

---

### 5.3 JSON Payload kỳ vọng từ các API S7-C

#### A. Kỳ vọng từ `GET /api/v1/courses/cccccccc-cccc-4ccc-8ccc-cccccccccccc/analytics/videos`:
```json
{
  "courseId": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  "generatedAt": "2026-11-18T14:00:00.000Z",
  "items": [
    {
      "videoId": "c0000000-0000-4000-8000-000000000001",
      "lessonId": "c1000000-0000-4000-8000-000000000001",
      "title": "Bai 1 - Video huong dan",
      "duration": 600,
      "totalWatchTime": 940,
      "positionSampleSessions": 5,
      "excludedPositionSessions": 1,
      "completionSessions": 1,
      "videoCompletionRate": 20.00,
      "positionBins": [
        { "key": "0_10", "lowerPercent": 0, "upperPercent": 10, "upperInclusive": false, "count": 2 },
        { "key": "10_20", "lowerPercent": 10, "upperPercent": 20, "upperInclusive": false, "count": 2 },
        { "key": "20_30", "lowerPercent": 20, "upperPercent": 30, "upperInclusive": false, "count": 0 },
        { "key": "30_40", "lowerPercent": 30, "upperPercent": 40, "upperInclusive": false, "count": 0 },
        { "key": "40_50", "lowerPercent": 40, "upperPercent": 50, "upperInclusive": false, "count": 0 },
        { "key": "50_60", "lowerPercent": 50, "upperPercent": 60, "upperInclusive": false, "count": 0 },
        { "key": "60_70", "lowerPercent": 60, "upperPercent": 70, "upperInclusive": false, "count": 0 },
        { "key": "70_80", "lowerPercent": 70, "upperPercent": 80, "upperInclusive": false, "count": 0 },
        { "key": "80_90", "lowerPercent": 80, "upperPercent": 90, "upperInclusive": false, "count": 0 },
        { "key": "90_100", "lowerPercent": 90, "upperPercent": 100, "upperInclusive": true, "count": 1 }
      ],
      "dropOffProxy": {
        "method": "MAX_POSITION_SESSION_PROXY",
        "binKey": "0_10",
        "count": 2,
        "shareOfSample": 40.00
      }
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

#### B. Kỳ vọng từ `GET /api/v1/courses/cccccccc-cccc-4ccc-8ccc-cccccccccccc/analytics/quizzes`:
```json
{
  "courseId": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  "generatedAt": "2026-11-18T14:00:00.000Z",
  "items": [
    {
      "quizId": "c0000000-0000-4000-8000-000000000002",
      "lessonId": "c1000000-0000-4000-8000-000000000002",
      "title": "Bài 2 - Kiểm tra kiến thức C1",
      "eligibleStudents": 4,
      "attemptedStudents": 3,
      "submittedStudents": 3,
      "submittedAttempts": 4,
      "averageScore": 50.00,
      "passRate": 33.33,
      "attemptRate": 75.00,
      "hardestQuestion": {
        "questionId": "c2000000-0000-4000-8000-000000000002",
        "orderIndex": 2,
        "correctAttempts": 1,
        "submittedAttempts": 4,
        "successRate": 25.00
      }
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

---

## 6. BỘ DỮ LIỆU S7-D: CẢNH BÁO NGUY CƠ HỌC VIÊN (AT-RISK HEURISTICS)

### 6.1 Kịch bản & Mốc thời gian chuẩn hóa
- **Khóa học:** `crs_s7_risk` (`dddddddd-dddd-4ddd-8ddd-dddddddddddd`), trạng thái `published`.
- **Mốc thời gian đánh giá cố định (`asOf` UTC):** **`2026-11-18T12:00:00.000Z`**.
- **Ngưỡng thời gian 7 ngày:** $7 \times 24\text{h} = 604,800\text{s} \implies$ Mốc biên là **`2026-11-11T12:00:00.000Z`**.
- **Cohort đánh giá:** Chỉ xét các học viên có `enrollments.status = 'active'`. (Học viên `std_d6` có `status = 'completed'` bị loại hoàn toàn).

### 6.2 Ma trận dữ liệu thô và Phân loại từng học viên:

| Học viên | Ngày ghi danh (`enrolledAt`) | Lần cập nhật video gần nhất (`lastActivityAt`) | Điểm Best Stored Quiz | Ân hạn (`grace`) | Inactive > 7d (`inactive`) | Điểm < 50 (`lowScore`) | Xếp loại (`riskLevel`) | Mã lý do (`reasons`) |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---|
| **`std_d1`** | `2026-10-01T00:00:00Z` | `2026-11-01T00:00:00Z` | Q1: 30.00đ<br>Q2: 40.00đ | `false` | **`true`** (17.5 ngày) | **`true`** (avg = 35.00) | **`HIGH_RISK`** | `NO_VIDEO_PROGRESS_OVER_7_DAYS`<br>`AVERAGE_QUIZ_SCORE_BELOW_50` |
| **`std_d2`** | `2026-10-01T00:00:00Z` | `2026-11-05T12:00:00Z` | Q1: 80.00đ<br>Q2: 90.00đ | `false` | **`true`** (13.0 ngày) | `false` (avg = 85.00) | **`MODERATE_RISK`** | `NO_VIDEO_PROGRESS_OVER_7_DAYS` |
| **`std_d3`** | `2026-10-01T00:00:00Z` | `2026-11-16T12:00:00Z` | Q1: 49.99đ<br>Q2: 50.00đ | `false` | `false` (2.0 ngày) | **`true`** (avg thô 49.995đ) | **`MODERATE_RISK`** | `AVERAGE_QUIZ_SCORE_BELOW_50` |
| **`std_d4`** | `2026-11-11T12:00:00Z` | Chưa xem (dùng `enrolledAt`) | Q1: 40.00đ | **`true`** (Đúng 7 ngày) | `false` (bị ân hạn ghi đè) | `false` (bị ân hạn ghi đè) | **`ON_TRACK`** | `NEW_ENROLLMENT_GRACE_PERIOD` |
| **`std_d5`** | `2026-10-01T00:00:00Z` | `2026-11-17T12:00:00Z` | Chưa nộp bài nào | `false` | `false` (1.0 ngày) | `false` (chưa làm bài) | **`ON_TRACK`** | `NO_QUIZ_SUBMISSION` |
| *`std_d6`* | *2026-09-01T00:00:00Z* | *2026-10-20T00:00:00Z* | *Q1: 100.00đ* | *-* | *-* | *-* | *(Bị loại)* | *Học viên completed không thuộc cohort* |

#### 6.2.1 Bảng hàng dữ liệu thô tiến độ bài học (`lesson_progress`)
- Khóa học có 2 bài học bắt buộc: `les_d_v1` (Video) và `les_d_q1` (Quiz 1). Bài học `les_d_q2` (Quiz 2) là tùy chọn (`required = false`).
- Dưới đây là 12 hàng tiến độ độc lập để nạp vào Database:

| Học viên | Bài học (`lesson_id`) | Có hàng? | `completed` | `percent` | `last_position` | `updated_at` | Đóng góp vào Course Progress |
|:---:|:---:|:---:|:---:|:---:|:---:|:---|:---:|
| `std_d1` | `les_d_v1` (Video) | Có | `false` | 40.00 | 240 | `2026-11-01T00:00:00.000000Z` | 0 / 2 bài |
| `std_d1` | `les_d_q1` (Quiz 1) | Có | `false` | 0.00 | 0 | `2026-11-01T00:00:00.000000Z` | (0.00%, completed: false) |
| `std_d2` | `les_d_v1` (Video) | Có | `true` | 95.00 | 570 | `2026-11-05T12:00:00.000000Z` | 1 / 2 bài |
| `std_d2` | `les_d_q1` (Quiz 1) | Có | `false` | 0.00 | 0 | `2026-11-05T12:00:00.000000Z` | (50.00%, completed: false) |
| `std_d3` | `les_d_v1` (Video) | Có | `true` | 92.00 | 552 | `2026-11-16T12:00:00.000000Z` | 1 / 2 bài |
| `std_d3` | `les_d_q1` (Quiz 1) | Có | `false` | 0.00 | 0 | `2026-11-16T12:00:00.000000Z` | (50.00%, completed: false) |
| `std_d4` | `les_d_v1` (Video) | **Không** | - | - | - | `NULL` (chưa học bài nào) | 0 / 2 bài |
| `std_d4` | `les_d_q1` (Quiz 1) | Có | `false` | 0.00 | 0 | `2026-11-11T12:00:00.000000Z` | (0.00%, completed: false) |
| `std_d5` | `les_d_v1` (Video) | Có | `true` | 90.00 | 540 | `2026-11-17T12:00:00.000000Z` | 1 / 2 bài |
| `std_d5` | `les_d_q1` (Quiz 1) | **Không** | - | - | - | `NULL` (chưa từng làm quiz) | (50.00%, completed: false) |
| `std_d6` | `les_d_v1` (Video) | Có | `true` | 100.00 | 600 | `2026-10-20T00:00:00.000000Z` | 2 / 2 bài |
| `std_d6` | `les_d_q1` (Quiz 1) | Có | `true` | 100.00 | 0 | `2026-10-20T00:00:00.000000Z` | (100.00%, completed: true) |

#### Giải thích chi tiết các ca kiểm chứng biên đặc thù:
1. **Ca điểm biên 49.995 (`std_d3`):**
   - Hai bài quiz có điểm lưu tốt nhất là 49.99 và 50.00. Điểm trung bình thô: $(49.99 + 50.00) / 2 = \mathbf{49.995}$.
   - Mặc dù khi xuất ra JSON hiển thị làm tròn 2 chữ số thập phân là `50.00`, nhưng việc so sánh ngưỡng quy định chặt chẽ là xét trên giá trị thô: $49.995 < 50.0 \implies \mathbf{lowScore = true} \implies$ Xếp loại **`MODERATE_RISK`**.
2. **Ca ân hạn đúng 7 ngày (`std_d4`):**
   - Đăng ký vào đúng thời điểm $asOf - 7 \times 24\text{h}$ (`2026-11-11T12:00:00.000Z`) $\implies$ Thỏa mãn điều kiện $enrolledAt \ge asOf - 7\text{d}$.
   - Do đang trong thời gian ân hạn, học viên được xếp **`ON_TRACK`** và mã lý do chỉ ghi `NEW_ENROLLMENT_GRACE_PERIOD`, các vi phạm thời gian hay điểm số (40đ) bị ghi đè và không hiển thị.
3. **Ca chưa làm Quiz (`std_d5`):**
   - `averageQuizScore = null`, không tự quy về 0 điểm; gán mã lý do bổ trợ `NO_QUIZ_SUBMISSION`.

### 6.3 Thống kê Tổng thể Cohort (`summary`):
- Tổng số học viên active hợp lệ: $\mathbf{activeStudents} = \mathbf{5}$.
- `highRisk`: 1 học viên (`std_d1`).
- `moderateRisk`: 2 học viên (`std_d2`, `std_d3`).
- `onTrack`: 2 học viên (`std_d4`, `std_d5`).
- Kiểm tra tính bất biến: $1 + 2 + 2 = 5 = \text{activeStudents}$ (Khớp 100%).

### 6.4 Thứ tự sắp xếp hàng (`items`):
Theo đúng hợp đồng thiết kế, danh sách được sắp xếp theo:
`riskLevel (HIGH_RISK -> MODERATE_RISK -> ON_TRACK) -> lastActivityAt ASC -> studentId ASC`.
1. `std_d1` (HIGH_RISK)
2. `std_d2` (MODERATE_RISK, lastActivityAt: 2026-11-05)
3. `std_d3` (MODERATE_RISK, lastActivityAt: 2026-11-16)
4. `std_d4` (ON_TRACK, lastActivityAt: 2026-11-11)
5. `std_d5` (ON_TRACK, lastActivityAt: 2026-11-17)

### 6.5 JSON Payload kỳ vọng từ `GET /api/v1/courses/dddddddd-dddd-4ddd-8ddd-dddddddddddd/risk-students`:
```json
{
  "courseId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  "generatedAt": "2026-11-18T12:00:00.000Z",
  "summary": {
    "activeStudents": 5,
    "highRisk": 1,
    "moderateRisk": 2,
    "onTrack": 2
  },
  "items": [
    {
      "studentId": "d0100000-0000-4000-8000-000000000001",
      "name": "Nguyen Van D1",
      "enrolledAt": "2026-10-01T00:00:00.000000Z",
      "riskLevel": "HIGH_RISK",
      "reasons": [
        "NO_VIDEO_PROGRESS_OVER_7_DAYS",
        "AVERAGE_QUIZ_SCORE_BELOW_50"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-01T00:00:00.000000Z",
        "daysInactive": 17.50,
        "averageQuizScore": 35.00,
        "submittedQuizCount": 2,
        "courseProgress": {
          "requiredLessons": 2,
          "completedLessons": 0,
          "percent": 0.00,
          "completed": false
        }
      }
    },
    {
      "studentId": "d0200000-0000-4000-8000-000000000002",
      "name": "Tran Thi D2",
      "enrolledAt": "2026-10-01T00:00:00.000000Z",
      "riskLevel": "MODERATE_RISK",
      "reasons": [
        "NO_VIDEO_PROGRESS_OVER_7_DAYS"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-05T12:00:00.000000Z",
        "daysInactive": 13.00,
        "averageQuizScore": 85.00,
        "submittedQuizCount": 2,
        "courseProgress": {
          "requiredLessons": 2,
          "completedLessons": 1,
          "percent": 50.00,
          "completed": false
        }
      }
    },
    {
      "studentId": "d0300000-0000-4000-8000-000000000003",
      "name": "Le Van D3",
      "enrolledAt": "2026-10-01T00:00:00.000000Z",
      "riskLevel": "MODERATE_RISK",
      "reasons": [
        "AVERAGE_QUIZ_SCORE_BELOW_50"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-16T12:00:00.000000Z",
        "daysInactive": 2.00,
        "averageQuizScore": 50.00,
        "submittedQuizCount": 2,
        "courseProgress": {
          "requiredLessons": 2,
          "completedLessons": 1,
          "percent": 50.00,
          "completed": false
        }
      }
    },
    {
      "studentId": "d0400000-0000-4000-8000-000000000004",
      "name": "Pham Thi D4",
      "enrolledAt": "2026-11-11T12:00:00.000000Z",
      "riskLevel": "ON_TRACK",
      "reasons": [
        "NEW_ENROLLMENT_GRACE_PERIOD"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-11T12:00:00.000000Z",
        "daysInactive": 7.00,
        "averageQuizScore": 40.00,
        "submittedQuizCount": 1,
        "courseProgress": {
          "requiredLessons": 2,
          "completedLessons": 0,
          "percent": 0.00,
          "completed": false
        }
      }
    },
    {
      "studentId": "d0500000-0000-4000-8000-000000000005",
      "name": "Hoang Van D5",
      "enrolledAt": "2026-10-01T00:00:00.000000Z",
      "riskLevel": "ON_TRACK",
      "reasons": [
        "NO_QUIZ_SUBMISSION"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-17T12:00:00.000000Z",
        "daysInactive": 1.00,
        "averageQuizScore": null,
        "submittedQuizCount": 0,
        "courseProgress": {
          "requiredLessons": 2,
          "completedLessons": 1,
          "percent": 50.00,
          "completed": false
        }
      }
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 5
}
```

## 7. BẢNG HÀNG DỮ LIỆU THÔ VÀ ĐẶC TẢ CÁC CA BIÊN BỔ SUNG (COV-11 & COV-12)

Để phục vụ kiểm thử độc lập mà không ảnh hưởng tới 4 bộ dữ liệu mẫu đã accepted, các ca biên thời gian được thiết lập trên khóa học kiểm chứng `crs_s7_edge` (`e7000000-0000-4000-8000-000000000000`) với đồng hồ cố định `asOf = 2026-11-18T12:00:00.000000Z`:

### 7.1 Bảng hàng dữ liệu nguồn (`enrollments`, `lesson_progress`, `submissions`):

| Alias học viên | UUID học viên | `enrolled_at` | Mốc cập nhật video (`lesson_progress.updated_at`) | Best Score Quiz | Mốc thời gian so với `asOf - 7d` | Phân loại `riskLevel` kỳ vọng | Mã `reasons` kỳ vọng |
|:---|:---|:---:|:---:|:---:|:---:|:---:|:---|
| **`std_cov11_exact`** *(COV-11)* | `e7100000-0000-4000-8000-000000000001` | `2026-10-01T00:00:00.000000Z` | `2026-11-11T12:00:00.000000Z` | 80.00đ | Đúng 7 ngày 0 giây (không < ngưỡng) | **`ON_TRACK`** | `[]` (rỗng, không vi phạm) |
| **`std_cov11_over`** *(COV-11)* | `e7100000-0000-4000-8000-000000000002` | `2026-10-01T00:00:00.000000Z` | `2026-11-11T11:59:59.000000Z` | 80.00đ | Hơn 7 ngày 1 giây (< ngưỡng) | **`MODERATE_RISK`** | `["NO_VIDEO_PROGRESS_OVER_7_DAYS"]` |
| **`std_cov12_future`** *(COV-12)* | `e7100000-0000-4000-8000-000000000003` | `2026-10-01T00:00:00.000000Z` | `2026-11-19T12:00:00.000000Z` | 40.00đ | Tương lai (+1 ngày) | **`MODERATE_RISK`** | `["AVERAGE_QUIZ_SCORE_BELOW_50"]` |

### 7.2 Phân tích kết quả kỳ vọng độc lập:
1. **`std_cov11_exact` (Đúng 7 ngày):** Học viên đăng ký từ lâu (`grace = false`). Vì `lastActivityAt = asOf - 7d` nên biểu thức so sánh `< (asOf - 7d)` trả về `false` $\implies$ Không bị gắn cờ inactive, `daysInactive = 7.00`, điểm quiz 80.00đ $\ge 50$đ $\implies$ Xếp loại **`ON_TRACK`**.
2. **`std_cov11_over` (Hơn 7 ngày 1 giây):** Vì `lastActivityAt < asOf - 7d` (lệch 1 giây) $\implies$ Bị gắn cờ inactive, `daysInactive = 7.00`, điểm quiz 80.00đ $\implies$ Xếp loại **`MODERATE_RISK`** với lý do `NO_VIDEO_PROGRESS_OVER_7_DAYS`.
3. **`std_cov12_future` (Timestamp tương lai):** `lastActivityAt` ở tương lai $\implies$ Hàm `GREATEST(0, ...)` clamp ngày không hoạt động về `daysInactive = 0.00` và `inactive = false`. Tuy nhiên, vì điểm quiz trung bình là 40.00đ ($< 50.0$đ) $\implies$ Vẫn bị xếp loại **`MODERATE_RISK`** với lý do `AVERAGE_QUIZ_SCORE_BELOW_50` (chứng minh hệ thống không bỏ sót rủi ro học lực).

---

## 8. MA TRẬN BAO PHỦ KIỂM THỬ (TEST COVERAGE STATUS)

| Mã Case | Yêu cầu / Biên kiểm thử | Phép tính / Expected | Raw rows nạp được | Trạng thái xác nhận | Ghi chú kỹ thuật |
|:---|---|:---:|:---:|:---:|:---|
| **COV-01** | Cold-start 0 enrollment | Có (S7-A) | Đã nạp | **Đã kiểm chứng** | 0 student, counts = 0, rates = null |
| **COV-02** | Module rỗng, dở dang, hoàn thành | Có (S7-B) | Đã nạp | **Đã kiểm chứng** | `std_b02` hoàn thành Video 1, chưa hoàn thành Quiz 1 |
| **COV-03** | 5 Bins phổ điểm biên [0,20)..[80,100] | Có (S7-B) | Đã nạp | **Đã kiểm chứng** | 10 cặp bài nộp, Quiz 3 là optional trong Module B2 |
| **COV-04** | Điểm thô biên 59.995% vs 60.000% | Có (Mục 3.1.1) | **Đã có rows cụ thể** | **Sẵn sàng test (Q09)** | 23 câu hỏi, tổng 20.000đ: 11.999đ fail vs 12.000đ pass |
| **COV-05** | Watch Time tách riêng Position samples | Có (S7-C) | Đã nạp | **Đã kiểm chứng** | Watch Time 940s (7 sessions), Sample 5 sessions |
| **COV-06** | Drop-off Proxy & Tie-breaker | Có (S7-C) | Đã nạp | **Đã kiểm chứng** | Đồng hạng bin `0_10` và `10_20` $\implies$ chọn `0_10` (share 40.00%) |
| **COV-07** | Hardest Question & All-or-nothing | Có (S7-C) | Đã nạp | **Đã kiểm chứng** | Câu 2 multiple-choice tỷ lệ đúng 25.00% |
| **COV-08** | At-risk Grace period đúng 7 ngày | Có (S7-D) | Đã nạp | **Đã kiểm chứng** | `std_d4` kiểm tra biên ân hạn (`enrolledAt = asOf - 7d`) |
| **COV-09** | At-risk Điểm aggregate biên 49.995 | Có (S7-D) | Đã nạp | **Đã kiểm chứng** | `std_d3` lowScore = true dù hiển thị 50.00đ |
| **COV-10** | Học viên completed bị loại khỏi At-risk | Có (S7-D) | Đã nạp | **Đã kiểm chứng** | `std_d6` bị loại khỏi cohort active |
| **COV-11** | Inactive boundary học viên cũ (Đúng 7d vs >7d 1s) | Có (Mục 7) | **Đã có rows cụ thể** | **Sẵn sàng test (Q09)** | `std_cov11_exact` (ON_TRACK) vs `std_cov11_over` (MODERATE_RISK) |
| **COV-12** | Timestamp nguồn ở tương lai nhưng điểm thấp | Có (Mục 7) | **Đã có rows cụ thể** | **Sẵn sàng test (Q09)** | `std_cov12_future` (clamp days=0.00, MODERATE_RISK do quiz < 50) |
| **COV-13** | Phân trang (Page / Limit) & Filter riskLevel | API Test | Đã có | **Theo dõi QA** | Thuộc phạm vi kiểm thử tự động của Backend |