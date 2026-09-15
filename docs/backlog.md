# EDUTRACK LMS - PRODUCT BACKLOG

- **Dự án:** EduTrack LMS — Learning Management System & Video Course Analytics (Topic 16)
- **Phương pháp:** Agile/Scrum (8 Sprints x 1 tuần)
- **Quản lý Backlog (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Tài liệu tham chiếu gốc:** `SRS_Topic_16.md` (v3.0)

---

## 1. TỔNG QUAN PHÂN BỔ 8 SPRINT

| Sprint | Trọng tâm | Số lượng Issue | Trạng thái chi tiết |
|:---:|---|:---:|---|
| **Sprint 1** | Khởi động, SRS, Kiến trúc nền tảng | 5 | Đã hoàn thiện Gherkin AC |
| **Sprint 2** | Auth / RBAC & Database nền tảng | 5 | Đã hoàn thiện Gherkin AC |
| **Sprint 3** | Quản lý khóa học & Enrollment | 8 | Tiêu đề + User Story tóm tắt |
| **Sprint 4** | Video Streaming & Tiến độ học tập | 7 | Tiêu đề + User Story tóm tắt |
| **Sprint 5** | Quiz Engine & Chấm điểm tự động | 5 | Tiêu đề + User Story tóm tắt |
| **Sprint 6** | Tiến độ tổng quan & Dashboard cơ bản | 6 | Tiêu đề + User Story tóm tắt |
| **Sprint 7** | Video Analytics nâng cao & At-risk Flag | 8 | Tiêu đề + User Story tóm tắt |
| **Sprint 8** | Testing, Deployment & Báo cáo bảo vệ | 5 | Tiêu đề + User Story tóm tắt |

---

## 2. CHI TIẾT CÁC SPRINT (KÈM GHERKIN AC)

### SPRINT 1: Khởi động, SRS & Kiến trúc

#### [FE-SETUP-01] Dựng khung project React/Vue, Routing, Wireframe 10 màn hình, cấu hình UI kit, thiết lập Frontend architecture

- **Assignee:** Lê Nguyễn Vạn An

- **User Story**

Là một Lập trình viên Frontend, tôi muốn khởi tạo khung dự án và thiết lập định tuyến cơ bản, để toàn đội có thể phát triển các giao diện người dùng nhất quán.

- **Acceptance Criteria**

Scenario: Khởi chạy dự án Frontend thành công
  Given môi trường máy tính đã cài đặt Node.js phiên bản LTS
  When lập trình viên chạy lệnh "npm run dev" (hoặc "yarn dev")
  Then ứng dụng khởi động thành công trên cổng local mà không có lỗi console
  And trang chủ hiển thị thành công khung layout cơ bản

Scenario: Kiểm duyệt thiết kế Wireframe
  Given tài liệu yêu cầu giao diện từ UI-01 đến UI-10 trong mục 9 SRS
  When bản vẽ wireframe 10 màn hình được hoàn thiện và nộp trong Sprint Review
  Then cả nhóm 5 thành viên xem xét và nhấn approve đồng thuận
  And tệp wireframe/thiết kế được lưu trữ trong thư mục /docs của repository

#### [BE-SETUP-01] Thiết kế OpenAPI 3.1 spec (Contract-First) đầy đủ & Dựng khung Backend API

- **Assignee:** Nguyễn Minh Quân

- **User Story**

Là một Lập trình viên Backend, tôi muốn viết tài liệu OpenAPI 3.1 trước khi lập trình và dựng khung máy chủ, để các thành viên thống nhất chuẩn kết nối API.

- **Acceptance Criteria**

Scenario: Kiểm tra tính hợp lệ của OpenAPI Spec
  Given đặc tả API tại mục 12 trong tài liệu SRS v3.0
  When tệp "docs/openapi-spec.yaml" được tạo và commit lên repository
  Then tệp phải vượt qua bộ kiểm tra cú pháp chuẩn OpenAPI 3.1
  And định dạng phản hồi lỗi phải đúng chuẩn {code, message, requestId}

Scenario: Kiểm tra máy chủ Backend hoạt động
  Given dịch vụ Backend đã được dựng khung và kết nối database
  When gửi yêu cầu "GET /health" (hoặc endpoint kiểm tra trạng thái)
  Then máy chủ phản hồi mã trạng thái HTTP 200
  And thân phản hồi trả về trạng thái "OK"

#### [DB-SETUP-01] Thiết kế ERD 15 Entities (Chuẩn 3NF) & Setup PostgreSQL và Migration tool

- **Assignee:** Phạm Văn Tú

- **User Story**

Là một Kỹ sư Cơ sở dữ liệu, tôi muốn thiết kế sơ đồ ERD chuẩn 3NF và cấu hình công cụ migration, để đảm bảo dữ liệu toàn vẹn và có thể khởi tạo tự động.

- **Acceptance Criteria**

Scenario: Chạy migration trên cơ sở dữ liệu rỗng
  Given một máy chủ PostgreSQL rỗng chưa có bảng nào
  When kỹ sư thực thi lệnh chạy công cụ migration ban đầu
  Then toàn bộ 15 bảng theo mục 8.1 SRS được khởi tạo thành công
  And các ràng buộc khóa chính và khóa ngoại được thiết lập chính xác không lỗi

Scenario: Lưu trữ tài liệu thiết kế ERD
  Given sơ đồ quan hệ thực thể đã được chuẩn hóa tối thiểu dạng chuẩn 3NF
  When hoàn thiện file thiết kế sơ đồ dữ liệu
  Then file ERD định dạng PDF hoặc PNG được lưu trữ chính thức vào thư mục /docs

#### [QA-SETUP-01] Thiết lập GitHub Actions CI Pipeline, PR Template & Khung Docker Compose

- **Assignee:** Nguyễn Hữu Tài

- **User Story**

Là một Kỹ sư QA & DevOps, tôi muốn thiết lập quy trình CI tự động và khung Docker Compose, để đảm bảo mã nguồn luôn được kiểm tra tự động trước khi tích hợp.

- **Acceptance Criteria**

Scenario: Kích hoạt tự động kiểm tra khi có Pull Request
  Given một nhánh tính năng mới vừa tạo Pull Request vào main hoặc develop
  When hệ thống GitHub Actions tiếp nhận sự kiện mở PR
  Then quy trình CI tự động chạy các bước lint và build
  And hiển thị trạng thái kiểm tra thành công (xanh lá) nếu mã nguồn không có lỗi

Scenario: Áp dụng mẫu Pull Request chuẩn
  Given lập trình viên chuẩn bị mở một Pull Request mới
  When màn hình tạo PR được tải
  Then nội dung PR Template tự động hiển thị đúng mục 5.1 Course Handbook
  And bao gồm: Linked Issue, Description, Verification Checklist, Review Request

#### [PM-BACKLOG-01] Khởi tạo Product Backlog trên Github Projects & viết toàn bộ Gherkin AC cho 8 sprints

- **Assignee:** Trần Nguyễn Nhật Linh

- **User Story**

Là một Product Owner / Business Analyst, tôi muốn thiết lập danh mục công việc (Backlog) và tiêu chí nghiệm thu rõ ràng, để toàn đội hiểu đúng phạm vi yêu cầu.

- **Acceptance Criteria**

Scenario: Khởi tạo đầy đủ danh sách công việc toàn dự án
  Given tài liệu phân công nhiệm vụ và SRS v3.0 đã được phê duyệt
  When M5 nhập danh sách nhiệm vụ lên GitHub Projects Kanban
  Then toàn bộ các Issue từ Sprint 1 đến Sprint 8 đều có mặt trên bảng
  And mỗi issue được gán đúng người phụ trách (Assignee) và nhãn phân loại

Scenario: Hoàn thiện tiêu chí nghiệm thu Gherkin cho 8 tuần
  Given các công việc cho 8 sprints
  When M5 chi tiết hóa nội dung mô tả cho từng Issue
  Then 100% các issue của Sprint 1 có cấu trúc Given-When-Then chuẩn

  And tệp tài liệu SRS_Topic_16.md được lưu trữ chuẩn mực trong thư mục /docs

### SPRINT 2: Auth/RBAC & Database nền tảng

#### [FE-AUTH-01] Xây dựng UI Login/Register, Quản lý JWT, điều hướng theo role, khung layout theo 3 vai trò

- **Assignee**: Lê Nguyễn Vạn An

- **User Story**

Là một Người dùng (Sinh viên/Giảng viên/Admin), tôi muốn có giao diện đăng nhập trực quan và tự động chuyển hướng đúng trang, để bắt đầu phiên làm việc.

- **Acceptance Criteria**

Scenario: Đăng nhập thành công và điều hướng đúng vai trò
  Given người dùng ở trang đăng nhập "/login"
  When nhập email, mật khẩu chính xác và bấm "Đăng nhập"
  Then hệ thống lưu JWT token an toàn vào bộ nhớ trình duyệt
  And tự động điều hướng: Sinh viên về Dashboard, Giảng viên về Course Studio, Admin về Console
  And token và mật khẩu tuyệt đối không in ra console.log

Scenario: Đăng nhập thất bại với thông tin sai
  Given người dùng ở trang đăng nhập "/login"
  When nhập sai mật khẩu hoặc tài khoản không tồn tại
  Then giao diện hiển thị thông báo lỗi rõ ràng
  And không lưu bất kỳ mã token nào vào trình duyệt
  
Scenario: Đăng ký tài khoản mới trên giao diện
  Given người dùng ở trang đăng ký "/register"
  When nhập đầy đủ tên, email và mật khẩu hợp lệ rồi bấm "Đăng ký"
  Then hiển thị thông báo đăng ký thành công và điều hướng sang trang Đăng nhập

Scenario: Đăng xuất tài khoản phía Client-side
  Given người dùng đang trong phiên đăng nhập
  When người dùng bấm nút "Đăng xuất" trên thanh điều hướng
  Then hệ thống xóa sạch JWT token trong bộ nhớ trình duyệt (LocalStorage/Cookie)
  And tự động chuyển hướng người dùng về trang "/login" mà không cần gọi API Backend

#### [BE-AUTH-01] Triển khai API đăng nhập, sinh JWT & Middleware RBAC (SEC-01, SEC-02)

- **Assignee:** Nguyễn Minh Quân

- **User Story**

Là một Lập trình viên Backend, tôi muốn cung cấp API xác thực và middleware kiểm tra quyền, để bảo vệ các tài nguyên hệ thống theo vai trò.

- **Acceptance Criteria**

Scenario: Xác thực thông tin đăng nhập thành công
  Given tài khoản hợp lệ tồn tại trong cơ sở dữ liệu
  When client gửi yêu cầu "POST /api/v1/auth/login" kèm email và mật khẩu đúng
  Then hệ thống trả về mã HTTP 200 kèm Access Token (hạn <= 15 phút) và Refresh Token (hạn <= 7 ngày)

Scenario: Chặn truy cập trái phép qua RBAC Middleware
  Given người dùng đăng nhập với vai trò "student"
  When người dùng cố gắng gửi request tới một endpoint dành riêng cho "admin" hoặc "instructor"
  Then hệ thống từ chối yêu cầu và phản hồi mã lỗi HTTP 403 Forbidden

Scenario: Đăng ký tài khoản mới thành công
  Given email chưa từng tồn tại trong hệ thống
  When client gửi yêu cầu "POST /api/v1/auth/register" với đủ name, email hợp lệ và mật khẩu
  Then hệ thống tạo tài khoản mới với vai trò mặc định là "student"
  And mật khẩu được băm (hash) bằng bcrypt >= cost 10
  And trả về mã HTTP 201 Created (không kèm token)

Scenario: Lấy thông tin người dùng hiện tại (GET api/v1/auth/me)
  Given người dùng đã đăng nhập và có Bearer Token hợp lệ
  When client gửi yêu cầu "GET /api/v1/auth/me" kèm header "Authorization: Bearer "
  Then hệ thống trả về mã HTTP 200 kèm thông tin { id, email, role }

Scenario: Gọi api/v1/auth/me không có token hoặc token hết hạn
  Given client không gửi header Authorization hoặc token đã quá 15 phút
  When client gửi yêu cầu "GET /api/v1/auth/me"
  Then hệ thống từ chối và trả về mã lỗi HTTP 401 Unauthorized theo chuẩn {code, message, requestId}

#### [DB-AUTH-01] Xây dựng bảng User, Role, & Cơ chế mã hóa mật khẩu Bcrypt (SEC-05)

- **Assignee:** Phạm Văn Tú

- **User Story**

Là một Kỹ sư Bảo mật & Dữ liệu, tôi muốn bảng tài khoản được thiết kế an toàn và mật khẩu được băm (hash), để đảm bảo an toàn thông tin cá nhân (NFR-10).

- **Acceptance Criteria**

Scenario: Lưu mật khẩu người dùng đã được băm an toàn
  Given một yêu cầu tạo mới tài khoản người dùng
  When bản ghi được chèn vào bảng "User"
  Then trường "passwordHash" phải được mã hóa bằng bcrypt với hệ số chi phí (cost factor) >= 10
  And tuyệt đối không có mật khẩu dạng rõ (plaintext) trong database hoặc log

Scenario: Ràng buộc tính duy nhất của Email
  Given một người dùng đã đăng ký với email "@student.tdtu.edu.vn"
  When có yêu cầu tạo tài khoản mới với cùng email trên
  Then hệ thống báo lỗi vi phạm ràng buộc duy nhất (Unique Constraint) và từ chối ghi dữ liệu

#### [QA-AUTH-01] Viết Unit Test & Integration Test cho Phân hệ Auth/RBAC (Coverage >= 60%)

- **Assignee:** Nguyễn Hữu Tài

- **User Story**

Là một Kỹ sư QA, tôi muốn tự động hóa kiểm thử cho luồng xác thực và phân quyền, để đảm bảo tính năng bảo mật không bị phá vỡ khi phát triển tiếp.

- **Acceptance Criteria**

Scenario: Kiểm thử tự động ma trận phân quyền (RBAC Matrix)
Given bộ kiểm thử tự động cho các vai trò Student, Instructor, Admin
When kịch bản kiểm thử cố ý gửi request chéo quyền giữa các vai trò
Then toàn bộ các trường hợp vi phạm phải nhận mã phản hồi HTTP 403
And tất cả các test case đều vượt qua (Pass) trong quy trình CI

Scenario: Kiểm tra tỷ lệ bao phủ mã nguồn (Code Coverage)
Given công cụ đo kiểm coverage (ví dụ: Jest hoặc Istanbul)
When thực thi toàn bộ unit test cho module Auth
Then tỷ lệ code coverage của module Auth đạt tối thiểu >= 60% theo quy định NFR-08

#### [PM-REVIEW-01] Đối chiếu, Thẩm định API Contract (M2) & DB Schema (M3) với SRS v3.0

- **Assignee:** Trần Nguyễn Nhật Linh

- **User Story**

Là một Business Analyst, tôi muốn đối chiếu hợp đồng API và cấu trúc database với tài liệu SRS, để phát hiện sớm các sai lệch nghiệp vụ trước khi code sâu.

- **Acceptance Criteria**

Scenario: Thẩm định sự tương thích của OpenAPI Spec và ERD
Given tệp "docs/openapi-spec.yaml" của M2 và sơ đồ ERD của M3
When M5 đối chiếu các trường dữ liệu với các yêu cầu FR-01 đến FR-04 và mục 8.1 SRS
Then các endpoint bắt buộc cho phân hệ Auth và Quản lý người dùng phải khớp 100%
And cấu trúc bảng User/Role phải lưu đủ thông tin vai trò theo mô hình RBAC
And các vai trò trong database và API phải đồng nhất dạng chữ thường: "student", "instructor", "admin"

Scenario: Để lại biên bản đánh giá trên Pull Request
Given Pull Request khởi tạo Backend skeleton của M2 và Migration của M3
When M5 hoàn tất quá trình rà soát
Then M5 để lại các nhận xét chi tiết (PR Review Comments) xác nhận điểm đạt hoặc điểm cần chỉnh sửa
And M5 không tự ý can thiệp vào mã nguồn hay file kỹ thuật OpenAPI/ERD

### SPRINT 3: Quản lý khóa học & Đăng ký học

#### [FE-COURSE-01] Course Catalog (UI-02)

#### [FE-COURSE-02] Course Detail (UI-03)

#### [FE-COURSE-03] Instructor Content Editor (UI-07), luồng Enrollment

#### [BE-COURSE-01] Xây dựng API CRUD Course/Module/Lesson (FR-05, FR-06)

#### [BE-COURSE-02] Xây dựng API Enroll (FR-09)

#### [DB-COURSE-01] Xây dựng Schema & Ràng buộc toàn vẹn khóa ngoại Course/Module/Lesson/Enrollment (BR-01, BR-02)

#### [QA-COURSE-01] Viết Unit Test & Test Cases kiểm tra Business Rule BR-01, BR-02 cho Course & Enrollment

#### [PM-AC-01] Viết Acceptance Criteria chi tiết cho luồng Course/Enrollment & Cập nhật Burndown Chart Sprint 3

### SPRINT 4: Video Streaming & Tiến độ học tập

#### [FE-VIDEO-01] Video Player (UI-04): thanh tiến độ & Resume đúng đúng vị trí (NFR-02)

#### [FE-VIDEO-02] Gọi API gửi tiến độ định kỳ (FR-10)

#### [BE-VIDEO-01] Xây dựng API streaming video dạng Chunked/Adaptive (FR-07)

#### [BE-PROGRESS-01] Xây dựng API ghi nhận tiến độ xem (FR-10, BR-06)

#### [DB-PROGRESS-01] Thiết lập bảng LessonProgress, WatchSession & Ràng buộc Unique (Student, Lesson)

#### [QA-VIDEO-01] Viết Integration Test (Playwright) kiểm tra ngưỡng hoàn thành video 90%

#### [PM-EVENT-01] Thiết kế tài liệu chi tiết Event Tracking Schema (docs/analytics-events.md) cho Video Analytics (mục 14.1)

### SPRINT 5: Quiz Engine & Chấm điểm tự động

#### [FE-QUIZ-01] Giao diện Quiz & Quiz Result (UI-05, UI-06)

#### [BE-QUIZ-01] Xây dựng Quiz Engine: Chấm điểm tự động (<1s), Giới hạn số lần nộp & Khóa bài nộp (FR-11, FR-12, FR-13)

#### [DB-QUIZ-01] Thiết lập Bảng Quiz/Question/Option/Submission & Đảm bảo Transaction ACID khi submit quiz (BR-10)

#### [QA-QUIZ-01] Viết Test Suite tự động cho Quiz: nộp rỗng, nộp trùng, nộp quá hạn, sửa bài đã submit (TC-QUIZ-01 -> 07)

#### [PM-AI-01] Đặc tả quy tắc phát hiện sinh viên nguy cơ (At-risk rule spec) & Thiết kế API /courses/{id}/risk-students

### SPRINT 6 Tiến độ tổng quan & Dashboard cơ bản

#### [FE-PROGRESS-01] Xây dựng Student Dashboard (UI-01)

#### [FE-ANALYTICS-01] Dựng khung Instructor Analytics Dashboard bằng chart.js/recharts (UI-08)

#### [BE-PROGRESS-02] Xây dựng API tính % tiến độ hoàn thành khóa học (BR-05) & API Dashboard sinh viên (FR-17)

#### [DB-AUDIT-01] Thiết lập Bảng AnalyticsSnapshot & Hệ thống ghi Audit Log cho hành động nhạy cảm (SEC-08, FR-04)

#### [QA-PROGRESS-01] Kiểm thử độ chính xác của công thức tính % tiến độ (0%, 25%, 50%, 75%, 100%) theo BR-05

#### [PM-METRIC-01] Xây dựng logic tổng hợp số liệu (Metrics) cùng M2 & Đối chiếu tay trên 3 bộ dữ liệu khóa học mẫu

### SPRINT 7: Video Analytics nâng cao & At-risk flag

#### [FE-ANALYTICS-02] Hoàn thiện Instructor Analytics Dashboard & Responsive (UI-10)

#### [FE-AI-01] Xây dựng UI cho tính năng Advanced Scope đã chọn

#### [BE-ANALYTICS-01] Triển khai API Analytics nâng cao (mục 14.2)

#### [BE-AI-01] Hỗ trợ M5 xử lý event thu thập & hỗ trợ xây API risk-students cho Advanced Scope

#### [SEC-ALL-01] Rà soát và kiểm thử toàn bộ 8 chuẩn bảo mật (SEC-01 -> SEC-08), chống truy cập trái phép chéo sinh viên

#### [QA-LOAD-01] Thực hiện Load Test 1.000 users đồng thời (NFR-05)

#### [QA-AC-01] Test toàn bộ Acceptance Criteria (AC-01 -> AC-11) & Kiểm thử 3 kịch bản E2E toàn hệ thống

#### [PM-DROPOFF-01] Nghiệm thu phân tích điểm rơi (Drop-off point) & Viết tài liệu giải nghĩa các chỉ số Analytics

### SPRINT 8: Testing, Triển khai & Báo cáo bảo vệ

#### [FE-POLISH-01] Fix bug UI từ QA, tối ưu bundle size, hỗ trợ demo & luồng đăng ký <= 3 click

#### [BE-PERF-01] Tối ưu hiệu năng Backend đạt P95 < 500ms (NFR-01) & Rà soát tính khớp lệnh bảng API 12.1

#### [DB-BACKUP-01] Xây dựng kịch bản Backup/Restore CSDL & Hỗ trợ cấu hình CSDL môi trường triển khai thực tế

#### [QA-DEPLOY-01] Hoàn thiện Pipeline tự động triển khai (Deploy), nghiệm thu toàn bộ 11 AC và lập Test Report cuối kỳ

#### [PM-REPORT-01] Tổng hợp Báo cáo đồ án cuối kỳ, Slide thuyết trình, Kịch bản Demo & Biểu mẫu đánh giá chéo (Peer Review)
