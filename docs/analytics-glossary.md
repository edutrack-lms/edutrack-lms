# TỪ ĐIỂN GIẢI NGHĨA CHỈ SỐ & TUYÊN BỐ NGHIỆP VỤ (ANALYTICS GLOSSARY & DISCLAIMERS)

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics
- **Phân hệ:** Learning Analytics & Student Retention (Sprint 7)
- **Tác giả:** Trần Nguyễn Nhật Linh (M5 — PO/BA & Video Analytics Lead)
- **Mã nhiệm vụ:** `PM-DROPOFF-01` (Refs `#48`)
- **Tài liệu tham chiếu:** `docs/sprint7-contract.md`, `docs/sprint7-ground-truth.md`

---

## 1. TỪ ĐIỂN CÁC CHỈ SỐ PHÂN TÍCH CỐT LÕI (CORE METRICS GLOSSARY)

| Tên chỉ số | Tên trường DTO | Ý nghĩa nghiệp vụ | Nguồn dữ liệu & Công thức tóm tắt | Quy tắc biên / Dữ liệu rỗng |
|:---|:---|:---|:---|:---|
| **Tỷ lệ hoàn thành module** | `completionRate` (Module) | Tỷ lệ học viên hoàn thành mọi bài bắt buộc trong 1 module cụ thể | $\frac{\text{completedStudents}}{\text{eligibleStudents}} \times 100$ | Module có 0 bài bắt buộc hoặc khóa có 0 học viên $\implies$ trả về `null` |
| **Tỷ lệ hoàn thành khóa** | `completionRate` (Course) | Tỷ lệ học viên hoàn thành 100% bài học bắt buộc hiện tại của cả khóa | $\frac{\text{completedStudents}}{\text{eligibleStudents}} \times 100$ (Mẫu: active + completed) | 0 học viên $\implies$ `null`; có học viên nhưng 0 bài bắt buộc $\implies$ `0.00%` |
| **Phổ điểm thi** | `scoreHistogram` | Phân bố điểm số cao nhất của các cặp (học viên, quiz) vào 5 khoảng | 5 bins cố định: `[0,20)`, `[20,40)`, `[40,60)`, `[60,80)`, `[80,100]` dựa trên Best Stored Score | Chưa có bài nộp $\implies$ `sampleCount = 0`, 5 bins đều có `count = 0` |
| **Điểm trung bình lớp** | `averageScore` | Năng lực tiếp thu trung bình của các học viên đã nộp bài quiz | $\text{AVG}(\text{bestStoredScore})$ của các cặp student/quiz đã submitted | Chưa có bài nộp $\implies$ trả về `null` (không tự coi là 0đ) |
| **Tỷ lệ đạt của lớp** | `passRate` | Tỷ lệ phần trăm các cặp nộp bài đạt chuẩn điểm thô $\ge 60\%$ | $\frac{\text{Số cặp đạt điểm thô } \ge 60\%}{\text{Tổng số cặp đã submitted}} \times 100$ | Ca $59.995\%$ hiển thị làm tròn 60 nhưng tính là Trượt (passed: false) |
| **Tổng thời gian xem** | `totalWatchTime` | Thời lượng xem video thực tế tích lũy của cả khóa học | $\sum \text{session\_watch\_seconds}$ của các phiên có tracking hợp lệ | Chưa có phiên tracking hợp lệ nào $\implies$ trả về `null` |
| **Tỷ lệ phiên video 90%** | `videoCompletionRate` | Tỷ lệ phiên xem đạt vị trí tối đa từ 90% thời lượng trở lên | $\frac{\text{Số phiên có } max\_position \ge 90\%}{\text{Tổng số phiên có mẫu vị trí}} \times 100$ | Không có phiên mẫu vị trí $\implies$ trả về `null` |
| **Câu hỏi khó nhất** | `hardestQuestion` | Câu hỏi có tỷ lệ trả lời đúng thấp nhất trong một đề quiz | $\frac{\text{Số lượt làm đúng}}{\text{Tổng lượt nộp submitted}} \times 100$ (câu bỏ trống tính sai) | Chưa có lượt nộp bài nào $\implies$ trả về `null` |

---

## 2. PHÂN ĐỊNH RÕ RÀNG: BEST SCORE VS. LATEST SCORE

Để tránh gây hiểu lầm số liệu giữa các phân hệ:
1. **Góc nhìn Quản trị lớp học (`Course Analytics` & `scoreHistogram`):**
   - **Sử dụng `bestScore` (Điểm số cao nhất):** Đánh giá mức độ thành thạo kiến thức cao nhất mà học viên đạt được sau các lần thử nghiệm và học lại (Retries).
   - *Căn cứ:* Nếu học viên thi lần 1 đạt 40đ, lần 2 thi lại đạt 80đ $\implies$ Hệ thống ghi nhận học viên đã nắm vững kiến thức với điểm 80đ.
2. **Góc nhìn Cá nhân Sinh viên (`My Courses` / `/me/courses`):**
   - **Sử dụng `latestScore` (Điểm số lần nộp gần nhất):** Thể hiện phản hồi thực tế của lần thao tác mới nhất trên giao diện cá nhân.

---

## 3. TUYÊN BỐ MIỄN TRỪ TRÁCH NHIỆM CHO ĐIỂM RƠI VIDEO (DROP-OFF PROXY DISCLAIMER)

> **THÔNG CÁO BẮT BUỘC TRÊN GIAO DIỆN & TÀI LIỆU (DISCLAIMER):**
> 
> - Chỉ số điểm rơi người xem trong Sprint 7 được định nghĩa và triển khai dưới dạng **"Drop-off Proxy (Điểm rơi ước tính theo vị trí tối đa)"** dựa trên phân bố trường `max_position` của các phiên xem video hợp lệ (`positionSampleSessions`).
> - **Giới hạn kỹ thuật:**
>   1. Đây **KHÔNG PHẢI** là mốc thời gian thoát thực tế (actual exit time) và **KHÔNG PHẢI** là đường cong duy trì người học liên tục (viewer retention curve).
>   2. Vị trí `max_position` có thể tăng lên do học viên chủ động **tua video (seeking)** mà không nhất thiết phản ánh thời lượng người học đã ngồi xem liên tục từ đầu đến điểm đó.
>   3. Mẫu dữ liệu bao gồm cả các **phiên xem chưa đóng hoàn chỉnh (open sessions)** do học viên tắt trình duyệt đột ngột hoặc chưa kết thúc phiên học tập.
- **Nguyên tắc chọn điểm rơi:** Hệ thống xét 9 khoảng vị trí dưới 90% (`[0,10)` đến `[80,90)`) và chọn khoảng có số lượng mẫu vị trí (`count` của `positionSampleSessions` có `max_position` rơi vào bin, bao gồm cả phiên đang mở hoặc có thao tác tua) lớn nhất $> 0$. Nếu có nhiều khoảng đồng hạng số lượng lớn nhất, hệ thống ưu tiên chọn khoảng thời gian xuất hiện sớm hơn. Tỷ lệ `shareOfSample` được tính trên mẫu số toàn bộ `positionSampleSessions` (trả về `null` nếu không có phiên mẫu nào dưới 90%).

---

## 4. BẢN CHẤT CƠ CHẾ CẢNH BÁO HỌC VIÊN NGUY CƠ (AT-RISK HEURISTICS EXPLANATION)

> **NGUYÊN TẮC MINH BẠCH HỌC VỤ (EXPLAINABLE RULES):**
> 
> - Phân hệ Cảnh báo học viên (`risk-students`) là **Công cụ hỗ trợ Giảng viên quan sát sớm (Early Warning Observation Tool)** được xây dựng hoàn toàn dựa trên thuật toán luật suy diễn tường minh (Rule-based Heuristics).
> - **Giới hạn trách nhiệm hệ thống:**
>   1. Hệ thống **tuyệt đối KHÔNG tự động** đưa ra các quyết định xử lý học vụ (như cấm thi, đình chỉ học tập, hủy ghi danh).
>   2. Hệ thống **KHÔNG tự động** can thiệp vào điểm số, không tự động khóa tài khoản và không tự động gửi email cảnh báo làm phiền sinh viên.
>   3. Nhãn cảnh báo màu Đỏ (`HIGH_RISK`) và màu Vàng (`MODERATE_RISK`) chỉ mang tính chất gợi ý thông tin để Giảng viên chủ động liên hệ tìm hiểu khó khăn và hỗ trợ học tập cho sinh viên.
> - **Ý nghĩa của trạng thái `ON_TRACK`:**
>   - Giao diện thể hiện nhãn: *"Chưa có cảnh báo"* (không khẳng định sinh viên an toàn 100% nếu sinh viên chưa nộp bài kiểm tra nào).
>   - Bao gồm cả các học viên đang trong thời gian ân hạn làm quen khóa học (7 ngày đầu kể từ lúc ghi danh).