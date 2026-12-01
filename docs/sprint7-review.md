# BIÊN BẢN TỔNG KẾT & NGHIỆM THU SPRINT 7

- **Dự án:** EduTrack LMS
- **Sprint:** Sprint 7 (Analytics nâng cao, Cảnh báo học viên At-risk & Tích hợp hệ thống)
- **Người lập (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Tình trạng:** **Đạt triển khai cốt lõi, E2E Docker Compose và kiểm thử bảo mật; Kiểm thử tải NFR-05 (#46) ở trạng thái PENDING** (Chưa chốt toàn bộ Sprint 7 đạt Full PASS).
- **Mốc đối chiếu & Nguồn gốc:** Gói closeout ZIP 25/11 (SHA-256 `f71fa93bc4200f0df2d39b97b87c24e62c26d86230ac8c47c05d8ed108f75f0c`); Official API/DB 24/11 (Backend `7a27daa`); Official UI 25/11 (UI `d4eaca` / Backend `7a27daa`); An Compose 3/3 (`9181cff`, PR #160 `09ad35a`); Quân Compose 11/11 (`b521e7f`); Merge `main` `7d67f35` (CI #172 event head `34abe883`, actual checkout `3348bca`).

---

## 1. SPRINT GOAL (MỤC TIÊU SPRINT)
Hoàn thiện phân hệ Analytics nâng cao (Module completion, Phổ điểm 5 bins cố định, Bảng Video/Quiz, Điểm rơi Drop-off proxy) và Cảnh báo học viên At-risk theo luật suy diễn tường minh. Đồng thời thực hiện rà soát 8 chuẩn bảo mật (SEC-01..08), đo kiểm tải k6 mô phỏng 1.000 VUs (NFR-05), và nghiệm thu triển khai toàn hệ thống qua Docker Compose (AC-11).

---

## 2. KẾT QUẢ TRIỂN KHAI THEO PHÂN CÔNG & BẰNG CHỨNG

### 2.1 Backend & Điều phối QA (Quân — M2)
- **Tính năng hoàn thành:**
  - Hoàn thiện 4 endpoint Analytics nâng cao: `/overview`, `/videos`, `/quizzes`, `/risk-students` chạy trong transaction READ ONLY REPEATABLE READ; bảo vệ bởi Feature Flag `ADVANCED_ANALYTICS_ENABLED` (khi tắt trả về 503 sau khi check Auth/Ownership).
  - Triển khai logic Drop-off Proxy (chọn bin lớn nhất trong 9 bins < 90% kèm tie-breaker sớm hơn) và Quiz analytics (`hardestQuestion`, điểm thô $\ge 60\%$).
  - Triển khai môi trường Docker Compose hoàn chỉnh chạy ứng dụng thật trên DB local độc lập; vượt qua 76/76 offline tests và khôi phục nguyên vẹn 16 bảng qua restart.
- **Bằng chứng kỹ thuật:**
  - PR #148, #151, #159; Lượt kiểm thử Backend local ngày 22/11 (ghi nhận trong gói closeout 25/11 ZIP SHA `f71fa93b...`) đạt **378/378 passed**, line coverage **94.53%** (tách biệt với các lượt nguồn sau tại local là 415/415 coverage 95.49% và 433/433 coverage 95.76%; không dùng count CI thay cho lượt local).
  - CI Run #45637323337 & #45637323674 trên commit tích hợp đạt 100% xanh.

### 2.2 Frontend & Trực quan hóa Biểu đồ (An — M1)
- **Tính năng hoàn thành:**
  - Hoàn thiện Instructor Analytics Dashboard (UI-08) và tối ưu Responsive (UI-10) trên 3 độ phân giải (1440px, 768px, 375px) không tràn trang.
  - Tích hợp Chart.js hiển thị biểu đồ cột tiến độ module, phổ điểm 5 bins, bảng video/quiz và biểu đồ vị trí video 10 bins.
  - Xây dựng tab Cảnh báo học viên (UI At-risk) kèm khối thẻ tổng kết Summary bất biến khi lọc và bộ lọc `riskLevel`.
- **Bằng chứng kỹ thuật:**
  - Gói supplemental của An đạt 11/11 ca (gồm **8 ca kiểm tra trạng thái panel** + **3 luồng E2E trên Vite Preview**).
  - PR #160: Báo cáo kiểm thử Compose đạt **3/3 luồng E2E thành công** trên Docker Compose thật (chạy độc lập với lượt Compose 11/11 nhóm delta của Quân tại `b521e7f`).

### 2.3 Database, Bảo mật & Kiểm thử tải (Tú — M3)
- **Tính năng hoàn thành & Bằng chứng:**
  - **Bảo mật (Issue #45):** Hoàn thành rà soát 8 chuẩn bảo mật (SEC-01 đến SEC-08) tại PR #161; đạt **126/126 probes HTTP** thành công; cô lập hoàn toàn quyền sở hữu khóa học và dữ liệu giữa các học viên.
  - **Kiểm thử tải (Issue #46):** Đã hoàn thành đo lường Preflight trên môi trường máy test (Docker Engine 12 CPUs / 7.61 GiB RAM).
- **Ranh giới chưa nghiệm thu (#46 PENDING):**
  - Hiện tại ghi nhận **0/6 lượt chạy tải chính thức**; kiểm thử k6 tải 1.000 VUs đang ở trạng thái `QUALIFICATION_PENDING`. **Chỉ số NFR-05 được ghi nhận minh bạch là `NOT_EVALUATED`** (Issue #46 tiếp tục mở).

### 2.4 Nghiệp vụ, Dữ liệu chuẩn & Đối chiếu (Linh — M5)
- Bàn giao 4 bộ dữ liệu mẫu tính tay độc lập S7-A, S7-B, S7-C, S7-D (raw/expected gốc tại **PR #163**, bản transcription accepted tích hợp qua **PR #168** tại tệp `docs/sprint7-ground-truth.md`).
- Ban hành Từ điển giải nghĩa `docs/analytics-glossary.md` kèm Proxy Disclaimer bắt buộc và đồng bộ đặc tả nghiệp vụ tại **PR #170**.
- Bổ sung tệp dữ liệu thô độc lập cho 3 ca biên COV-04, COV-11, COV-12 tại `docs/sprint7-supplementary-ground-truth.md` (chờ Quân chạy Q09 replay) và lập báo cáo đối chiếu `docs/sprint7-discrepancy-report.md` (khớp 100% các bộ đã chạy, 0 sai lệch).

---

## 3. CHECKPOINT C7 VERIFICATION & RANH GIỚI HỆ THỐNG

### 3.1 Các tiêu chí ĐÃ ĐẠT:
- [x] **Core Analytics & At-risk:** 4 API nâng cao và giao diện Dashboard/Risk hoạt động chính xác theo contract.
- [x] **Bảo mật hệ thống (SEC-01..08):** Đạt 126/126 checks, cô lập cache và phân quyền sở hữu chặt chẽ (#45).
- [x] **Triển khai hệ thống (AC-11):** Khởi chạy và vận hành thành công toàn bộ hệ thống bằng một lệnh `docker-compose up` duy nhất trên DB test riêng (PR #159/#160).
- [x] **3 Kịch bản E2E lớn:** Chạy thông suốt trên cả giao diện và Docker Compose thật.
- [x] **Độ bao phủ kiểm thử:** Unit/Integration test coverage đạt **94.53%** (theo lượt Backend local ngày 22/11: 378/378, vượt chỉ tiêu NFR-08 $\ge 60\%$).

### 3.2 Các tiêu chí PENDING / CHUYỂN TIẾP:
- [ ] **Kiểm thử tải 1.000 VUs (Issue #46 còn MỞ):** Đang chờ hoàn tất xác minh collector và chạy chiến dịch 3 cặp 100/1000 VUs để đánh giá suy giảm hiệu năng NFR-05.
- [ ] **Triển khai môi trường Cloud / Rollout (#50, #51):** Tách thành phạm vi Sprint 8 riêng biệt, không dùng làm điều kiện chặn Sprint 7.
- [ ] **Kiểm thử độc lập 3 ca biên & Tổng hợp QA #47 (PENDING):** Đã bổ sung đầy đủ raw rows cho COV-04 (grading 59.995% vs 60%), COV-11 (biên inactive học viên cũ đúng 7d vs 7d 1s), và COV-12 (timestamp tương lai); đang chờ Quân thực thi chạy kiểm thử độc lập (lệnh Q09) và peer báo cáo tổng hợp #47.