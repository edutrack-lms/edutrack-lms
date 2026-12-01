# **TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)**

## **Hệ thống Quản lý Học tập & Phân tích Khóa học Video**

### **Learning Management System (LMS) & Video Course Analytics**

**Môn học:** Software Engineering — Course ID: 502045 **Trường:** Đại học Tôn Đức Thắng — Khoa Công nghệ Thông tin **Chủ đề:** Topic 16 — Learning Management System (LMS) & Video Course Analytics **Phiên bản:** 3.0 **Ngày:** 05/09/2026

| MSSV | Họ tên | Vai trò đề xuất |
| ----- | ----- | ----- |
| 52400227 | Nguyễn Minh Quân | M2 — Backend API / Microservices Lead |
| 52400258 | Lê Nguyễn Vạn An | M1 — Frontend / UI-UX Lead |
| 52400252 | Phạm Văn Tú | M3 — Database, Auth & Security Lead |
| 52400232 | Nguyễn Hữu Tài | M4 — QA, DevOps & Integration Test Lead |
| 52400054 | Trần Nguyễn Nhật Linh | M5 — Product Owner / Business Analyst & Video Analytics Lead |

---

## **1\. GIỚI THIỆU (Introduction)**

### **1.1 Mục đích (Purpose)**

Tài liệu này đặc tả các yêu cầu chức năng và phi chức năng cho hệ thống **LMS & Video Course Analytics** — một nền tảng học trực tuyến cho phép giảng viên tạo khóa học, đăng tải bài giảng video, quản lý bài kiểm tra (quiz) với chấm điểm tự động, đồng thời cho phép sinh viên học tập và hệ thống theo dõi tiến độ hoàn thành khóa học của từng sinh viên.

### **1.2 Phạm vi (Scope)**

Sản phẩm phần mềm có tên **EduTrack LMS** bao gồm:

* Cổng học tập cho sinh viên (xem khóa học, xem video bài giảng, làm quiz).  
* Cổng quản trị nội dung cho giảng viên (tạo/sửa khóa học, tải video, soạn quiz).  
* API streaming video bài giảng và API chấm điểm quiz tự động.  
* Hệ thống phân tích tiến độ hoàn thành (completion analytics) theo sinh viên và theo khóa học.  
* Cơ chế phân quyền theo vai trò (RBAC): Admin / Instructor / Student.

Phạm vi **không bao gồm**: hệ thống thanh toán học phí, hệ thống video call trực tiếp (livestream), ứng dụng di động native.

### **1.3 Định nghĩa, từ viết tắt (Definitions, Acronyms)**

| Thuật ngữ | Ý nghĩa |
| ----- | ----- |
| LMS | Learning Management System |
| RBAC | Role-Based Access Control |
| SRS | Software Requirements Specification |
| CLO | Course Learning Outcome |
| Enrollment | Việc sinh viên đăng ký tham gia một khóa học |
| Progress | Tỷ lệ phần trăm nội dung khóa học sinh viên đã hoàn thành |

### **1.4 Tài liệu tham chiếu**

* Course Handbook — Software Engineering (502045), Ton Duc Thang University, 2022\.  
* IEEE Std 830-1998 — Recommended Practice for SRS.  
* OpenAPI 3.1 Specification.

---

## **2\. MÔ TẢ TỔNG QUAN (Overall Description)**

### **2.1 Bối cảnh sản phẩm (Product Perspective)**

EduTrack LMS là hệ thống độc lập (standalone), kiến trúc theo mô hình 3 lớp:

* **Frontend (SPA):** React/Vue — giao diện sinh viên, giảng viên.  
* **Backend (REST API):** Node.js/Express hoặc Spring Boot — xử lý nghiệp vụ, chấm điểm, streaming.  
* **Database:** PostgreSQL (dữ liệu quan hệ) \+ đối tượng lưu trữ video (S3-compatible storage / cloud storage).

### **2.2 Đối tượng người dùng (User Classes)**

| Vai trò | Mô tả | Quyền hạn chính |
| ----- | ----- | ----- |
| **Admin** | Quản trị hệ thống | Quản lý tài khoản, phân quyền, giám sát toàn hệ thống |
| **Instructor** | Giảng viên | Tạo khóa học, tải video, soạn quiz, xem báo cáo tiến độ lớp |
| **Student** | Sinh viên | Đăng ký khóa học, xem video, làm quiz, xem tiến độ cá nhân |

### **2.3 Môi trường vận hành (Operating Environment)**

* Trình duyệt: Chrome, Edge, Firefox (bản mới nhất).  
* Backend triển khai container hóa (Docker), chạy trên Render/Railway/Vercel.  
* CI/CD: GitHub Actions.

### **2.4 Ràng buộc thiết kế (Design Constraints)**

* Phải tuân thủ Contract-First API Design (OpenAPI 3.1) trước khi code backend.  
* Video phải hỗ trợ streaming theo đoạn (chunked/adaptive streaming), không tải nguyên file.  
* Toàn bộ API xác thực bằng JWT.  
* Coverage unit test tối thiểu 60% theo yêu cầu môn học.

### **2.5 Giả định và phụ thuộc (Assumptions & Dependencies)**

* Giả định sinh viên có tài khoản được Admin/Instructor cấp trước (không có luồng đăng ký công khai).  
* Phụ thuộc dịch vụ lưu trữ video của bên thứ ba (ví dụ Cloudinary, AWS S3) cho môi trường thật; có thể mock trong môi trường học tập.

---

## **3\. YÊU CẦU NGƯỜI DÙNG (User Requirements)**

Mỗi yêu cầu người dùng sẽ được "phân rã" (refine) thành một hoặc nhiều Yêu cầu hệ thống kỹ thuật.

| ID | Đối tượng | Yêu cầu người dùng (User Requirement) |
| ----- | ----- | ----- |
| UR-01 | Sinh viên | Tôi muốn xem danh sách khóa học mình đã đăng ký và tìm khóa học mới dễ dàng. |
| UR-02 | Sinh viên | Tôi muốn xem video bài giảng mượt mà và hệ thống tự ghi nhớ tôi đã học đến đâu. |
| UR-03 | Sinh viên | Tôi muốn làm bài kiểm tra trắc nghiệm và biết điểm ngay sau khi nộp, không phải chờ giảng viên chấm. |
| UR-04 | Sinh viên | Tôi muốn biết mình đã hoàn thành bao nhiêu phần trăm của một khóa học. |
| UR-05 | Giảng viên | Tôi muốn tạo khóa học, thêm bài giảng video và soạn quiz mà không cần biết lập trình. |
| UR-06 | Giảng viên | Tôi muốn xem báo cáo tổng quan cả lớp: ai đang học tốt, ai đang bị tụt lại. |
| UR-07 | Giảng viên | Tôi muốn quiz được chấm tự động để tiết kiệm thời gian chấm bài thủ công. |
| UR-08 | Quản trị viên | Tôi muốn quản lý tài khoản người dùng và đảm bảo chỉ người có quyền mới truy cập được nội dung tương ứng. |
| UR-09 | Quản trị viên | Tôi muốn hệ thống hoạt động ổn định, không bị gián đoạn trong giờ học cao điểm. |
| UR-10 | Giảng viên | Tôi muốn chắc chắn rằng dữ liệu điểm quiz và tiến độ học tập là chính xác, không bị mất hay sai lệch. |

> Các yêu cầu UR-01→UR-04 tương ứng với **Business Goal**: *"Số hóa trải nghiệm học tập và giúp sinh viên tự theo dõi tiến độ"*. Các yêu cầu UR-05→UR-07 tương ứng **Business Goal**: *"Giảm tải công việc thủ công của giảng viên"*. UR-08→UR-10 tương ứng **Business Goal**: *"Đảm bảo hệ thống an toàn, đáng tin cậy khi vận hành thật"*.

---

## **4\. YÊU CẦU HỆ THỐNG (System Requirements)**

Mục này đặc tả kỹ thuật, chi tiết, chính xác — dành cho Kiến trúc sư, Lập trình viên, Kỹ sư kiểm thử — theo đúng phân biệt User Reqs vs. System Reqs đã nêu ở mục 3\. Mỗi System Requirement được gắn nhãn **\[Refines: UR-xx\]** để thể hiện tính vết (traceability) ngược về yêu cầu người dùng gốc.

### **4.1 Yêu cầu Chức năng (Functional Requirements — FR)**

Các yêu cầu được nhóm theo 4 phân hệ, ánh xạ với 5 vai trò của nhóm.

#### **4.1.1 Phân hệ Xác thực & Phân quyền (M3 — Tú) — \[Refines: UR-08\]**

| ID | Yêu cầu |
| ----- | ----- |
| FR-01 | Hệ thống phải cho phép đăng nhập bằng email/mật khẩu, trả về JWT access token \+ refresh token. |
| FR-02 | Hệ thống phải phân quyền RBAC theo 3 vai trò: Admin, Instructor, Student. |
| FR-03 | Admin phải có chức năng tạo, khóa, xóa tài khoản người dùng. |
| FR-04 | Hệ thống phải ghi log truy cập (audit log) cho các hành động nhạy cảm (xóa khóa học, sửa điểm quiz). |

#### **4.1.2 Phân hệ Quản lý Khóa học & Nội dung (M1 — An, M2 — Quân) — \[Refines: UR-01, UR-02, UR-05\]**

| ID | Yêu cầu |
| ----- | ----- |
| FR-05 | Instructor phải tạo được khóa học mới gồm: tên, mô tả, danh mục, ảnh bìa. |
| FR-06 | Instructor phải tạo được các chương (module) và bài học (lesson) trong khóa học. |
| FR-07 | Instructor phải tải lên video bài giảng cho mỗi bài học; hệ thống phải hỗ trợ streaming video theo yêu cầu (video-on-demand). |
| FR-08 | Student phải xem được danh sách khóa học, tìm kiếm/lọc theo danh mục. |
| FR-09 | Student phải đăng ký (enroll) vào khóa học trước khi xem nội dung chi tiết. |
| FR-10 | Hệ thống phải đánh dấu tự động một bài học là "đã hoàn thành" khi sinh viên xem hết ≥ 90% thời lượng video. |

**Đặc tả chi tiết mẫu theo biểu mẫu ISO/IEEE 29148 (cho FR-10):**

| Trường | Nội dung |
| ----- | ----- |
| Mã định danh | FR-10 |
| Tiêu đề | Tự động đánh dấu hoàn thành bài học video |
| Tác nhân | Student (đã xác thực, đã enroll khóa học) |
| Tiền điều kiện | Sinh viên đang trong phiên xem video hợp lệ (đã enroll); kết nối API còn hiệu lực (JWT chưa hết hạn). |
| Đầu vào | `lessonId`, `watchedSeconds`, `totalSeconds` |
| Luồng chính | 1\) Client gửi tiến độ xem video mỗi 10 giây → 2\) Hệ thống tính tỷ lệ `watchedSeconds/totalSeconds` → 3\) Nếu tỷ lệ ≥ 90%, đánh dấu `Lesson.status = COMPLETED` → 4\) Cập nhật lại % tiến độ khóa học (FR-16). |
| Luồng ngoại lệ | Nếu `watchedSeconds > totalSeconds` (dữ liệu bất thường), hệ thống từ chối cập nhật và ghi log cảnh báo. |
| Hậu điều kiện | Trạng thái bài học và % tiến độ khóa học được cập nhật nhất quán (ACID). |
| Đầu ra | `200 OK` kèm trạng thái bài học mới. |

#### 

#### **4.1.3 Phân hệ Quiz & Chấm điểm tự động (M2 — Quân, M5 — Linh) — \[Refines: UR-03, UR-07\]**

| ID | Yêu cầu |
| ----- | ----- |
| FR-11 | Instructor phải tạo được quiz gắn với một bài học, gồm câu hỏi trắc nghiệm (single/multiple choice). |
| FR-12 | Hệ thống phải chấm điểm quiz tự động ngay khi sinh viên nộp bài. |
| FR-13 | Hệ thống phải giới hạn số lần làm lại quiz (cấu hình được bởi Instructor). |
| FR-14 | Hệ thống phải lưu lịch sử các lần làm quiz của sinh viên (điểm số, thời gian nộp). |
| FR-15 | Instructor phải xem được thống kê điểm quiz theo lớp (điểm trung bình, tỷ lệ đạt). |

**Đặc tả theo cú pháp EARS (áp dụng cho FR-12, FR-13):**

* *Event-driven:* **When** sinh viên nhấn "Nộp bài" cho một quiz, **the system shall** chấm điểm và trả kết quả trong vòng \< 1.0 giây.  
* *Unwanted behavior:* **If** sinh viên đã hết số lượt làm lại quiz cho phép, **then the system shall** từ chối yêu cầu nộp bài mới và trả về mã lỗi `403 Forbidden`.

#### **4.1.4 Phân hệ Phân tích Tiến độ (Progress Analytics) (M5 — Linh) — \[Refines: UR-04, UR-06\]**

| ID | Yêu cầu |
| ----- | ----- |
| FR-16 | Hệ thống phải tính % hoàn thành khóa học của mỗi sinh viên \= (số bài học hoàn thành / tổng số bài học) × 100\. |
| FR-17 | Student phải xem được dashboard cá nhân: tiến độ từng khóa học đang học. |
| FR-18 | Instructor phải xem được dashboard lớp học: danh sách sinh viên kèm % tiến độ, biểu đồ phân bố hoàn thành. |
| FR-19 | Hệ thống phải xuất báo cáo tiến độ (CSV/PDF) theo khóa học. |

#### 

#### **4.1.5 Phân hệ Kiểm thử & Vận hành (M4 — Tài) — \[Refines: UR-09, UR-10\]**

| ID | Yêu cầu |
| ----- | ----- |
| FR-20 | Toàn bộ API nghiệp vụ chính phải có unit test bao phủ ≥ 60% logic. |
| FR-21 | Luồng "sinh viên hoàn thành bài học → cập nhật tiến độ" phải có integration test (Playwright). |
| FR-22 | Hệ thống phải chạy được bằng `docker-compose up` với một lệnh duy nhất. |
| FR-23 | Pipeline CI (GitHub Actions) phải tự động chạy test và build ở mỗi Pull Request. |

---

### **4.2 Yêu cầu Phi chức năng (Non-Functional Requirements — NFR)**

Phân loại theo chuẩn Sommerville (**Product / Organizational / External**) và **định lượng hóa bằng chỉ số đo lường (metrics)** thay vì mô tả định tính.

#### **4.2.1 NFR — Product Requirements (Hiệu năng, Độ tin cậy, Khả dụng)**

| ID | Thuộc tính | Đặc tả định lượng | \[Refines\] |
| ----- | ----- | ----- | ----- |
| NFR-01 | Tốc độ (Speed) | Thời gian phản hồi API nghiệp vụ (trừ streaming) **T\_res \< 500 ms trong 95% số lần gọi** dưới tải 500 request đồng thời. | UR-02 |
| NFR-02 | Tốc độ (Streaming) | Video phải bắt đầu phát (time-to-first-frame) **\< 2.0 giây** trong điều kiện băng thông ≥ 5 Mbps. | UR-02 |
| NFR-03 | Độ sẵn sàng (Availability) | Hệ thống phải đạt **A ≥ 99.5%** trong giờ học cao điểm (07:00–22:00), tính theo công thức: `A = MTBF / (MTBF + MTTR) × 100%`, với MTTR mục tiêu ≤ 15 phút/sự cố. | UR-09 |
| NFR-04 | Độ tin cậy (Reliability) | Xác suất lỗi ghi nhận sai tiến độ hoặc điểm quiz **POFOD \< 0.001** (tối đa 1 lỗi / 1.000 giao dịch ghi dữ liệu). | UR-10 |
| NFR-05 | Khả năng mở rộng (Scalability) | Kiến trúc phải hỗ trợ tối thiểu **1.000 người dùng đồng thời (concurrent)** với mức suy giảm hiệu năng \< 20% so với tải cơ bản (baseline 100 người dùng). | UR-09 |
| NFR-06 | Kích thước (Size) | Ứng dụng frontend (bundle JS) tải lần đầu **≤ 2 MB** (gzip) để đảm bảo tốc độ tải trang. | UR-01 |

#### 

#### **4.2.2 NFR — Organizational Requirements (Chuẩn phát triển, Quy trình)**

| ID | Thuộc tính | Đặc tả định lượng |
| ----- | ----- | ----- |
| NFR-07 | Khả năng bảo trì | Code phải tuân thủ nguyên tắc SOLID; mọi Pull Request bắt buộc có ít nhất 1 lượt review trước khi merge (đúng quy định "No Git Evidence \= Zero Score" của Course Handbook). |
| NFR-08 | Kiểm thử | Unit test coverage cho logic nghiệp vụ **≥ 60%** (đo bằng công cụ coverage, ví dụ Jest/Istanbul hoặc JaCoCo). |
| NFR-09 | CI/CD | Pipeline GitHub Actions phải hoàn tất build \+ test **trong ≤ 10 phút** mỗi lần chạy để không làm chậm luồng phát triển. |

#### **4.2.3 NFR — External Requirements (Bảo mật, Pháp lý)**

| ID | Thuộc tính | Đặc tả định lượng |
| ----- | ----- | ----- |
| NFR-10 | Bảo mật | Mật khẩu phải được hash bằng **bcrypt (cost factor ≥ 10\)**; JWT access token có thời hạn **≤ 15 phút**, refresh token **≤ 7 ngày**. |
| NFR-11 | Bảo mật truyền tải | Toàn bộ giao tiếp client–server phải qua **HTTPS/TLS 1.2+**; không truyền dữ liệu nhạy cảm (mật khẩu, token) dạng plaintext. |
| NFR-12 | Khả năng sử dụng (Usability) | Giao diện responsive, hỗ trợ độ phân giải từ 360px (mobile) đến ≥ 1920px (desktop); sinh viên mới có thể hoàn thành thao tác "đăng ký khóa học" trong **≤ 3 thao tác click**. |

**Ví dụ tính toán Availability (áp dụng công thức đã học):** Nếu hệ thống vận hành liên tục 720 giờ/tháng, gặp 2 sự cố với thời gian phục hồi lần lượt là 20 phút và 40 phút: `MTTR trung bình = (20+40)/2 = 30 phút`; `MTBF = (720×60 − 60)/2 = 21.570 phút` `A = 21.570 / (21.570 + 30) × 100% ≈ 99.86%` → **Đạt** mục tiêu NFR-03 (≥ 99.5%).

---

## **5\. MA TRẬN LẦN VẾT (Traceability Matrix) — trích mẫu**

| Business Goal | User Req | System Req (FR/NFR) | Test Case (dự kiến) |
| ----- | ----- | ----- | ----- |
| Số hóa trải nghiệm học tập | UR-02 | FR-07, FR-10, NFR-02 | TC-Video-01: kiểm tra đánh dấu hoàn thành ở 90% |
| Giảm tải công việc giảng viên | UR-07 | FR-11, FR-12, FR-13 | TC-Quiz-05: kiểm tra chấm điểm tự động \< 1.0s |
| Đảm bảo vận hành ổn định | UR-09 | NFR-03, NFR-05 | TC-Load-01: load test 1.000 người dùng đồng thời |
| Bảo mật hệ thống | UR-08 | FR-01, FR-02, NFR-10, NFR-11 | TC-Auth-02: kiểm tra JWT hết hạn sau 15 phút |

> Ma trận đầy đủ (bao phủ toàn bộ FR-01→FR-23, NFR-01→NFR-12) cần được nhóm mở rộng trong file phụ lục riêng (khuyến nghị dùng Google Sheets hoặc GitHub Issues liên kết) để phục vụ Phân tích tác động (Impact Analysis) khi có thay đổi yêu cầu trong quá trình phát triển.

---

## **6\. QUY TẮC NGHIỆP VỤ (Business Rules)**

| ID | Quy tắc nghiệp vụ |
| ----- | ----- |
| BR-01 | Chỉ khóa học ở trạng thái **PUBLISHED** mới hiển thị trong danh mục tìm kiếm công khai của sinh viên. |
| BR-02 | Sinh viên chỉ được xem nội dung chi tiết (video, quiz) của khóa học **sau khi** đã enroll hợp lệ. |
| BR-03 | Vòng đời một lượt làm quiz (attempt) tuân theo trạng thái `IN_PROGRESS → SUBMITTED`; attempt đã `SUBMITTED` **không được sửa lại**. |
| BR-04 | Chấm điểm tự động chỉ áp dụng cho loại câu hỏi có đáp án chuẩn xác định trước (trắc nghiệm một/nhiều lựa chọn). |
| BR-05 | % hoàn thành khóa học phải tính dựa trên danh sách bài học/quiz **bắt buộc**, không tính các bài học tùy chọn. |
| BR-06 | Mỗi lần cập nhật tiến độ phải có timestamp để phục vụ truy vết và phân tích (analytics). |
| BR-07 | Giảng viên chỉ được sửa nội dung khóa học **thuộc quyền sở hữu** của mình, trừ khi được Admin cấp quyền bổ sung. |
| BR-08 | Việc kiểm tra vai trò/quyền (role check) **phải thực hiện ở backend**; việc ẩn nút trên giao diện không được xem là cơ chế bảo mật. |
| BR-09 | Dữ liệu điểm và bài nộp (submission) phải được **bảo toàn** sau khi attempt đã hoàn tất — không bị ghi đè âm thầm. |
| BR-10 | Các thao tác thay đổi trạng thái quan trọng (nộp quiz, đánh dấu hoàn thành bài học) phải nằm trong một transaction đảm bảo tính nhất quán (ACID). |

---

## **7\. PHẠM VI HỆ THỐNG (In Scope / Advanced Scope / Out of Scope)**

Việc phân định rõ phạm vi giúp nhóm 5 người phân bổ công việc hợp lý — trong đó vai trò **M5 (Video Analytics Lead)** được gắn với **Advanced Scope**.

### **7.1 In Scope — MVP bắt buộc (tương ứng FR-01→FR-23, NFR-01→NFR-12)**

* Authentication & RBAC cho Student/Instructor/Admin.  
* Quản lý Course/Module/Lesson.  
* Video learning portal \+ theo dõi tiến độ xem (watch progress).  
* Quiz management \+ chấm điểm tự động cho câu hỏi khách quan.  
* Lịch sử làm bài (submission history).  
* Tiến độ hoàn thành khóa học theo sinh viên.  
* Dashboard phân tích cho giảng viên.  
* REST API theo hợp đồng OpenAPI 3.1.  
* Unit test, integration/E2E test, CI pipeline.

### **7.2 Advanced Scope — khuyến nghị tạo điểm nhấn (phụ trách chính: M5)**

* Video engagement analytics nâng cao (watch time, drop-off point theo từng mốc thời gian video).  
* Gợi ý nội dung học tiếp theo (recommendation) dựa trên hành vi học tập.  
* Cảnh báo sinh viên có nguy cơ không hoàn thành khóa học (at-risk flag) dựa trên rule/model đơn giản.  
* Các module nâng cao này **không được làm ảnh hưởng** tới luồng nghiệp vụ lõi (enrollment, video, quiz, progress) — nếu module tắt, LMS lõi vẫn hoạt động bình thường.

### **7.3 Out of Scope (ngoài phạm vi MVP)**

* Video call/livestream trực tiếp.  
* Thanh toán học phí và marketplace khóa học.  
* Mạng xã hội học tập đầy đủ (comment thread, follow, feed).  
* Ứng dụng mobile native riêng biệt.  
* Tự xây dựng hạ tầng CDN/transcoding video ở quy mô production.  
* AI tự động quyết định điểm số cuối cùng mà không có sự kiểm soát của giảng viên hoặc rule tường minh.

---

## **8\. YÊU CẦU DỮ LIỆU (Data Requirements)**

### **8.1 Các thực thể chính (Entities)**

| Thực thể | Thuộc tính khái niệm chính |
| ----- | ----- |
| User | id, name, email, passwordHash, role, status, createdAt |
| Course | id, instructorId, title, description, category, status (DRAFT/PUBLISHED), createdAt |
| Module (Section) | id, courseId, title, orderIndex |
| Lesson | id, moduleId, title, type (video/quiz), orderIndex, required |
| VideoAsset | id, lessonId, storageUrl, duration, status |
| Enrollment | id, studentId, courseId, status, enrolledAt, completedAt |
| Quiz | id, lessonId, title, maxAttempts, status |
| Question | id, quizId, text, points, orderIndex |
| Option | id, questionId, text, isCorrect |
| Submission (QuizAttempt) | id, quizId, studentId, attemptNo, status, score, submittedAt |
| Answer | id, submissionId, questionId, selectedOptionId, awardedPoints |
| LessonProgress | id, studentId, lessonId, percent, completed, lastPosition, updatedAt |
| WatchSession | id, studentId, videoId, startedAt, endedAt, maxPosition |
| AnalyticsSnapshot | id, courseId, metricType, metricValue, periodStart, periodEnd |
| AuditLog | id, actorId, action, resourceType, resourceId, createdAt |

### **8.2 Quy tắc dữ liệu (Data Rules)**

* Mỗi User có đúng một Role (Student/Instructor/Admin) theo mô hình RBAC đơn giản của MVP.  
* Course thuộc về đúng một Instructor (owner); Module thuộc một Course; Lesson thuộc một Module.  
* Submission phải thuộc về đúng một Student và một Quiz; Answer phải thuộc về đúng một Submission và một Question.  
* Cặp (Student, Lesson) chỉ có **một** bản ghi LessonProgress hiện hành (unique constraint) để tránh dữ liệu tiến độ trùng lặp.  
* Tất cả khóa ngoại (foreign key) phải có ràng buộc và index tương ứng để đảm bảo hiệu năng truy vấn (hỗ trợ NFR-01).  
* ERD chi tiết (chuẩn hóa tối thiểu 3NF) cần được nhóm vẽ riêng — xem mục 11\.

---

## **9\. YÊU CẦU GIAO DIỆN & TRẢI NGHIỆM NGƯỜI DÙNG (UI/UX Requirements)**

| ID | Màn hình | Yêu cầu |
| ----- | ----- | ----- |
| UI-01 | Student Dashboard | Hiển thị "My Courses", % tiến độ, điểm quiz gần nhất. |
| UI-02 | Course Catalog | Tìm kiếm/lọc theo danh mục; chỉ hiển thị khóa học đã PUBLISHED (BR-01). |
| UI-03 | Course Detail | Thông tin khóa học, danh sách module/lesson, nút Enroll/Continue. |
| UI-04 | Video Player | Thanh tiến độ, tự động resume từ vị trí xem gần nhất (FR liên quan tới NFR-02). |
| UI-05 | Quiz Interface | Điều hướng câu hỏi, chọn đáp án, đồng hồ đếm giờ (nếu bật), nút Submit. |
| UI-06 | Quiz Result | Hiển thị điểm số, tóm tắt đúng/sai theo chính sách công khai đáp án. |
| UI-07 | Instructor Content Editor | Soạn thảo Course/Module/Lesson/Video/Quiz. |
| UI-08 | Instructor Analytics Dashboard | Biểu đồ completion rate, điểm trung bình, engagement, video drop-off. |
| UI-09 | Admin Console | Quản lý người dùng/vai trò, kiểm duyệt nội dung, xem audit log. |
| UI-10 | Responsive | Hoạt động tốt trên desktop và tablet; hỗ trợ cơ bản trên mobile web (đúng NFR-12). |

---

## **10\. USER STORIES & GHERKIN ACCEPTANCE CRITERIA (mẫu)**

**User Story US-201**

> Là một **Sinh viên**, tôi muốn **xem video bài giảng và được ghi nhận tiến độ tự động**, để tôi **theo dõi được mình đã học đến đâu trong khóa học**.

Scenario: Sinh viên hoàn thành một bài học video  
  Given sinh viên "std\_501" đã đăng ký khóa học "LMS101"  
  And bài học "Lesson 3 \- Video Streaming" có thời lượng 600 giây  
  When sinh viên xem video đến giây thứ 545 (\>= 90%)  
  Then hệ thống đánh dấu bài học "Lesson 3" là "COMPLETED"  
  And tiến độ khóa học của sinh viên được cập nhật tương ứng

Scenario: Nộp bài quiz và chấm điểm tự động  
  Given sinh viên "std\_501" đang làm quiz "Quiz-Module1" gồm 10 câu  
  When sinh viên nộp bài với 8 câu trả lời đúng  
  Then hệ thống trả về điểm "80/100" ngay lập tức  
  And kết quả được lưu vào lịch sử làm bài của sinh viên

---

## **11\. THIẾT KẾ HỆ THỐNG (tóm tắt sơ đồ cần có trong báo cáo đầy đủ)**

Báo cáo cuối kỳ cần bổ sung các sơ đồ UML sau (không thuộc phạm vi văn bản này, cần vẽ riêng bằng draw.io/PlantUML):

1. **Use Case Diagram** — 3 actor (Admin, Instructor, Student) với các use case chính ở mục 3\.  
2. **Class Diagram** — các thực thể: User, Course, Module, Lesson, Enrollment, Quiz, QuizAttempt, Progress.  
3. **Sequence Diagram** — luồng "Xem video → cập nhật tiến độ" và luồng "Nộp quiz → chấm điểm tự động".  
4. **ERD** — chuẩn hóa tối thiểu 3NF cho các bảng trên.

---

## **12\. ĐẶC TẢ API (OpenAPI 3.1)**

### **12.1 Danh sách endpoint chính**

| Method | Endpoint | Mục đích | Vai trò truy cập |
| ----- | ----- | ----- | ----- |
| POST | `/api/v1/auth/login` | Đăng nhập | Public |
| GET | `/api/v1/courses` | Danh sách khóa học đã publish | Public/Authenticated |
| POST | `/api/v1/courses` | Tạo khóa học | Instructor/Admin |
| GET | `/api/v1/courses/{courseId}` | Chi tiết khóa học | Public: metadata/outline của khóa published; Student đã enroll hoặc owner/Admin: nội dung |
| POST | `/api/v1/courses/{courseId}/enroll` | Đăng ký khóa học | Student |
| GET | `/api/v1/lessons/{lessonId}` | Chi tiết một bài học; Student nhận tiến độ của mình, owner/Admin nhận progress null | Student đã enroll active/completed trong khóa published; Instructor owner/Admin |
| POST | `/api/v1/lessons/{lessonId}/progress` | Cập nhật tiến độ xem video | Student |
| POST | `/api/v1/quizzes/{quizId}/attempts` | Bắt đầu một lượt làm quiz | Student |
| POST | `/api/v1/submissions/{submissionId}/submit` | Nộp bài & chấm điểm tự động | Student |
| GET | `/api/v1/submissions/{submissionId}` | Xem kết quả bài nộp | Owner/Instructor/Admin |
| GET | `/api/v1/courses/{courseId}/progress` | Tiến độ một học viên theo required lessons | Student self; Instructor owner/Admin bắt buộc chỉ rõ studentId |
| GET | `/api/v1/courses/{courseId}/analytics` | Số liệu phân tích khóa học | Instructor owner/Admin |
| GET | `/api/v1/courses/{courseId}/risk-students` | Danh sách sinh viên có nguy cơ (Advanced Scope) | Instructor owner/Admin |

Hai GET API-01 được bổ sung ngày 01/12/2026, giữ tương thích các API course detail/My Courses/Analytics đang có. Lesson read không nhận query; khóa draft chỉ owner/Admin được đọc, video chỉ trả URL khi asset ready và không lộ câu hỏi/đáp án quiz. Progress là một object: Student không được truyền studentId kể cả chính mình; owner/Admin bắt buộc truyền một UUID studentId có enrollment active/completed trong đúng khóa. Instructor khác nhận 403 trước lookup học viên; target thiếu/ngoài khóa/dropped/không phải student trả 404 chung. Query lặp/array/không hỗ trợ bị từ chối. Hai GET dùng snapshot REPEATABLE READ READ ONLY và Cache-Control no-store, không sync enrollment hoặc tạo activity/progress/watch/audit; không phụ thuộc advanced feature flag. Xem [OpenAPI](openapi-spec.yaml). [Audit 25/11](sprint8-api-audit-20261125.md) giữ nguyên như snapshot lịch sử trước implementation, không phải kết quả benchmark.

### **12.2 Chuẩn hóa response & mã lỗi**

* `200/201`: thành công · `400`: lỗi validate dữ liệu đầu vào · `401`: chưa xác thực · `403`: không đủ quyền · `404`: không tìm thấy tài nguyên · `409`: xung đột nghiệp vụ (đã enroll hoặc thay đổi đáp án sau khi nộp) · `413`: JSON vượt 32 KiB · `500`: lỗi hệ thống ngoài dự kiến (`INTERNAL_ERROR`).
* Bắt đầu quiz mới trả `201`, tiếp tục lượt đang làm trả `200`; hết lượt trả `403 ATTEMPTS_EXHAUSTED`. Nộp lại cùng đáp án chuẩn hóa trả `200`, đổi đáp án đã nộp trả `409 SUBMISSION_LOCKED`.
* Error response có cấu trúc thống nhất `{ code, message, requestId }` để hỗ trợ debugging và log correlation.
* `requestId` cũng có trong header `x-request-id`; lỗi 5xx ngoài dự kiến dùng `INTERNAL_ERROR`, giữ `503 ADVANCED_ANALYTICS_DISABLED` khi tính năng phân tích nâng cao tắt.
* **Không** trả về mã lỗi driver, stack trace hoặc thông tin nhạy cảm (mật khẩu, token) trong response ở môi trường production.

### **12.3 Trích đoạn OpenAPI 3.1 mẫu**

Mẫu dưới đây dùng path đầy đủ; contract đầy đủ nằm trong [OpenAPI](openapi-spec.yaml). Duration video lấy từ `video_assets` phía server, client chỉ gửi `watchedSeconds`.

```yaml
openapi: 3.1.0
info:
  title: EduTrack LMS API
  version: 1.0.0
paths:
  /api/v1/lessons/{lessonId}/progress:
    post:
      summary: Ghi nhận tiến độ xem video của sinh viên
      parameters:
        - {name: lessonId, in: path, required: true, schema: {type: string, format: uuid}}
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [watchedSeconds]
              properties:
                watchedSeconds: {type: integer, minimum: 0, maximum: 2147483647}
      responses:
        '200': {description: Tiến độ được cập nhật thành công}
        '400': {description: INVALID_UUID hoặc INVALID_PROGRESS}
        '404': {description: Không tìm thấy bài học}
  /api/v1/submissions/{submissionId}/submit:
    post:
      summary: Nộp đáp án cho một lượt quiz đã bắt đầu
      parameters:
        - {name: submissionId, in: path, required: true, schema: {type: string, format: uuid}}
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [answers]
              properties:
                answers:
                  type: array
                  items:
                    type: object
                    required: [questionId, selectedOptionIds]
                    properties:
                      questionId: {type: string, format: uuid}
                      selectedOptionIds:
                        type: array
                        items: {type: string, format: uuid}
      responses:
        '200': {description: Kết quả chấm điểm hoặc retry cùng đáp án}
        '400': {description: INVALID_UUID hoặc INVALID_ANSWERS}
        '403': {description: Không đủ quyền hoặc không có enrollment hợp lệ}
        '409': {description: SUBMISSION_LOCKED khi đổi đáp án đã nộp}
```

---

## **13\. PHÂN QUYỀN & BẢO MẬT (Security Controls)**

Chi tiết hóa NFR-10/NFR-11 (mục 4.2.3) thành các control cụ thể cần triển khai và kiểm thử (M3 — Tú phụ trách chính):

| ID | Control | Yêu cầu |
| ----- | ----- | ----- |
| SEC-01 | JWT/session | Token phải có thời hạn hiệu lực và được xác thực (validate) ở backend cho mọi request tới resource bảo vệ. |
| SEC-02 | RBAC enforcement | Mọi endpoint bảo vệ phải kiểm tra vai trò/quyền sở hữu (ownership) — không dựa vào việc ẩn nút ở frontend (BR-08). |
| SEC-03 | Object-level authorization | Sinh viên A **không được** đọc submission/progress của sinh viên B. |
| SEC-04 | Instructor ownership | Giảng viên chỉ sửa được khóa học do mình sở hữu, trừ khi Admin cấp quyền bổ sung (BR-07). |
| SEC-05 | Password hashing | Hash mật khẩu bằng bcrypt/argon2; **không** log mật khẩu hoặc token dưới bất kỳ hình thức nào. |
| SEC-06 | Input validation | Toàn bộ request body/query/path parameter phải được validate; dùng parameterized query/ORM để chống injection. |
| SEC-07 | CORS/CSRF | Cấu hình CORS phù hợp với domain frontend; áp dụng CSRF protection nếu dùng cookie-based session. |
| SEC-08 | Audit logging | Ghi log các hành động nhạy cảm: đổi vai trò, publish/unpublish khóa học, xóa dữ liệu, đổi chính sách chấm điểm (tương ứng FR-04). |

---

## **14\. PHÂN TÍCH VIDEO & LEARNING ANALYTICS**

Đây là phân hệ trọng tâm của Topic 16 ("Video Course Analytics"), do **M5 — Linh** phụ trách chính, phối hợp với M2 (backend) để thu thập sự kiện và M1 (frontend) để hiển thị dashboard.

### **14.1 Sự kiện (event) cần thu thập**

`video_started` · `video_progress_updated` · `video_paused` · `video_resumed` · `video_completed` · `quiz_started` · `quiz_submitted` · `lesson_completed` · `course_completed` · `enrollment_created`

### **14.2 Chỉ số phân tích (Metrics)**

| Metric | Định nghĩa | Công thức/Cách tính |
| ----- | ----- | ----- |
| Completion Rate | Tỷ lệ sinh viên hoàn thành khóa học | (Số sinh viên hoàn thành / Số sinh viên đã enroll) × 100% |
| Average Quiz Score | Điểm quiz trung bình | Tổng điểm các lượt nộp hợp lệ / Số lượt nộp |
| Watch Time | Tổng/trung bình thời lượng xem video | Σ(endedAt − startedAt) theo WatchSession |
| Video Completion Rate | Tỷ lệ sinh viên xem video đến ngưỡng hoàn thành (≥90%, theo FR-10) | (Số lượt xem đạt ngưỡng / Tổng lượt xem) × 100% |
| Drop-off Point | Mốc thời gian trong video có tỷ lệ sinh viên rời khỏi cao nhất | Phân tích phân bố `maxPosition` của WatchSession theo từng video |
| Attempt Rate | Tỷ lệ sinh viên bắt đầu/nộp quiz | (Số sinh viên có ít nhất 1 attempt / Số sinh viên enroll) × 100% |
| Question Success Rate | Tỷ lệ trả lời đúng theo từng câu hỏi | (Số lượt trả lời đúng / Tổng lượt trả lời) × 100% theo từng `questionId` |

### **14.3 Bố cục Dashboard giảng viên (đề xuất)**

* **KPI cards:** Tổng số sinh viên, Completion Rate, Điểm trung bình, Watch Time trung bình.  
* **Line chart:** số sinh viên hoạt động theo ngày/tuần.  
* **Bar chart:** Completion Rate theo từng module.  
* **Bảng Video:** watch time, completion rate, drop-off point theo từng video.  
* **Bảng Quiz:** điểm trung bình, số lượt làm, câu hỏi khó nhất (success rate thấp nhất).

---

## **15\. TIÊU CHÍ CHẤP NHẬN HỆ THỐNG & DEFINITION OF DONE**

### **15.1 Tiêu chí chấp nhận (Acceptance Criteria)**

| ID | Khu vực | Tiêu chí |
| ----- | ----- | ----- |
| AC-01 | Authentication | Đăng nhập đúng thông tin thành công; sai thông tin bị từ chối với thông báo rõ ràng. |
| AC-02 | Course | Giảng viên tạo & publish khóa học; sinh viên chỉ thấy khóa học đã publish. |
| AC-03 | Enrollment | Sinh viên enroll thành công và truy cập đúng nội dung khóa học. |
| AC-04 | Video | Video phát được; tiến độ được lưu; mở lại có thể resume đúng vị trí. |
| AC-05 | Quiz | Sinh viên tạo attempt, nộp bài; attempt bị khóa sau khi submit (BR-03). |
| AC-06 | Grading | Chấm điểm tự động trả kết quả chính xác theo bộ test case định trước. |
| AC-07 | Progress | % hoàn thành lesson/course được tính đúng theo BR-05. |
| AC-08 | Analytics | Dashboard hiển thị đúng số liệu từ dữ liệu kiểm thử. |
| AC-09 | RBAC | Sinh viên không gọi được endpoint của giảng viên/admin (trả về 401/403). |
| AC-10 | Testing | Coverage unit test đạt ≥ 60%; integration/E2E test chạy pass trong CI. |
| AC-11 | Deployment | Ứng dụng chạy được qua URL public hoặc `docker-compose up`. |

### **15.2 Definition of Done (DoD) cho mỗi User Story**

1. Acceptance Criteria (Gherkin) đã được thỏa mãn.  
2. Code đã được ít nhất 1 thành viên khác review và approve trên Pull Request.  
3. Không còn lỗi lint/static-analysis nghiêm trọng.  
4. Unit test cho logic nghiệp vụ mới đã được viết/cập nhật; coverage không giảm dưới 60%.  
5. Integration/E2E test liên quan chạy pass trong CI.  
6. Tài liệu OpenAPI/UML được cập nhật nếu tính năng ảnh hưởng tới contract/thiết kế.  
7. PR được merge vào `main`; Issue liên kết được đóng kèm bằng chứng (Closes \#ID).

## **16\. PHÂN CÔNG CÔNG VIỆC THEO SPRINT (Agile 8 tuần — đề xuất)**

| Sprint | Nội dung | Phụ trách chính |
| ----- | ----- | ----- |
| 1–2 | SRS (User/System Reqs), thiết kế ERD (mục 8), UI wireframe (mục 9), dựng khung dự án, CI cơ bản | Cả nhóm |
| 3–4 | Auth/RBAC \+ Security controls (mục 13), CRUD khóa học, upload video | M3, M2, M1 |
| 5–6 | Streaming video \+ resume progress, quiz \+ chấm điểm tự động | M2, M1 |
| 7 | Progress analytics dashboard \+ thu thập event (mục 14\) | M5, M1, M2 |
| 8 | Testing (AC/DoD — mục 15), CI/CD hoàn thiện, deploy, viết báo cáo, chuẩn bị bảo vệ | M4 \+ cả nhóm |

---

