# BẢN DỮ LIỆU ĐỐI CHỨNG TÍNH TAY CHUẨN SPRINT 7 (GROUND TRUTH DATASETS)

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Phân hệ:** Analytics nâng cao & Cảnh báo học viên At-risk (Sprint 7)
- **Tác giả:** Trần Nguyễn Nhật Linh (M5 — PO/BA & Video Analytics Lead)
- **Mã nhiệm vụ:** `PM-DROPOFF-01` (Refs `#48`)
- **Tài liệu tham chiếu:** `docs/sprint7-contract.md`, `docs/sprint7-execution-plan.md`
- **Mục đích:** Cung cấp nguồn dữ liệu thô (raw inputs), ánh xạ UUID cố định, công thức tính tay chi tiết và kết quả JSON kỳ vọng độc lập để Backend (Quân), Frontend (An) và QA (Tài/Quân) đối chứng kiểm thử.

---

## 1. BẢNG ÁNH XẠ ĐỊNH DANH (ALIAS → UUID MAPPING)

Tất cả các định danh alias trong tài liệu này được ánh xạ cố định sang UUIDv4 chuẩn để dùng chung cho script seed kiểm thử:

| Thực thể | Tên Alias đại diện | Chuỗi UUIDv4 cố định | Ghi chú |
|:---|:---|:---|:---|
| **Giảng viên** | `usr_instructor_01` | `11111111-1111-4111-8111-111111111111` | Owner của các khóa học S7 |
| **Khóa học S7-A** | `crs_s7_empty` | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | Khóa học rỗng (Cold-start) |
| **Khóa học S7-B** | `crs_s7_boundary` | `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | Khóa học kiểm tra biên phổ điểm/module |
| **Học viên S7-B** | `std_b01` | `b0100000-0000-4000-8000-000000000001` | Active, hoàn thành Mod 1 & Mod 3 |
| **Học viên S7-B** | `std_b02` | `b0200000-0000-4000-8000-000000000002` | Active, hoàn thành Mod 3, dở dang Mod 1 |
| **Học viên S7-B** | `std_b03` | `b0300000-0000-4000-8000-000000000003` | Active, chưa hoàn thành Mod 1, xong Mod 3 |
| **Học viên S7-B** | `std_b04` | `b0400000-0000-4000-8000-000000000004` | Completed toàn khóa |
| **Học viên S7-B** | `std_b05` | `b0500000-0000-4000-8000-000000000005` | **Dropped** (bị loại khỏi mẫu số) |

---

## 2. BỘ DỮ LIỆU S7-A: KHỞI ĐẦU LẠNH (COLD-START / EMPTY COURSE)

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
- **Cấu trúc nội dung:**
  - **Module 1 (`mod_b1`, orderIndex: 1):** 2 bài bắt buộc (Video 1 + Quiz 1). $\implies \text{requiredLessons} = 2$.
  - **Module 2 (`mod_b2`, orderIndex: 2):** 0 bài bắt buộc (chỉ có 1 video tùy chọn). $\implies \text{requiredLessons} = 0$.
  - **Module 3 (`mod_b3`, orderIndex: 3):** 1 bài bắt buộc (Quiz 2). $\implies \text{requiredLessons} = 1$.
- **Danh sách 5 học viên ghi danh:**
  - `std_b01`, `std_b02`, `std_b03`, `std_b04`: Trạng thái `active` hoặc `completed` $\implies \mathbf{eligibleStudents} = \mathbf{4}$.
  - `std_b05`: Trạng thái **`dropped`** $\implies$ **Bị loại bỏ hoàn toàn** khỏi mẫu số và phân tích.
- **Dữ liệu hoàn thành bài học (lesson_progress):**
  - `std_b01`: Hoàn thành cả 2 bài của Mod 1 (`completed = true`) và 1 bài của Mod 3 (`completed = true`).
  - `std_b02`: Chỉ hoàn thành 1/2 bài của Mod 1; hoàn thành 1/1 bài của Mod 3.
  - `std_b03`: Hoàn thành 0/2 bài của Mod 1; hoàn thành 1/1 bài của Mod 3.
  - `std_b04`: Hoàn thành cả 2 bài Mod 1 và 1 bài Mod 3.
  - `std_b05` (dropped): Đã hoàn thành hết nhưng bị loại do status dropped.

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

*(Đặc biệt ca kiểm chứng điểm biên: Nếu có cặp đạt điểm thô 59.995% lưu thành 60.00 thì điểm lưu 60.00 sẽ rơi vào bin `[60,80)`, vì cơ sở histogram quy định chặt chẽ là `BEST_STORED_STUDENT_QUIZ_PAIR`).*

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
      "enrolledAt": "2026-10-01T00:00:00.000Z",
      "riskLevel": "HIGH_RISK",
      "reasons": [
        "NO_VIDEO_PROGRESS_OVER_7_DAYS",
        "AVERAGE_QUIZ_SCORE_BELOW_50"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-01T00:00:00.000Z",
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
      "enrolledAt": "2026-10-01T00:00:00.000Z",
      "riskLevel": "MODERATE_RISK",
      "reasons": [
        "NO_VIDEO_PROGRESS_OVER_7_DAYS"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-05T12:00:00.000Z",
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
      "enrolledAt": "2026-10-01T00:00:00.000Z",
      "riskLevel": "MODERATE_RISK",
      "reasons": [
        "AVERAGE_QUIZ_SCORE_BELOW_50"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-16T12:00:00.000Z",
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
      "enrolledAt": "2026-11-11T12:00:00.000Z",
      "riskLevel": "ON_TRACK",
      "reasons": [
        "NEW_ENROLLMENT_GRACE_PERIOD"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-11T12:00:00.000Z",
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
      "enrolledAt": "2026-10-01T00:00:00.000Z",
      "riskLevel": "ON_TRACK",
      "reasons": [
        "NO_QUIZ_SUBMISSION"
      ],
      "metrics": {
        "lastActivityAt": "2026-11-17T12:00:00.000Z",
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