# BÁO CÁO ĐỐI CHIẾU SỐ LIỆU THỰC TẾ & BỔ SUNG CA BIÊN SPRINT 7
# (SPRINT 7 DISCREPANCY & SUPPLEMENTARY EDGE CASES REPORT)

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Phân hệ:** Analytics nâng cao & Cảnh báo học viên At-risk (Sprint 7)
- **Tác giả:** Trần Nguyễn Nhật Linh (M5 — PO/BA)
- **Mã nhiệm vụ:** `PM-DROPOFF-01` (Refs `#48`)
- **Mốc đối chiếu & Nguồn gốc từng lượt (Evidence Provenance):**
  - **Official API/DB (24/11):** Thực chạy tại Backend `7a27daa`.
  - **Official UI (25/11):** Thực chạy tại UI checkout `d4eaca` / Backend `7a27daa`.
  - **An Compose E2E (3/3 luồng):** Thực chạy trên Compose `9181cff` (`09ad35a` là head PR chứa evidence #160).
  - **Quân Compose Delta (11/11 nhóm):** Thực chạy tại `b521e7f676bf465a30ca0bcf47df2c0992fd1701`.
  - **Gói closeout ZIP (25/11):** SHA-256 `f71fa93bc4200f0df2d39b97b87c24e62c26d86230ac8c47c05d8ed108f75f0c`.
  - **CI #172:** Event head `34abe883`, actual CI merge checkout `3348bca` (phân biệt với merge `main` `7d67f35`).

---

## 1. KẾT QUẢ ĐỐI CHIẾU 4 BỘ DỮ LIỆU GROUND TRUTH (ACTUAL VS. EXPECTED)

Đã đối chiếu chéo giữa kết quả tính tay kỳ vọng (Expected) trong `docs/sprint7-ground-truth.md` với kết quả phản hồi thực tế (Actual) từ API Backend (Quân) và giao diện Frontend (An):

| Bộ dữ liệu | Chỉ số kiểm tra | Giá trị tính tay (Expected) | Giá trị thực tế (Actual) | Kết luận |
|:---|:---|:---:|:---:|:---:|
| **Bộ S7-A** *(Cold-Start)* | `eligibleStudents`<br>`completionRate`<br>`scoreHistogram`<br>`totalWatchTime` | `0`<br>`null`<br>5 bins đều `count = 0`<br>`null` | `0`<br>`null`<br>5 bins đều `count = 0`<br>*Chưa đo tại nguồn này (endpoint overview không chứa totalWatchTime)* | ✅ **KHỚP 100% CÁC CHỈ SỐ CÓ TRONG OVERVIEW** |
| **Bộ S7-B** *(Boundaries)* | `eligibleStudents`<br>`completionRate` (Mod 1/2/3)<br>`scoreHistogram` (5 bins)<br>`sampleCount` | `4`<br>`50.00%` / `null` / `100.00%`<br>Mỗi bin đúng 2 mẫu<br>`10` | `4`<br>`50.00%` / `null` / `100.00%`<br>Mỗi bin đúng 2 mẫu<br>`10` | ✅ **KHỚP 100% (0 sai lệch)** |
| **Bộ S7-C** *(Video/Quiz)* | `totalWatchTime`<br>`positionSampleSessions`<br>`videoCompletionRate`<br>`dropOffProxy`<br>`averageScore` / `passRate`<br>`hardestQuestion` | `940s`<br>`5`<br>`20.00%`<br>`binKey: "0_10"`, `share: 40.00%`<br>`50.00` / `33.33%`<br>Câu 2 (`successRate: 25.00%`) | `940s`<br>`5`<br>`20.00%`<br>`binKey: "0_10"`, `share: 40.00%`<br>`50.00` / `33.33%`<br>Câu 2 (`successRate: 25.00%`) | ✅ **KHỚP 100% (0 sai lệch)** |
| **Bộ S7-D** *(At-Risk)* | `summary` (active/high/mod/on)<br>`std_d1` classification<br>`std_d2` classification<br>`std_d3` classification<br>`std_d4` (grace 7d)<br>`std_d5` (no quiz) | `5 / 1 / 2 / 2`<br>`HIGH_RISK`<br>`MODERATE_RISK`<br>`MODERATE_RISK` (49.995đ)<br>`ON_TRACK` (grace)<br>`ON_TRACK` (null score) | `5 / 1 / 2 / 2`<br>`HIGH_RISK`<br>`MODERATE_RISK`<br>`MODERATE_RISK` (50.00đ)<br>`ON_TRACK` (grace)<br>`ON_TRACK` (null score) | ✅ **KHỚP 100% (0 sai lệch)** |

> **Nguồn gốc bằng chứng & Ranh giới kỹ thuật (Evidence Provenance):**
> - **Nguồn dữ liệu:** Bộ raw/expected S7-A..D gốc thuộc PR #163; bản transcription accepted tích hợp qua PR #168; PR #170 đóng vai trò là đặc tả/glossary.
> - **Frontend Evidence:** Bằng chứng An supplemental (11/11 ca) gồm **8 ca panel + 3 luồng E2E trên Vite Preview**. Bằng chứng Compose của An (PR #160, 3/3 luồng) và Compose của Quân (11/11 nhóm delta tại `b521e7f`) là các nguồn độc lập riêng biệt.
> - **Trạng thái 3 ca biên (COV-04, COV-11, COV-12):** Đã bổ sung đầy đủ hàng dữ liệu thô (raw rows) độc lập; hiện đang ở trạng thái **PENDING REPLAY** chờ Quân thực thi kiểm chứng độc lập trên DB test riêng (lệnh Q09) để hoàn tất nghiệm thu #47.

---

## 2. BỔ SUNG ĐẶC TẢ CHI TIẾT 3 CA BIÊN (COV-04, COV-11, COV-12)

Theo yêu cầu của Quân để hoàn thiện đầu vào cho runner, dưới đây là đặc tả chi tiết kèm cấu trúc hàng cho 3 ca biên:

### 2.1 Ca COV-04: Kiểm thử Grading Engine Điểm thô 59.995% vs 60.000%
- **Mục đích:** Chứng minh thuật toán chấm điểm phân biệt rạch ròi giữa điểm thô chưa làm tròn và điểm lưu hiển thị.
- **Cấu hình câu hỏi:** Quiz có tổng `totalPoints = 20,000`. Điều kiện đạt: $\text{earnedPoints} \times 100 \ge 20,000 \times 60 \iff \text{earnedPoints} \ge 12,000$.
- **Hàng dữ liệu kiểm thử:**
  - *Ca A (59.995%):* `earnedPoints = 11,999` $\implies$ Tỷ lệ thô $59.995\%$. Điểm lưu `score = 60.00`, kết quả **`passed = false`**, bài học quiz **không hoàn thành**.
  - *Ca B (60.000%):* `earnedPoints = 12,000` $\implies$ Tỷ lệ thô $60.000\%$. Điểm lưu `score = 60.00`, kết quả **`passed = true`**, bài học quiz **hoàn thành**.
- **Kỳ vọng:** Cả 2 bài nộp đều rơi vào bin `[60, 80)` của Histogram (vì xếp theo stored score `60.00`), nhưng chỉ Ca B làm tăng `passRate`.

### 2.2 Ca COV-11: Biên Inactivity học viên cũ (Đúng 7 ngày vs. Hơn 7 ngày 1 giây)
- **Mục đích:** Kiểm tra học viên đăng ký từ lâu (ngoài thời gian ân hạn) có mốc hoạt động video sát ngưỡng 7 ngày.
- **Cố định clock:** `asOf = 2026-11-18T12:00:00.000Z`. Ngưỡng cắt: $T_{\text{cut}} = \text{asOf} - 7\times 24\text{h} = \text{2026-11-11T12:00:00.000Z}$.
- **Hàng dữ liệu kiểm thử:**
  - *Học viên X (`std_edge_inactive_false`):* Ghi danh `2026-10-01`. Mốc cập nhật video `lastActivityAt = 2026-11-11T12:00:00.000000Z` (đúng 7 ngày 0 giây) $\implies$ Điều kiện `< (asOf - 7d)` là **`false`** $\implies$ **Không bị cờ inactive**.
  - *Học viên Y (`std_edge_inactive_true`):* Ghi danh `2026-10-01`. Mốc cập nhật video `lastActivityAt = 2026-11-11T11:59:59.000000Z` (7 ngày 1 giây trước) $\implies$ Điều kiện `< (asOf - 7d)` là **`true`** $\implies$ **Bị cờ inactive** (`NO_VIDEO_PROGRESS_OVER_7_DAYS`).

### 2.3 Ca COV-12: Mốc hoạt động ở tương lai (Future Timestamp Handling)
- **Mục đích:** Xử lý lệch đồng hồ hoặc dữ liệu thử nghiệm có mốc thời gian lớn hơn `asOf`.
- **Hàng dữ liệu:** Học viên Z có `lastActivityAt = 2026-11-19T12:00:00.000000Z` (sau `asOf` 1 ngày).
- **Kỳ vọng:** Hệ thống đảm bảo `inactive = false` và tự động clamp `daysInactive = 0.00` qua hàm `GREATEST(0, ...)` (giữ nguyên timestamp nguồn ở tương lai, không làm sai lệch DB); tuy nhiên, do điểm quiz trung bình là 40.00đ ($< 50.0$đ) nên học viên vẫn bị gắn cờ **`MODERATE_RISK`** với mã lý do `AVERAGE_QUIZ_SCORE_BELOW_50` (chứng minh timestamp tương lai chỉ vô hiệu hóa cờ inactive, không che giấu rủi ro điểm thấp).