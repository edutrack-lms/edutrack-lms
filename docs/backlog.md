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
| **Sprint 2** | Auth / RBAC & Database nền tảng | 5 | **Đã hoàn thành** — 23 Auth tests passed (Coverage 86.96%); 4 ownership tests pending ngoài phạm vi Sprint 2 (chờ Course/Submission API). Xem chi tiết tại `docs/sprint2-review.md`. |
| **Sprint 3** | Quản lý khóa học & Enrollment | 8 | **Đã hoàn thành** — Hoàn tất luồng API và UI cho Course/Enrollment (PR #78, #79, #80), chốt contract OpenAPI. Chi tiết tại `docs/sprint3-review.md`. |
| **Sprint 4** | Video Streaming & Tiến độ học tập | 7 | **Đã hoàn thành** — Đã nghiệm thu đầy đủ luồng Video, Progress, Resume; phần kiểm thử chuyển tiếp đã được khép lại tại mốc kết luận Sprint 5. Xem `docs/sprint4-review.md`. |
| **Sprint 5** | Quiz Engine & Chấm điểm tự động (Bao gồm FR-16, FR-17, FR-18 dời từ Sprint 4) | 8 | **Đã hoàn thành** — Đã nghiệm thu toàn bộ tính năng lõi (Quiz, Course Progress, Dashboards cơ bản), PR #136 đã merge; các issue #116, #33, #37 đã đóng tại mốc main `1fadaa9`. Xem `docs/sprint5-review.md`. |
| **Sprint 6** | Nền tảng Analytics cơ bản, Khung biểu đồ Dashboard, AnalyticsSnapshot & Audit Log | 3 | **Đã hoàn thành** — #148 đã merge tại main `1fa32e5`; #13/#40 đã đóng, #42 đã đóng qua #146. Evidence code/QA giữ đúng nguồn trong `docs/sprint6-review.md`; rollout theo #50/#51. |
| **Sprint 7** | Video Analytics nâng cao & At-risk Flag | 8 | **Đã chuẩn bị contract và kế hoạch thực hiện** — công thức, proxy Drop-off, At-risk, DTO, phân công và QA tại `docs/sprint7-contract.md`, `docs/sprint7-execution-plan.md`. Chưa nhận là implementation/evidence đã đạt. |
| **Sprint 8** | Testing, Deployment & Báo cáo bảo vệ | 5 | Tiêu đề + User Story tóm tắt |

---

## 2. CHI TIẾT CÁC SPRINT (KÈM GHERKIN AC)

### SPRINT 1: Khởi động, SRS & Kiến trúc

#### [FE-SETUP-01] Dựng khung project React/Vue, Routing, Wireframe 10 màn hình, cấu hình UI kit, thiết lập Frontend architecture

- **Assignee:** Lê Nguyễn Vạn An

- **User Story**

Là một Lập trình viên Frontend, tôi muốn khởi tạo khung dự án và thiết lập định tuyến cơ bản, để toàn đội có thể phát triển các giao diện người dùng nhất quán.

- **Acceptance Criteria**

```Gherkin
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
```

#### [BE-SETUP-01] Thiết kế OpenAPI 3.1 spec (Contract-First) đầy đủ & Dựng khung Backend API

- **Assignee:** Nguyễn Minh Quân

- **User Story**

Là một Lập trình viên Backend, tôi muốn viết tài liệu OpenAPI 3.1 trước khi lập trình và dựng khung máy chủ, để các thành viên thống nhất chuẩn kết nối API.

- **Acceptance Criteria**

```Gherkin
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
```

#### [DB-SETUP-01] Thiết kế ERD 15 Entities (Chuẩn 3NF) & Setup PostgreSQL và Migration tool

- **Assignee:** Phạm Văn Tú

- **User Story**

Là một Kỹ sư Cơ sở dữ liệu, tôi muốn thiết kế sơ đồ ERD chuẩn 3NF và cấu hình công cụ migration, để đảm bảo dữ liệu toàn vẹn và có thể khởi tạo tự động.

- **Acceptance Criteria**

```Gherkin
Scenario: Chạy migration trên cơ sở dữ liệu rỗng
  Given một máy chủ PostgreSQL rỗng chưa có bảng nào
  When kỹ sư thực thi lệnh chạy công cụ migration ban đầu
  Then toàn bộ 15 bảng theo mục 8.1 SRS được khởi tạo thành công
  And các ràng buộc khóa chính và khóa ngoại được thiết lập chính xác không lỗi

Scenario: Lưu trữ tài liệu thiết kế ERD
  Given sơ đồ quan hệ thực thể đã được chuẩn hóa tối thiểu dạng chuẩn 3NF
  When hoàn thiện file thiết kế sơ đồ dữ liệu
  Then file ERD định dạng PDF hoặc PNG được lưu trữ chính thức vào thư mục /docs
```

#### [QA-SETUP-01] Thiết lập GitHub Actions CI Pipeline, PR Template & Khung Docker Compose

- **Assignee:** Nguyễn Hữu Tài

- **User Story**

Là một Kỹ sư QA & DevOps, tôi muốn thiết lập quy trình CI tự động và khung Docker Compose, để đảm bảo mã nguồn luôn được kiểm tra tự động trước khi tích hợp.

- **Acceptance Criteria**

```Gherkin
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
```

#### [PM-BACKLOG-01] Khởi tạo Product Backlog trên Github Projects & viết toàn bộ Gherkin AC cho 8 sprints

- **Assignee:** Trần Nguyễn Nhật Linh

- **User Story**

Là một Product Owner / Business Analyst, tôi muốn thiết lập danh mục công việc (Backlog) và tiêu chí nghiệm thu rõ ràng, để toàn đội hiểu đúng phạm vi yêu cầu.

- **Acceptance Criteria**

```Gherkin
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
```

### SPRINT 2: Auth/RBAC & Database nền tảng

#### [FE-AUTH-01] Xây dựng UI Login/Register, Quản lý JWT, điều hướng theo role, khung layout theo 3 vai trò

- **Assignee**: Lê Nguyễn Vạn An

- **User Story**

Là một Người dùng (Sinh viên/Giảng viên/Admin), tôi muốn có giao diện đăng nhập trực quan và tự động chuyển hướng đúng trang, để bắt đầu phiên làm việc.

- **Acceptance Criteria**

```Gherkin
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
```

#### [BE-AUTH-01] Triển khai API đăng nhập, sinh JWT & Middleware RBAC (SEC-01, SEC-02)

- **Assignee:** Nguyễn Minh Quân

- **User Story**

Là một Lập trình viên Backend, tôi muốn cung cấp API xác thực và middleware kiểm tra quyền, để bảo vệ các tài nguyên hệ thống theo vai trò.

- **Acceptance Criteria**

```Gherkin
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
```

#### [DB-AUTH-01] Xây dựng bảng User, Role, & Cơ chế mã hóa mật khẩu Bcrypt (SEC-05)

- **Assignee:** Phạm Văn Tú

- **User Story**

Là một Kỹ sư Bảo mật & Dữ liệu, tôi muốn bảng tài khoản được thiết kế an toàn và mật khẩu được băm (hash), để đảm bảo an toàn thông tin cá nhân (NFR-10).

- **Acceptance Criteria**

```Gherkin
Scenario: Lưu mật khẩu người dùng đã được băm an toàn
  Given một yêu cầu tạo mới tài khoản người dùng
  When bản ghi được chèn vào bảng "User"
  Then trường "passwordHash" phải được mã hóa bằng bcrypt với hệ số chi phí (cost factor) >= 10
  And tuyệt đối không có mật khẩu dạng rõ (plaintext) trong database hoặc log

Scenario: Ràng buộc tính duy nhất của Email
  Given một người dùng đã đăng ký với email "@student.tdtu.edu.vn"
  When có yêu cầu tạo tài khoản mới với cùng email trên
  Then hệ thống báo lỗi vi phạm ràng buộc duy nhất (Unique Constraint) và từ chối ghi dữ liệu
```

#### [QA-AUTH-01] Viết Unit Test & Integration Test cho Phân hệ Auth/RBAC (Coverage >= 60%)

- **Assignee:** Nguyễn Hữu Tài

- **User Story**

Là một Kỹ sư QA, tôi muốn tự động hóa kiểm thử cho luồng xác thực và phân quyền, để đảm bảo tính năng bảo mật không bị phá vỡ khi phát triển tiếp.

- **Acceptance Criteria**

```Gherkin
Scenario: Kiểm thử tự động ma trận phân quyền (RBAC Matrix)
  Given bộ kiểm thử tự động cho các vai trò Student, Instructor, Admin
  When kịch bản kiểm thử cố ý gửi request chéo quyền giữa các vai trò
  Then toàn bộ các trường hợp vi phạm phải nhận mã phản hồi HTTP 403
  And tất cả các test case đều vượt qua (Pass) trong quy trình CI

Scenario: Kiểm tra tỷ lệ bao phủ mã nguồn (Code Coverage)
  Given công cụ đo kiểm coverage (ví dụ: Jest hoặc Istanbul)
  When thực thi toàn bộ unit test cho module Auth
  Then tỷ lệ code coverage của module Auth đạt tối thiểu >= 60% theo quy định NFR-08
```

#### [PM-REVIEW-01] Đối chiếu, Thẩm định API Contract (M2) & DB Schema (M3) với SRS v3.0

- **Assignee:** Trần Nguyễn Nhật Linh

- **User Story**

Là một Business Analyst, tôi muốn đối chiếu hợp đồng API và cấu trúc database với tài liệu SRS, để phát hiện sớm các sai lệch nghiệp vụ trước khi code sâu.

- **Acceptance Criteria**

```Gherkin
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
```

### SPRINT 3: Quản lý khóa học & Đăng ký học

#### [FE-COURSE-01] Course Catalog (UI-02)

- **Assignee:** Lê Nguyễn Vạn An

- **User Story**

Là một Sinh viên, tôi muốn duyệt danh mục và tìm kiếm/lọc các khóa học theo danh mục, để dễ dàng tìm được khóa học phù hợp với nhu cầu của mình.

- **Acceptance Criteria**

```Gherkin
Scenario: Sinh viên xem danh mục khóa học công khai (BR-01)
  Given sinh viên truy cập vào trang danh mục khóa học "/courses"
  When trang web tải danh sách khóa học từ API
  Then giao diện chỉ hiển thị các khóa học có trạng thái là "PUBLISHED"
  And không hiển thị bất kỳ khóa học nào ở trạng thái "DRAFT"

Scenario: Tìm kiếm và lọc khóa học theo danh mục
  Given người dùng đang ở trang danh mục khóa học
  When nhập từ khóa vào ô tìm kiếm hoặc chọn một danh mục cụ thể (ví dụ: "Lập trình Web")
  Then danh sách khóa học tự động lọc và chỉ hiển thị các khóa học khớp với điều kiện lọc
```

#### [FE-COURSE-02] Course Detail (UI-03)

- **Assignee:** Lê Nguyễn Vạn An

- **User Story**

Là một Sinh viên, tôi muốn xem thông tin chi tiết khóa học, đề cương bài giảng và nút đăng ký, để đưa ra quyết định tham gia khóa học hoặc tiếp tục bài học.

- **Acceptance Criteria**

```Gherkin
Scenario: Xem thông tin chi tiết khóa học khi chưa đăng ký (BR-02, NFR-12)
  Given sinh viên "std_01" chưa đăng ký khóa học "LMS101"
  When sinh viên truy cập trang chi tiết khóa học "/courses/LMS101"
  Then màn hình hiển thị tên khóa học, mô tả, giảng viên, và đề cương (các module/lesson)
  And các bài học hiển thị biểu tượng khóa (không thể bấm vào xem nội dung video)
  And hiển thị nút "Đăng ký học" (Enroll) cho phép hoàn thành đăng ký trong <= 3 lượt click

Scenario: Chuyển đổi trạng thái giao diện sau khi đã đăng ký thành công
  Given sinh viên đã hoàn tất đăng ký khóa học "LMS101"
  When xem trang chi tiết khóa học
  Then nút "Đăng ký học" được thay thế bằng nút "Tiếp tục học" (Continue Learning)
  And danh sách bài học được mở khóa cho phép sinh viên bấm vào để học
```

#### [FE-COURSE-03] Instructor Content Editor (UI-07), luồng Enrollment

- **Assignee:** Lê Nguyễn Vạn An

- **User Story**

Là một Giảng viên, tôi muốn soạn thảo cấu trúc khóa học (tạo module, bài học, tải video) và chuyển trạng thái xuất bản, để cung cấp nội dung học tập hoàn chỉnh cho sinh viên.

- **Acceptance Criteria**

```Gherkin
Scenario: Xem thông tin chi tiết khóa học khi chưa đăng ký (BR-02, NFR-12)
  Given sinh viên "std_01" chưa đăng ký khóa học "LMS101"
  When sinh viên truy cập trang chi tiết khóa học "/courses/LMS101"
  Then màn hình hiển thị tên khóa học, mô tả, giảng viên, và đề cương (các module/lesson)
  And các bài học hiển thị biểu tượng khóa (không thể bấm vào xem nội dung video)
  And hiển thị nút "Đăng ký học" (Enroll) cho phép hoàn thành đăng ký trong <= 3 lượt click

Scenario: Chuyển đổi trạng thái giao diện sau khi đã đăng ký thành công
  Given sinh viên đã hoàn tất đăng ký khóa học "LMS101"
  When xem trang chi tiết khóa học
  Then nút "Đăng ký học" được thay thế bằng nút "Tiếp tục học" (Continue Learning)
  And danh sách bài học được mở khóa cho phép sinh viên bấm vào để học
```

#### [BE-COURSE-01] Xây dựng API CRUD Course/Module/Lesson (FR-05, FR-06)

- **Assignee:** Nguyễn Minh Quân

- **User Story**

Là một Lập trình viên Backend, tôi muốn xây dựng các API quản lý vòng đời Course, Module, Lesson với cơ chế kiểm tra quyền sở hữu chặt chẽ, để phục vụ giao diện biên tập nội dung và hiển thị danh mục.

- **Acceptance Criteria**

```Gherkin
Scenario: Lấy danh sách khóa học công khai (BR-01)
  Given client gửi yêu cầu "GET /api/v1/courses"
  When Backend truy vấn cơ sở dữ liệu
  Then chỉ trả về danh sách các khóa học có status = "PUBLISHED" với mã HTTP 200

Scenario: Giảng viên tạo khóa học mới thành công (FR-05)
  Given người dùng có vai trò là "instructor"
  When gửi yêu cầu "POST /api/v1/courses" với đầy đủ tiêu đề, mô tả, danh mục, ảnh bìa
  Then Backend tạo bản ghi Course mới với instructorId là ID của người dùng hiện tại
  And trả về mã HTTP 201 Created kèm dữ liệu khóa học vừa tạo

Scenario: Chặn giảng viên sửa khóa học của người khác (SEC-04, BR-07)
  Given giảng viên A không phải là chủ sở hữu của khóa học "course_99"
  When giảng viên A gửi yêu cầu "PUT /api/v1/courses/course_99"
  Then Backend từ chối và phản hồi mã lỗi HTTP 403 Forbidden theo chuẩn {code, message, requestId}
```

#### [BE-COURSE-02] Xây dựng API Enroll (FR-09)

- **Assignee:** Nguyễn Minh Quân

- **User Story**

Là một Lập trình viên Backend, tôi muốn cung cấp API đăng ký khóa học cho sinh viên và kiểm soát quyền truy cập chi tiết nội dung, để đảm bảo sinh viên chỉ học được khi đã đăng ký hợp lệ.

- **Acceptance Criteria**

```Gherkin
Scenario: Sinh viên đăng ký khóa học thành công (FR-09)
  Given sinh viên có token hợp lệ và khóa học "LMS101" đang "PUBLISHED"
  When sinh viên gửi yêu cầu "POST /api/v1/courses/LMS101/enroll"
  Then hệ thống tạo bản ghi Enrollment với status = "ENROLLED" và timestamp enrolledAt
  And phản hồi mã HTTP 201 Created

Scenario: Chặn đăng ký trùng lặp vào cùng một khóa học
  Given sinh viên đã đăng ký khóa học "LMS101" trước đó
  When sinh viên gửi lại yêu cầu "POST /api/v1/courses/LMS101/enroll"
  Then hệ thống từ chối tạo mới và trả về mã lỗi HTTP 409 Conflict

Scenario: Kiểm tra quyền xem nội dung chi tiết bài học (BR-02)
  Given sinh viên chưa enroll khóa học chứa bài học "lesson_05"
  When sinh viên cố tình gọi "GET /api/v1/lessons/lesson_05"
  Then Backend chặn yêu cầu và trả về mã HTTP 403 Forbidden
```

#### [DB-COURSE-01] Xây dựng Schema & Ràng buộc toàn vẹn khóa ngoại Course/Module/Lesson/Enrollment (BR-01, BR-02)

- **Assignee:** Phạm Văn Tú

- **User Story**

Là một Kỹ sư Cơ sở dữ liệu, tôi muốn thiết lập bảng Course, Module, Lesson, Enrollment với các khóa ngoại, chỉ mục (Index) và ràng buộc toàn vẹn, để đảm bảo dữ liệu không bị mồ côi và tối ưu hóa truy vấn.

- **Acceptance Criteria**

```Gherkin
Scenario: Ràng buộc khóa ngoại và tính toàn vẹn tham chiếu
  Given cấu trúc cơ sở dữ liệu phân hệ Course và Enrollment
  When bản ghi Module liên kết tới Course, hoặc Lesson liên kết tới Module
  Then các khóa ngoại (foreign key) phải được thực thi ở mức cơ sở dữ liệu
  And nếu xóa bản ghi cha thì áp dụng cơ chế cascade hoặc restrict đúng chuẩn thiết kế

Scenario: Ràng buộc tính duy nhất (Unique Constraint) trong Enrollment
  Given bảng "Enrollment" trong PostgreSQL
  When có thao tác chèn trùng cặp (studentId, courseId)
  Then database kích hoạt lỗi vi phạm unique constraint và không cho phép chèn bản ghi trùng lặp

Scenario: Thiết lập Index tối ưu hóa truy vấn tìm kiếm (NFR-01)
  Given bảng "Course" có dữ liệu mẫu lớn (~10.000 dòng)
  When thực thi câu truy vấn tìm kiếm theo trường "status" và "category"
  Then câu truy vấn sử dụng Index và phản hồi dữ liệu trong thời gian < 500ms
```

#### [QA-COURSE-01] Viết Unit Test & Test Cases kiểm tra Business Rule BR-01, BR-02 cho Course & Enrollment

- **Assignee:** Nguyễn Hữu Tài

- **User Story**

Là một Kỹ sư QA, tôi muốn xây dựng bộ kiểm thử tự động bao phủ các quy tắc nghiệp vụ BR-01 và BR-02, để ngăn ngừa lỗi lộ nội dung bài học khi chưa đăng ký và duy trì tỷ lệ bao phủ kiểm thử.

- **Acceptance Criteria**

```Gherkin
Scenario: Kiểm thử tự động quy tắc BR-01 (Ẩn khóa học DRAFT)
  Given bộ test case kiểm thử endpoint lấy danh sách khóa học
  When thực thi gọi API với dữ liệu thử nghiệm chứa cả khóa học DRAFT lẫn PUBLISHED
  Then xác nhận danh sách trả về tuyệt đối không chứa khóa học có trạng thái DRAFT

Scenario: Kiểm thử tự động quy tắc BR-02 (Quyền truy cập nội dung bài học)
  Given tài khoản sinh viên A chưa đăng ký khóa học B
  When test runner thực hiện gọi API lấy nội dung chi tiết bài học thuộc khóa học B
  Then test runner xác nhận mã HTTP trả về đúng 403 Forbidden

Scenario: Đo lường tỷ lệ bao phủ mã nguồn (Code Coverage)
  Given bộ unit test cho phân hệ Course và Enrollment
  When thực thi kiểm thử tự động trong pipeline CI
  Then tỷ lệ code coverage của phân hệ Course/Enrollment đạt tối thiểu >= 60% (NFR-08)
```

#### [PM-AC-01] Viết Acceptance Criteria chi tiết cho luồng Course/Enrollment & Cập nhật Burndown Chart Sprint 3

- **Assignee:** Trần Nguyễn Nhật Linh

- **User Story**

Là một Product Owner / Business Analyst, tôi muốn đặc tả chi tiết kịch bản nghiệm thu và theo dõi sát sao biểu đồ Burndown Chart của Sprint 3, để đảm bảo toàn đội phát triển đúng chuẩn nghiệp vụ và kịp tiến độ tuần.

- **Acceptance Criteria**

```Gherkin
Scenario: Hoàn thiện tài liệu đặc tả nghiệm thu cho Sprint 3
  Given danh sách các Issue thuộc Sprint 3 trên GitHub Projects
  When M5 rà soát và cập nhật nội dung vào tài liệu "docs/backlog.md"
  Then 100% các issue của Sprint 3 đều có User Story và Gherkin AC chi tiết
  And các quy tắc nghiệp vụ BR-01, BR-02, BR-07 được thể hiện rõ ràng

Scenario: Giám sát tiến độ Sprint 3 qua Burndown Chart
  Given tiến trình thực hiện công việc của các thành viên trong suốt tuần của Sprint 3
  When đến ngày tổng kết cuối Sprint 3
  Then biểu đồ Burndown Chart phản ánh đúng số lượng Story Points đã hoàn thành
  And biên bản Sprint Review ghi nhận rõ kết quả nghiệm thu Checkpoint C3
```

### SPRINT 4: Video Streaming & Tiến độ học tập

> **Lưu ý từ PO (M5):** Các tính năng tính % hoàn thành toàn khóa học (FR-16) và các Dashboard (FR-17, FR-18, UI-08) được chính thức dời sang Sprint 5 (Quyết định D3) để tập trung 100% vào chất lượng video streaming.

#### [FE-VIDEO-01] Video Player (UI-04): thanh tiến độ & Resume đúng đúng vị trí (NFR-02)

- **Assignee:** Lê Nguyễn Vạn An

- **User Story:** Là một Sinh viên, tôi muốn xem video bài giảng trên một trình phát mượt mà và tự động tiếp tục (resume) từ vị trí đã xem lần trước, để trải nghiệm học tập không bị gián đoạn.

- **Acceptance Criteria:**

```Gherkin
Scenario: Khởi tạo Video Player và Resume đúng vị trí
  Given sinh viên chọn một bài học video đã từng xem một phần
  When trình phát video được tải
  Then video tự động tua (seek) đến vị trí "lastPosition" lấy từ API
  And thanh tiến độ hiển thị đúng thời lượng đã xem
```

#### [FE-VIDEO-02] Gọi API gửi tiến độ định kỳ (FR-10)

- **Assignee:** Lê Nguyễn Vạn An

- **User Story:** Là một Sinh viên, tôi muốn tiến trình xem video của mình được hệ thổng ngầm lưu lại tự động định kỳ, để tôi không phải bận tâm về việc mất tiến độ khi đóng trình duyệt.

- **Acceptance Criteria:**

```Gherkin
Scenario: Gửi tiến độ định kỳ khi đang phát video
  Given sinh viên đang phát video bài giảng
  When mỗi 10 giây trôi qua
  Then Frontend ngầm gọi API "POST /api/v1/lesson/{lessonId}/progress" với payload { watchedSeconds, totalSeconds }
  And không làm gián đoạn trải nghiệm xem video của người dùng

Scenario: Ghi nhận trạng thái hoàn thành bài học (Sticky Completed)
  Given sinh viên xem video vượt qua mốc 90% thời lượng
  When Frontend gửi tiến độ cập nhật lên server
  Then trạng thái hoàn thành trên UI lập tức chuyển sang xanh (Completed)
  And khi sinh viên tua lùi (seek back) lại đoạn đầu, bài học vẫn giữ trạng thái Completed (không bị reset)

```

#### [BE-VIDEO-01] Xây dựng API Khởi tạo / Cập nhật VideoAsset gắn với Bài học (FR-07)

- **Assignee:** Nguyễn Minh Quân

- **User Story:** Là một Lập trình viên Backend, tôi muốn tạo và cập nhật bản ghi VideoAsset liên kết với Lesson, để hệ thống lưu trữ thông tin video (storageUrl, duration, status) phục vụ phát video.

- **Acceptance Criteria:**

```Gherkin
Scenario: Upsert VideoAsset khi tạo hoặc sửa bài học video (Quyết định D1)
  Given Giảng viên sở hữu khóa học gửi yêu cầu tạo/sửa bài học video ("POST /modules/:moduleId/lessons" hoặc "PATCH /lessons/:lessonId")
  When payload có "type": "video", "storageUrl" và "duration"
  Then Backend thực hiện upsert vào bảng "video_assets" (sử dụng ON CONFLICT (lesson_id) DO UPDATE)
  And trường "status" mặc định khởi tạo là "processing" và hỗ trợ chuyển sang "ready"

Scenario: Chặn người dùng không có quyền sở hữu sửa VideoAsset
  Given người dùng không phải owner của khóa học và không phải admin
  When cố tình gửi request tạo hoặc sửa VideoAsset của bài học
  Then Backend từ chối và trả về mã lỗi HTTP 403 Forbidden
```

#### [BE-PROGRESS-01] Xây dựng API ghi nhận tiến độ xem (FR-10, BR-06)

- **Assignee:** Nguyễn Minh Quân

- **User Story:** Là một Lập trình viên Backend, tôi muốn xử lý dữ liệu tiến độ từ client và nhúng dữ liệu này vào API lấy chi tiết khóa học, để FE có thể hiển thị trạng thái hoàn thành dễ dàng.

- **Acceptance Criteria:**

```Gherkin
Scenario: Nhúng dữ liệu tiến độ (Quyết định D2)
  Given sinh viên đã enroll khóa học và gọi API "GET /api/v1/courses/{courseId}"
  When Backend truy vấn chi tiết khóa học
  Then trong payload trả về của mỗi lesson phải đính kèm object progress: { percent, completed, lastPosition }
  And không tạo endpoint GET tiến độ riêng lẻ

Scenario: Cập nhật ngưỡng 90% hoàn thành
  Given payload cập nhật tiến độ từ client gửi lên
  When percent tính toán đạt >= 90%
  Then Backend đánh dấu trường "completed = true" trong database
  And nếu cập nhật sau đó có percent < 90% (do xem lại), trường "completed" vẫn giữ nguyên "true"
```

#### [DB-PROGRESS-01] Xác minh Schema & Ràng buộc Toàn vẹn (video_assets, lesson_progress, watch_sessions)

- **Assignee:** Phạm Văn Tú

- **User Story:** Là một Kỹ sư Cơ sở dữ liệu, tôi muốn đối soát và xác minh cấu trúc các bảng video và tiến độ đã có từ Sprint 1, để đảm bảo không cần tạo migration mới mà vẫn đáp ứng đầy đủ ràng buộc dữ liệu cho Sprint 4.

- **Acceptance Criteria:**

```Gherkin
Scenario: Xác minh schema và ràng buộc toàn vẹn dữ liệu tiến độ
  Given các bảng "video_assets", "lesson_progress" và "watch_sessions" đã khởi tạo từ migration trước
  When Kỹ sư Database kiểm tra cấu trúc và ràng buộc
  Then xác nhận bảng "lesson_progress" có ràng buộc UNIQUE (student_id, lesson_id)
  And không cần tạo thêm migration mới trong Sprint 4
  And bảng "watch_sessions" sẵn sàng để ghi nhận log sự kiện
```

#### [QA-VIDEO-01] Viết Integration Test (Playwright) kiểm tra ngưỡng hoàn thành video 90% và bảo mật tiến độ

- **Assignee:** Nguyễn Hữu Tài

- **User Story:** Là một Kỹ sư QA, tôi muốn tự động hóa kiểm thử luồng phát video, ngưỡng hoàn thành và kiểm soát quyền truy cập, để đảm bảo tính toàn vẹn của dữ liệu học tập.

- **Acceptance Criteria:**

```Gherkin
Scenario: Kiểm thử tự động luồng Sticky Completed
  Given script Playwright giả lập trình duyệt xem video
  When tool tự động tua video đến 92%, sau đó tua ngược về 10%
  Then kết quả xác nhận (assertion) kiểm tra bài học vẫn hiển thị trạng thái Completed
  And bài test pass trên hệ thống CI

Scenario: Kiểm thử kiểm soát truy cập đối tượng (SEC-03 / Authorization check)
  Given tài khoản sinh viên chưa đăng ký (enroll) khóa học
  When cố tình gửi request "POST /api/v1/lessons/{lessonId}/progress"
  Then hệ thống từ chối cập nhật và trả về mã lỗi HTTP 403 Forbidden
```

#### [PM-EVENT-01] Thiết kế tài liệu chi tiết Event Tracking Schema (docs/analytics-events.md) cho Video Analytics (mục 14.1)

- **Assignee:** Trần Nguyễn Nhật Linh

- **User Story:** Là một Bussiness Analyst, tôi muốn đặc tả các sự kiện theo dõi video, để thiết lập chuẩn giao tiếp dữ liệu giữa Frontend và Backend cho tính năng Analytics sau này.

- **Acceptance Criteria:**

```Gherkin
Scenario: Hoàn thành tài liệu đặc tả Event Tracking
  Given dự án cần định nghĩa chuẩn thu thập dữ liệu Analytics
  When tài liệu "docs/analytics-events.md" được push lên repository
  Then tài liệu phải chứa đủ đặc tả 5 sự kiện: started, progress_updated, paused, resumed, completed
  And mỗi sự kiện có đầy đủ cấu trúc JSON payload chuẩn theo định dạng quy định
```

### SPRINT 5: Quiz Engine & Chấm điểm tự động

> **Nguồn Contract:** `docs/openapi-spec.yaml` và `backend/SPRINT5_HANDOFF.md`
> FR-16, FR-17 và FR-18 (scope D3) được chuyển tiếp từ Sprint 4 sang Sprint 5 theo đúng quyết định đã chốt.
> **Hiện trạng kỹ thuật & Minh chứng tích hợp (Chốt Sprint 5 — mốc `1fadaa9`):**
> - **Mốc code `main` tích hợp:** `1fadaa9cd446b41acee59742d223c5aaf0d03db6` (Merge PR #136).
> - **Toàn bộ các issue nghiệm thu Sprint 5 ĐÃ ĐÓNG:** #11, #12, #33 (Player C4 chuyển tiếp), #35 (Backend Quiz), #36 (DB Migration 005 & ACID), #37 (QA tổng hợp), #38 (Đặc tả At-risk), #39 (Tiến độ khóa & Dashboard), #41 (Công thức tiến độ), #75 (Neon pool/DI), #112 (Resume fix), #116 (Hồ sơ Neon & runtime).

#### [FE-QUIZ-01] Giao diện Quiz & Quiz Result (UI-05, UI-06)

- **Assignee:** Lê Nguyễn Vạn An

- **User Story:** Là một Sinh viên và Giảng viên, tôi muốn có giao diện trực quan để làm bài thi trắc nghiệm (hỗ trợ chọn một và nhiều đáp án, không áp lực thời gian) hoặc biên tập câu hỏi bài thi, để phục vụ việc kiểm tra và đánh giá kết quả học tập.

- **Acceptance Criteria:**

```gherkin
Scenario: Giảng viên tạo và xuất bản bài kiểm tra (UI-07, FR-11)
  Given giảng viên đang ở màn hình Content Editor của khóa học
  When tạo một bài học dạng Quiz, thêm câu hỏi Single choice (Radio) và Multiple choice (Checkbox) kèm cấu hình maxAttempts
  And nhấn nút "Xuất bản" (Publish)
  Then bài quiz chuyển sang trạng thái sẵn sàng để sinh viên làm bài

Scenario: Sinh viên làm bài kiểm tra không áp lực thời gian (Không timer/deadline)
  Given sinh viên mở bài quiz hợp lệ và còn lượt làm bài
  When giao diện hiển thị danh sách câu hỏi trắc nghiệm
  Then không hiển thị đồng hồ đếm ngược (timer) hay giới hạn thời gian nộp bài
  And cho phép sinh viên tích chọn radio cho câu 1 đáp án và checkbox cho câu nhiều đáp án

Scenario: Hiển thị kết quả và chính sách công khai đáp án đúng
  Given sinh viên nhấn nộp bài kiểm tra
  When hệ thống trả về kết quả điểm số
  Then giao diện hiển thị điểm số và bắt buộc đọc trường "passed" (true/false) từ API để xác định Đạt/Chưa đạt
  And không tự suy luận trạng thái Đạt từ điểm số hiển thị (ví dụ 59.995 điểm hiển thị làm tròn 60 nhưng passed = false)
  And chỉ hiển thị chi tiết đáp án đúng/sai khi trường "answersRevealed = true" (sinh viên đã từng đạt hoặc đã hết lượt làm bài)

Scenario: Khóa giao diện bài nộp (BR-03)
  Given bài nộp của sinh viên đã chuyển sang trạng thái SUBMITTED
  When sinh viên xem lại trang làm bài
  Then toàn bộ các ô lựa chọn bị khóa (disabled), không cho phép chỉnh sửa đáp án đã nộp
```

#### [BE-QUIZ-01] Xây dựng Quiz Engine: Chấm điểm tự động (<1s), Giới hạn số lần nộp & Khóa bài nộp (FR-11, FR-12, FR-13)

- **Assignee:** Nguyễn Minh Quân

- **User Story:** Là một Lập trình viên Backend, tôi muốn xây dựng Quiz Engine xử lý vòng đời bài thi, chấm điểm tự động cho cả câu hỏi đơn và nhiều lựa chọn, để trả kết quả tức thì và ngăn ngừa gian lận hoặc nộp trùng lặp.

- **Acceptance Criteria:**

```gherkin
Scenario: Chấm điểm câu hỏi Multiple Choice và xử lý nộp rỗng
  Given sinh viên gửi bài nộp tới "POST /api/v1/submissions/{submissionId}/submit"
  When Quiz Engine tiếp nhận và chấm điểm
  Then các câu hỏi bỏ trống hoặc mảng answers rỗng tính 0 điểm (hợp lệ)
  And câu hỏi Multiple choice chỉ có điểm khi chọn ĐÚNG TOÀN BỘ tập đáp án (all-or-nothing, không chấm từng phần)
  And nếu chọn nhiều đáp án cho câu Single choice hoặc gửi sai ID câu hỏi/lựa chọn thì trả về mã lỗi HTTP 400

Scenario: Quy đổi điểm số thực và quy tắc Sticky Completed cho Quiz Lesson
  Given điểm số bài quiz tính theo trọng số nguyên (1–999) quy về thang điểm 100
  When xét điều kiện đạt: earnedPoints * 100 >= totalPoints * 60 (tính trên điểm thực trước khi làm tròn)
  Then bài học Quiz đạt trạng thái hoàn thành (lesson_progress.completed = true, percent = 100%)
  And quiz chưa từng đạt có percent = 0%; khi đã từng đạt thì giữ 100% vĩnh viễn (sticky), lần sau làm lại bị trượt không bị mất hoàn thành
  And điểm số các lần thi được lưu trữ độc lập trong bảng submissions

Scenario: Kiểm soát Quota, Chống nộp trùng và Khóa bài nộp
  Given sinh viên thao tác với lượt làm bài (attempt)
  When sinh viên đã sử dụng hết số lần làm bài (maxAttempt bao gồm cả lượt đầu)
  Then hệ thống từ chối bắt đầu lượt mới và trả về mã lỗi HTTP 403 ATTEMPTS_EXHAUSTED
  And nếu gửi lại request submit cho cùng attempt và cùng tập đáp án thì hệ thống trả về kết quả đã lưu mà không tạo lượt mới
  And nếu gửi tập đáp án khác cho attempt đã ở trạng thái SUBMITTED thì hệ thống từ chối và trả về mã lỗi HTTP 409 SUBMISSION_LOCKED

Scenario: Chính sách bảo mật đáp án đúng và Khóa đề thi (BR-03, 409 QUIZ_LOCKED)
  Given sinh viên xem kết quả bài làm QuizResult
  When hệ thống trả về thông tin bài thi
  Then chỉ mở chi tiết đáp án đúng (answersRevealed = true) khi sinh viên ĐÃ TỪNG ĐẠT hoặc ĐÃ HẾT LƯỢT và không còn attempt nào đang làm dở dang
  And nếu sinh viên chưa đạt và vẫn còn lượt làm bài thì tuyệt đối giấu đáp án đúng
  And sau khi có attempt đầu tiên, nội dung đề thi bị khóa; mọi thao tác sửa đề hoặc xóa nội dung cha làm mất lịch sử thi đều trả về mã lỗi HTTP 409 QUIZ_LOCKED
```

#### [DB-QUIZ-01] Migration 005: Bổ sung bảng answer_options, Partial Index & Constraints (BR-09, BR-10)

- **Assignee:** Phạm Văn Tú

- **User Story:** Là một Kỹ sư Cơ sở dữ liệu, tôi muốn nâng cấp cấu trúc Database qua Migration 005 với bảng liên kết answer_options và cơ chế Transaction ACID, để hỗ trợ lưu trữ nhiều đáp án lựa chọn và bảo toàn dữ liệu điểm số.

- **Acceptance Criteria:**

```gherkin
Scenario: Thực thi Migration 005 bảo toàn dữ liệu cũ
  Given hệ thống đã chạy migrations từ 001 đến 004
  When thực thi migration 005_quiz_engine.sql
  Then bổ sung bảng liên kết "answer_options", cột "questions.type" và backfill dữ liệu cũ từ "selected_option_id" mà không làm mất lịch sử
  And thiết lập partial unique index đảm bảo mỗi sinh viên chỉ có tối đa 1 attempt ở trạng thái "in_progress" trên mỗi quiz
  And bổ sung check constraints điểm số (0–100), maxAttempts >= 1 và points >= 1

Scenario: Đảm bảo tính nhất quán Transaction ACID khi submit bài thi (BR-10)
  Given sinh viên nộp bài kiểm tra
  When Backend xử lý submit trong một Database Transaction duy nhất
  Then lưu đồng thời: câu trả lời (answer_options), điểm số submission, lesson_progress và cập nhật hoàn thành enrollment (nếu hoàn thành bài cuối)
  And rollback toàn bộ nếu có bất kỳ lỗi nào xảy ra, không lưu dữ liệu nửa vời
```

#### [QA-QUIZ-01] Viết Test Suite tự động cho Quiz: nộp rỗng, nộp trùng, nộp quá hạn, sửa bài đã submit (TC-QUIZ-01 -> 07)

- **Assignee:** Nguyễn Hữu Tài

- **User Story:** Là một Kỹ sư QA, tôi muốn tự động hóa kiểm thử luồng Quiz (concurrency, quota, chống rò đáp án) và nghiệm thu dứt điểm luồng Video Player E2E trên trình duyệt thực tế, để bảo đảm chất lượng toàn diện trước khi chốt release.

- **Acceptance Criteria:** 

```gherkin
Scenario: Nghiệm thu dứt điểm tồn đọng Sprint 4 (Browser E2E Video Player)
  Given kịch bản kiểm thử E2E Playwright trên trình duyệt thực tế
  When chạy kiểm thử luồng phát video bài giảng và tự động Resume đúng lastPosition
  Then video phát mượt mà, resume chuẩn xác và ghi nhận hoàn thành ở mốc >= 90%
  And hoàn tất 100% bằng chứng kiểm thử để đóng Checkpoint C4 chuyển tiếp

Scenario: Kiểm thử tự động tính bảo mật, Quota và Idempotency của Quiz
  Given bộ test suite tự động cho phân hệ Quiz
  When chạy các ca kiểm thử:
    - Quota: hết lượt làm bài trả về 403 ATTEMPTS_EXHAUSTED
    - Idempotency: nộp lại cùng attempt + cùng đáp án trả kết quả cũ; nộp đáp án khác trả 409 SUBMISSION_LOCKED
    - Concurrency: nộp đồng thời (concurrent submit) và bắt đầu lượt làm bài đồng thời
    - Bảo mật: không rò rỉ đáp án khi chưa đạt/còn lượt; sinh viên không truy cập được bài nộp của người khác
    - Khóa đề thi: sửa/xóa đề khi đã có attempt trả về 409 QUIZ_LOCKED
  Then toàn bộ các ca kiểm thử đều pass trong quy trình GitHub Actions CI
```

#### [PM-AI-01] Đặc tả quy tắc phát hiện sinh viên nguy cơ (At-risk rule spec) & Thiết kế API /courses/{id}/risk-students

- **Assignee:** Trần Nguyễn Nhật Linh

- **User Story:** Là một Product Owner / Business Analyst, tôi muốn đặc tả thuật toán luật (Rule-based) ngắn gọn để phát hiện sinh viên có nguy cơ bỏ cuộc, tạo điểm nhấn nghiệp vụ cho hệ thống theo SRS mục 7.2.

- **Acceptance Criteria:**

```gherkin
Scenario: Đặc tả quy tắc At-risk ngắn gọn và giải thích được
  Given tài liệu đặc tả "docs/at-risk-rules.md" được hoàn thiện
  When sinh viên thỏa mãn đồng thời: "Không xem video > 7 ngày" VÀ "Điểm Quiz trung bình < 50%"
  Then hệ thống phân loại sinh viên vào danh sách cảnh báo HIGH_RISK
  And thiết kế API "GET /api/v1/courses/{id}/risk-students" sẵn sàng mà không gây ảnh hưởng luồng lõi
```

#### [BE-COURSE-PROGRESS] Xây dựng API tính % tiến độ tổng thể khóa học & Dữ liệu Dashboard cơ bản (FR-16, BR-05)

- **Assignee:** Nguyễn Minh Quân

- **User Story:** Là một Lập trình viên Backend, tôi muốn cung cấp dữ liệu tính toán % tiến độ hoàn thành và dữ liệu thống kê lớp cơ bản, để phục vụ việc hiển thị trên Dashboard sinh viên và giảng viên.

- **Acceptance Criteria:**

```gherkin
Scenario: Tính % tiến độ khóa học và hoàn thành Enrollment
  Given khóa học có danh sách các bài học bắt buộc (required = true)
  When Backend tính toán tiến độ: (Số bài video + quiz bắt buộc đã hoàn thành / Tổng bài bắt buộc) * 100
  Then nếu khóa học không có bài bắt buộc nào thì trả về percent = 0% và completed = false
  And khi sinh viên hoàn thành 100% bài bắt buộc, hệ thống tự động cập nhật enrollment.status = "completed" và lưu timestamp completedAt lịch sử

Scenario: Cung cấp API Dashboard và My Courses theo DTO OpenAPI PR #109
  Given client gọi các endpoint tích hợp
  When gọi "GET /api/v1/me/courses": trả về danh sách khóa học kèm progress và kết quả quiz nộp gần nhất (LatestQuizResult)
  And khi giảng viên gọi "GET /api/v1/courses/{courseId}/analytics": trả về danh sách học viên kèm tiến độ và các chỉ số tổng hợp lớp học gồm "averageScore", "passRate", "submittedStudentQuizPairs"
  And các chỉ số averageScore và passRate được Backend tính toán nội bộ dựa trên điểm cao nhất (best score) của từng cặp sinh viên/quiz đã nộp bài (không trả danh sách best score riêng lẻ trong response)
```

#### [FE-PROGRESS-01] Xây dựng Student Dashboard & Khung Instructor Analytics Dashboard (UI-01, UI-08, FR-17, FR-18)

- **Assignee:** Lê Nguyễn Vạn An

- **User Story:** Là một Sinh viên và Giảng viên, tôi muốn theo dõi tổng quan tiến độ học tập và kết quả lớp học trên màn hình Dashboard hiển thị gọn gàng, trực quan mà không làm nặng tải trang.

- **Acceptance Criteria:**

```gherkin
Scenario: Tích hợp API thật cho Student Dashboard (UI-01, FR-17)
  Given sinh viên truy cập Dashboard cá nhân
  When Frontend gọi API "GET /api/v1/me/courses"
  Then kết xuất danh sách khóa học kèm thanh tiến độ CSS và điểm quiz nộp gần nhất
  
Scenario: Tích hợp API thật cho Instructor Dashboard (UI-08, FR-18)
  Given giảng viên truy cập Dashboard lớp học
  When Frontend gọi API "GET /api/v1/courses/{courseId}/analytics"
  Then kết xuất bảng danh sách học viên, tiến độ và các chỉ số (Average Score, Pass Rate) hoàn toàn bằng HTML Table và CSS thuần
```

#### [QA-PROGRESS-01] Kiểm thử tự động công thức tính % tiến độ và Dashboard (BR-05)

- **Assignee:** Nguyễn Hữu Tài

- **User Story:** Là một Kỹ sư QA, tôi muốn kiểm chứng công thức tính % tiến độ trên dữ liệu mẫu, để bảo đảm các chỉ số hiển thị trên Dashboard chính xác tuyệt đối.

- **Acceptance Criteria:**

```gherkin
Scenario: Kiểm thử các mốc phân bổ tiến độ chuẩn xác
  Given bộ dữ liệu kiểm thử giả lập tiến độ sinh viên qua các bài video và bài quiz bắt buộc
  When chạy test script tự động đối chiếu công thức tính toán
  Then xác nhận chính xác các mốc tiến độ chuẩn: 0%, 25%, 50%, 75%, 100%
  And không có hiện tượng sai số làm tròn gây vượt quá 100%
```

#### [BE-DASH-01] Kiểm thử đối chứng best/latest và mẫu số tỷ lệ đạt cho dashboard

- **Assignee:** Nguyễn Hữu Tài
- **User Story:** Là một Kỹ sư QA, tôi muốn kiểm thử riêng việc dashboard dùng điểm latest cho học viên, điểm best cho phân tích giảng viên, và mẫu số tỷ lệ đạt, để số liệu không bị hiểu nhầm. Quy tắc đã chốt và triển khai trong #109, mục này chỉ bổ sung kiểm thử.
- **Acceptance Criteria:**

```gherkin
Scenario: Học viên thấy điểm lượt gần nhất, giảng viên thấy điểm cao nhất
  Given học viên đã nộp 3 lượt quiz với điểm 40, 80 và 60 theo thứ tự thời gian
  When xem My Courses và Instructor Analytics
  Then My Courses hiển thị latestQuizResult.score là 60
  And Instructor Analytics dùng best score 80 làm đầu vào tính metrics

Scenario: Tỷ lệ đạt tính trên các cặp sinh viên/quiz đã nộp
  Given khóa có 2 quiz và 10 học viên ghi danh
  And 3 học viên đã nộp quiz A (2 người đạt) và 1 học viên đã nộp quiz B (1 người đạt)
  When tính tỷ lệ đạt tổng hợp
  Then mẫu số là 4 cặp đã nộp, không tính 16 cặp chưa nộp
  And tỷ lệ đạt là 75% (3/4)
```

### SPRINT 6: Nền tảng Analytics cơ bản, Khung Dashboard biểu đồ, AnalyticsSnapshot & Audit Log

> **Mốc bắt đầu (Sprint 6 Baseline):** `main` @ `1fadaa9cd446b41acee59742d223c5aaf0d03db6` (sau khi merge PR #136 và đóng chính thức Sprint 5).
> **Nguồn quyết định & Thống nhất kỹ thuật (Trao đổi ngày 29/10/2026):**
> - **Ranh giới phân hệ:** Sprint 6 tập trung nền tảng số liệu cơ bản, DTO bảng thống kê, snapshot vận hành thủ công, audit log hành động có thật và pipeline thu thập Watch Time tối thiểu. Phân hệ Analytics nâng cao (biểu đồ tương tác chuyên sâu, Drop-off point chi tiết, API/UI At-risk, load test 1.000 user) giữ nguyên cho Sprint 7 (`BE-ANALYTICS-01` / #43).
> - **Trách nhiệm 3 issue gốc:**
>   - **#42 — PM-METRIC-01 (Linh):** Định nghĩa công thức metrics, phân định rõ ranh giới Watch Time/Drop-off và bàn giao 3 bộ dữ liệu mẫu tính tay.
>   - **#13 — FE-ANALYTICS-01 (An):** Khung biểu đồ Instructor Analytics (UI-08), hiển thị chỉ số có sẵn, tách 3 trạng thái Loading / Empty / Error; khung 2 biểu đồ chờ Linh & Quân chốt DTO series.
>   - **#40 — DB-AUDIT-01 (Tú):** Migration nâng cấp sau 005 cho 3 bảng sẵn có (`watch_sessions`, `analytics_snapshots`, `audit_logs`).
> - **Bổ sung Pipeline Watch Time tối thiểu:** Player phát event $\rightarrow$ API start/sample $\rightarrow$ ghi nhận `watch_sessions` $\rightarrow$ QA kiểm thử tương tranh/out-of-order.
> - **Kết luận ngày 08/11/2026:** Nghiệm thu phạm vi code/QA trên DB test cô lập và CI đã xác minh. Rollout Neon/môi trường chung được bàn giao cho Tú tại #50, Quân phối hợp kiểm ứng dụng; không giữ #13/#40 mở chỉ để chờ deployment. Việc đóng hai issue thực hiện qua PR hồ sơ nghiệm thu, không suy ra đã rollout. Chi tiết và nguồn evidence ở `docs/sprint6-review.md` và `docs/sprint6-rollout-handoff.md`.

#### [FE-ANALYTICS-01] Dựng khung Instructor Analytics Dashboard bằng chart.js/recharts (UI-08)

- **Assignee:** Lê Nguyễn Vạn An

- **Nhiệm vụ phối hợp:** Quân (Backend) cung cấp DTO tổng hợp; Linh (PO) chốt ngưỡng bins biểu đồ.

- **User Story:** Là một Giảng viên (`instructor`), tôi muốn xem khung bảng điều khiển phân tích với các thẻ số liệu tổng quan và khung biểu đồ định hình sẵn, đồng thời xử lý mượt mà các trạng thái tải trang để nắm bắt tình hình lớp học.

- **Acceptance Criteria:**

```gherkin
Scenario: Hiển thị các chỉ số tổng quan trên thẻ KPI cards
  Given giảng viên sở hữu khóa học truy cập Instructor Analytics Dashboard (UI-08)
  When API trả về dữ liệu phân tích hợp lệ
  Then hiển thị chính xác các thẻ số liệu: Tổng số học viên, Tỷ lệ hoàn thành (Completion Rate), Điểm trung bình (Average Score), Tỷ lệ đạt (Pass Rate), Tổng thời gian xem (Watch Time)
  And nếu chỉ số trả về null (như chưa có dữ liệu xem video hay bài nộp) thì hiển thị rõ nhãn "Chưa có dữ liệu"

Scenario: Dựng khung biểu đồ phân bố và tiến độ module
  Given màn hình Dashboard phân tích của giảng viên
  When hiển thị khu vực biểu đồ phân bố điểm số và tiến độ theo module
  Then Frontend dựng sẵn khung giao diện trực quan (Skeleton/Chart canvas)
  And hiển thị nhãn chờ cấu hình dữ liệu chuỗi (Data series), sẵn sàng kết nối DTO chi tiết sau khi PO và Backend chốt cấu trúc bins phân bố

Scenario: Xử lý độc lập 3 trạng thái giao diện (Loading, Empty, Error)
  Given người dùng tương tác với trang Dashboard phân tích
  When hệ thống đang gọi API -> hiển thị hiệu ứng Loading Skeleton rõ ràng
  When API phản hồi thành công nhưng khóa học chưa có sinh viên -> hiển thị trạng thái Empty State "Khóa học chưa có dữ liệu học tập"
  When API gặp sự cố (mạng lỗi hoặc 500) -> hiển thị Error Banner thông báo lỗi kết nối, tuyệt đối không hiển thị lỗi API thành trạng thái rỗng
```

#### [DB-AUDIT-01] Thiết lập Bảng AnalyticsSnapshot & Hệ thống ghi Audit Log cho hành động nhạy cảm (SEC-08, FR-04)

- **Assignee:** Phạm Văn Tú

- **Nhiệm vụ phối hợp:** Quân (Backend) rà soát transaction và kết nối service; Tài (QA) kiểm thử preflight dữ liệu và quyền runtime.
- **Bàn giao nghiệm thu:** Quân tiếp nhận thực thi QA từ Tài ngày 07/11; code/schema/quyền của Sprint 6 đã đạt. Rollout môi trường chung tiếp tục ở #50 theo quyết định 08/11, giữ nguyên AC dưới đây.

- **User Story:** Là một Kỹ sư Cơ sở dữ liệu, tôi muốn viết migration nâng cấp cấu trúc cho 3 bảng đã có (`analytics_snapshots`, `audit_logs`, `watch_sessions`), để hỗ trợ lưu ảnh chụp định kỳ bất biến, ghi nhật ký kiểm toán an toàn và thu thập phiên xem video.

- **Acceptance Criteria:**

```gherkin
Scenario: Nâng cấp schema bảng analytics_snapshots đảm bảo tính bất biến
  Given 3 bảng analytics đã tồn tại từ migration 001
  When thực thi migration nâng cấp mới (sau migration 005)
  Then bổ sung cột created_at, ràng buộc CHECK (period_start < period_end)
  And cho phép metric_value có thể mang giá trị NULL (phục vụ trạng thái cold-start chưa có dữ liệu)
  And tạo ràng buộc UNIQUE (course_id, metric_type, period_start, period_end) để bảo đảm mỗi chỉ số chỉ có 1 ảnh chụp duy nhất trong một kỳ
  And khi khóa học bị xóa, dữ liệu snapshot tuân theo khóa ngoại ON DELETE CASCADE hiện có

Scenario: Quy tắc chụp ảnh số liệu định kỳ (AnalyticsSnapshot Lifecycle)
  Given hệ thống kích hoạt lệnh vận hành chụp ảnh số liệu thủ công
  When Backend thực thi tính toán và ghi nhận snapshot
  Then snapshot chụp toàn bộ trạng thái hiện tại (current-state) của khóa học tại đúng thời điểm thực thi lệnh
  And các trường "period_start" và "period_end" đóng vai trò là nhãn định danh chu kỳ ngày Việt Nam (Asia/Ho_Chi_Minh [start, end)), tuyệt đối không phải bộ lọc chỉ gom các hoạt động (activities) phát sinh trong kỳ và không hỗ trợ dựng lại quá khứ
  And toàn bộ các chỉ số của khóa học được ghi thành công trong một Database Transaction duy nhất (lỗi thì rollback toàn bộ)
  And bản ghi snapshot là bất biến (frozen) ngay sau lần ghi thành công đầu tiên; các lần chạy lại cùng kỳ giữ nguyên ID, giá trị và created_at
  And khi có hoạt động học tập mới phát sinh sau thời điểm chụp, snapshot cũ vẫn giữ nguyên (frozen); số liệu mới sẽ được phản ánh vào lần chụp của chu kỳ tiếp theo

Scenario: Nâng cấp và ghi nhật ký kiểm toán an toàn (AuditLog - SEC-08)
  Given các hành động nhạy cảm thực tế diễn ra (xóa khóa học, chuyển trạng thái draft <-> published)
  When Backend thực hiện mutation dữ liệu
  Then bản ghi audit_logs được tạo với: actor_id (lấy từ JWT xác thực), action, resource_type, resource_id (UUID không khóa ngoại để giữ lịch sử khi xóa course)
  And thao tác nghiệp vụ và ghi audit log phải nằm trong cùng một Transaction (nếu ghi audit lỗi thì rollback thao tác chính)
  And các thao tác retry cùng trạng thái (no-op) không sinh thêm log kiểm toán
  And tuyệt đối không ghi nhận mật khẩu, token, secret vào trường chi tiết của audit log
```

#### [PM-METRIC-01] Xây dựng logic tổng hợp số liệu (Metrics) cùng M2 & Đối chiếu tay trên 3 bộ dữ liệu khóa học mẫu

- **Assignee:** Trần Nguyễn Nhật Linh

- **Nhiệm vụ phối hợp:** Quân (Backend) nối truy vấn; Tú (Database) kiểm tra kiểu dữ liệu; Tài (QA) dùng làm baseline đối chứng test matrix.

- **User Story:** Là một Product Owner / Business Analyst, tôi muốn chuẩn hóa công thức tính toán các chỉ số phân tích và bàn giao 3 bộ dữ liệu mẫu có kết quả tính tay, để toàn đội ngũ kỹ thuật có căn cứ thống nhất triển khai Backend, Frontend và QA.

- **Acceptance Criteria:**

```gherkin
Scenario: Chuẩn hóa công thức các chỉ số lớp học (docs/analytics-metrics-spec.md)
  Given tài liệu đặc tả chỉ số được biên soạn
  When M5 định nghĩa các chỉ số phân tích cốt lõi của Sprint 6
  Then Completion Rate được tính bằng: (Số học viên hoàn thành mọi bài bắt buộc / Tổng số enrollment active + completed) * 100
    - Nếu khóa học chưa có sinh viên ghi danh -> trả về null
    - Nếu khóa học có sinh viên nhưng chưa có bài học bắt buộc nào -> trả về 0% (chưa ai thỏa mãn điều kiện hoàn thành)
  And Average Score và Pass Rate tính trên các cặp student-quiz đã nộp bài, sử dụng Best Score của mỗi cặp, đạt khi điểm thô >= 60 trước khi làm tròn
  And My Courses của sinh viên tiếp tục hiển thị điểm nộp gần nhất (latestScore) độc lập với thống kê lớp
  And 3 bộ dữ liệu mẫu tính tay (Cold-start, In-progress, Full benchmark) được hoàn thiện và commit vào /docs làm tiêu chuẩn bàn giao nghiệm thu

Scenario: Phân ranh giới và quy tắc tính Watch Time tối thiểu
  Given hệ thống triển khai pipeline thu thập thời gian xem video
  When tính toán chỉ số Watch Time trong Sprint 6
  Then chỉ tính trên các phiên (sessions) thực tế được ghi nhận qua pipeline mới, không suy diễn từ vị trí video (watchedSeconds/lastPosition) lịch sử
  And thời gian xem trong một phiên chỉ cộng thời lượng phát thực tế (ví dụ: chuỗi nhịp tim 10s -> 20s -> 30s trong cùng 1 session được tính là 30s của phiên đó; tổng Watch Time bằng tổng thời gian của các phiên hợp lệ cộng lại)
  And loại trừ hoàn toàn khoảng dừng pause, buffering và các khoảng tua nhảy seek
  And khóa học hoặc học viên chưa có phiên xem hợp lệ nào thì Watch Time trả về null
  And biểu đồ phân tích điểm rơi người xem (Drop-off point) chuyên sâu được khoanh vùng chuyển tiếp sang Sprint 7
```

#### [BE-SNAPSHOT-01] Triển khai API Tổng hợp Metrics & Hỗ trợ Chụp Snapshot Định kỳ

- **Assignee:** Nguyễn Minh Quân

- **Nhiệm vụ phối hợp:** An (Frontend) nhận DTO; Tú (Database) kết nối schema; Tài (QA) kiểm thử hồi quy chức năng và cơ chế retry (kiểm thử tải 1.000 users thuộc phạm vi Sprint 7).

- **User Story:** Là một Lập trình viên Backend, tôi muốn cung cấp API phân tích lớp học, script vận hành chụp snapshot định kỳ và endpoint thu thập nhịp tim xem video, để cung cấp dữ liệu số liệu chính xác cho hệ thống.

- **Acceptance Criteria:**

```gherkin
Scenario: Triển khai pipeline thu thập phiên xem video (WatchSession Ingestion)
  Given sinh viên đang trong phiên xem video bài giảng hợp lệ
  When Frontend gửi sự kiện bắt đầu xem (start) hoặc nhịp tim định kỳ (sample)
  Then Backend ghi nhận và cập nhật vào bảng watch_sessions: tính đúng thời gian xem thực tế, loại trừ khoảng pause và seek nhảy cóc
  And kiểm tra chặt chẽ quyền sở hữu enrollment của sinh viên trước khi ghi nhận

Scenario: Cung cấp API phân tích lớp học và lệnh vận hành Snapshot
  Given giảng viên gọi API lấy số liệu lớp học hoặc kỹ sư vận hành chạy lệnh chụp snapshot
  When hệ thống tính toán tổng hợp các chỉ số
  Then API trả về đúng các DTO đã chốt (Completion Rate, Average/Pass Rate trên best score, Watch Time thực tế)
  And lệnh chụp snapshot ghi nhận dữ liệu current-state theo chu kỳ ngày Việt Nam (Asia/Ho_Chi_Minh), bảo đảm tính idempotent khi chạy lại
  And các tiến trình tổng hợp số liệu và lệnh snapshot đảm bảo vượt qua 100% bộ kiểm thử hồi quy (regression test) chức năng trên CI tích hợp đúng SHA, không gây lỗi hay gián đoạn các luồng phát video, lưu tiến độ và làm quiz đã có
```

#### [QA-ANALYTICS-01] Thiết lập Ma trận Kiểm thử Sprint 6 & Đối chứng 3 Bộ Dữ liệu Mẫu

- **Assignee:** Nguyễn Minh Quân (tiếp nhận thực thi QA từ Nguyễn Hữu Tài ngày 07/11/2026; giữ nguyên nguồn ma trận và bằng chứng Tài đã bàn giao)

- **Nhiệm vụ phối hợp:** Sử dụng 3 bộ dữ liệu do Linh bàn giao; kiểm tra CI trên SHA tích hợp.

- **User Story:** Là một Kỹ sư QA, tôi muốn xây dựng ma trận kiểm thử đối chiếu 3 bộ dữ liệu mẫu và kiểm thử pipeline Watch Time mới, để bảo đảm tính chính xác của số liệu và không làm phát sinh lỗi hồi quy.

- **Acceptance Criteria:**

```gherkin
Scenario: Đối chứng số liệu với 3 bộ dữ liệu mẫu tính tay
  Given 3 bộ dữ liệu mẫu chuẩn (Cold-start, In-progress, Full benchmark) do M5 bàn giao
  When người phụ trách QA đối chiếu độc lập theo expected của M5 trên môi trường test cô lập
  Then số liệu tính toán từ API và giá trị lưu trong AnalyticsSnapshot khớp 100% với giá trị tính tay kỳ vọng tại cùng thời điểm capture dữ liệu
  And kiểm tra xác nhận tính bất biến: khi có hoạt động mới phát sinh sau thời điểm capture, API live thay đổi theo dữ liệu mới còn bản ghi snapshot đã chụp trước đó vẫn giữ nguyên (frozen)
  And kiểm tra chính xác các ca biên: lớp chưa có học viên (null), lớp chưa có bài bắt buộc (0%), sinh viên chỉ nộp 1 lần bị trượt

Scenario: Kiểm thử tự động Pipeline Watch Time và Audit Log
  Given các kịch bản tương tác video và hành động nhạy cảm
  When chạy kiểm thử tích hợp:
    - Kiểm tra Watch Time: gửi request out-of-order, tua nhảy cóc, ngắt kết nối retry -> xác nhận thời gian xem không bị cộng khống
    - Kiểm tra Audit Log: xóa khóa học, publish/unpublish -> xác nhận có log và rollback thành công khi ép lỗi audit
  Then toàn bộ các ca kiểm thử đạt yêu cầu và giữ vững kết quả regression test của Sprint 5 trên CI đúng SHA tích hợp
```

### SPRINT 7: Video Analytics nâng cao & At-risk flag

**Baseline:** main sau #148 `1fa32e5480174afbb6274cf430481dc2e242990b`. [Contract](sprint7-contract.md), [kế hoạch và phân công](sprint7-execution-plan.md), [matrix chưa chạy](sprint7-test-matrix.md). Đây là thiết kế Sprint 7 mới; giữ nguyên các nghiệm thu Sprint 5/6. Metadata issue/Project thực tế chỉ thay đổi khi người được giao cập nhật trên GitHub.

| Issue | Người thực hiện được phân công | Phạm vi/đầu ra | Dependency |
|---|---|---|---|
| #43 | Quân | Overview module/histogram, video/quiz APIs; OpenAPI và tests theo contract | Contract; expected độc lập của Linh trước nghiệm thu |
| #44 | Quân | Risk API theo luật, filter/summary/toggle và tests | Contract §6; risk expected |
| #14 | An | UI-08 Analytics + UI-10 Responsive; mock rồi API thật | #43 cho tích hợp; mock làm ngay |
| #15 | An | UI Cảnh báo học viên, reasons/filter/trạng thái | #44 cho tích hợp; mock làm ngay |
| #45 | Tú | Ma trận SEC-01–08, probes, report/finding; Quân/An hỗ trợ phân hệ | APIs mới để kiểm actual; checklist làm ngay |
| #46 | Tú | k6 baseline 100/tải 1000, report theo endpoint và invariants | Revision tích hợp để đo; harness/data làm ngay |
| #47 | Quân điều phối | Linh expected, An browser/E2E, Tú DB/quyền; map đủ AC-01–11 | Actual implementation + regression/compose evidence |
| #48 | Linh | Glossary/spec/AC + bốn bộ tính tay + đối chiếu actual | Expected làm ngay; nghiệm thu sau API/UI |

Tài chưa thể tiếp tục, không được giao đầu vào chặn Sprint 7. Effort, mốc D0–D6, review, AC từng gói và quy tắc Closes/Refs xem kế hoạch; không hạ target NFR để ghi PASS. #50/#51 tiếp tục riêng cho môi trường triển khai.

#### [FE-ANALYTICS-02] Hoàn thiện Instructor Analytics Dashboard & Responsive (UI-10)

- **Assignee:** Lê Nguyễn Vạn An (M1)

- **Nhiệm vụ phối hợp:** Quân (Backend) cung cấp API DTO thật; Linh (PO) đối chiếu nhãn và expected.

- **User Story:** Là một Giảng viên (`instructor`), tôi muốn xem các biểu đồ trực quan về tiến độ theo module, phổ điểm quiz, bảng thống kê video/quiz và biểu đồ vị trí xem video trên giao diện chuẩn responsive, để nắm bắt toàn diện tình hình học tập của lớp học trên mọi thiết bị.

- **Acceptance Criteria:**

```gherkin
Scenario: Hiển thị Biểu đồ Tiến độ Module và Phổ điểm thi (Module Completion & Score Histogram)
  Given giảng viên truy cập trang Instructor Analytics Dashboard (UI-08)
  When dữ liệu tải thành công từ "GET /api/v1/courses/{courseId}/analytics/overview"
  Then hiển thị biểu đồ cột thể hiện tỷ lệ hoàn thành từng module (sắp xếp theo orderIndex ASC, id ASC)
  And hiển thị biểu đồ phổ điểm (Score Histogram) chia thành đúng 5 bins cố định: [0,20), [20,40), [40,60), [60,80), [80,100]
  And tổng số mẫu trong biểu đồ phổ điểm bằng đúng số cặp học viên/quiz đã nộp bài (sampleCount)
  And nếu khóa học chưa có bài nộp nào, hiển thị nhãn "Chưa có bài nộp" mà không bị lỗi giao diện

Scenario: Hiển thị Bảng Video Analytics kèm Biểu đồ Vị trí xem và Bảng Quiz Analytics
  Given dữ liệu tải từ "GET /api/v1/courses/{courseId}/analytics/videos" và "GET /api/v1/courses/{courseId}/analytics/quizzes"
  When giảng viên xem khu vực phân tích Video và Quiz
  Then hiển thị bảng video kèm số phiên mẫu, tỷ lệ phiên đạt 90%, tổng thời gian xem và biểu đồ 10 bins vị trí tối đa [0,10) ... [90,100]
  And hiển thị nhãn "Điểm rơi ước tính theo vị trí tối đa" kèm tooltip giải thích rõ số liệu có thể chịu ảnh hưởng do tua/seek
  And hiển thị bảng quiz kèm số học viên tham gia, số lượt nộp, điểm trung bình, tỷ lệ đạt và câu hỏi khó nhất (hardestQuestion)
  And các bảng hỗ trợ phân trang (mặc định limit = 20) với dữ liệu hàng ổn định

Scenario: Đảm bảo khả năng tương thích Responsive trên 3 kích thước màn hình (UI-10)
  Given giao diện Analytics Dashboard trên các thiết bị khác nhau
  When kiểm tra hiển thị tại độ phân giải Desktop (1440px), Tablet (768px) và Mobile (375px)
  Then toàn bộ trang web không bị tràn ngang (no horizontal page scroll), các bảng số liệu có vùng cuộn ngang riêng biệt
  And mỗi panel dữ liệu có trạng thái Loading, Empty và Error/Retry độc lập; lỗi của một panel không làm vỡ các panel còn lại
```

#### [FE-AI-01] Xây dựng UI cho tính năng Advanced Scope đã chọn

- **Assignee:** Lê Nguyễn Vạn An (M1)

- **Nhiệm vụ phối hợp:** Quân (Backend) cung cấp API DTO; Linh (PO) kiểm tra nhãn hiển thị và mã lý do tiếng Việt.

- **User Story:** Là một Giảng viên hoặc Quản trị viên, tôi muốn có bảng điều khiển riêng hiển thị danh sách học viên có nguy cơ bỏ cuộc kèm bộ lọc và nguyên nhân chi tiết, để kịp thời đưa ra biện pháp hỗ trợ học vụ phù hợp.

- **Acceptance Criteria:**

```gherkin
Scenario: Hiển thị Bảng Cảnh báo học viên và Thẻ thống kê tổng quan (Summary)
  Given người dùng có quyền Giảng viên chủ sở hữu hoặc Quản trị viên
  When truy cập tab hoặc khu vực "Cảnh báo học viên" và API "GET /api/v1/courses/{courseId}/risk-students" phản hồi thành công
  Then hiển thị khối thẻ tổng kết (Summary) chứa: Tổng học viên đang học (activeStudents), Số lượng Nguy cơ cao (highRisk), Nguy cơ trung bình (moderateRisk), Chưa có cảnh báo (onTrack)
  And tổng số lượng 3 mức cảnh báo phải bằng đúng tổng số học viên đang học (activeStudents)
  And hiển thị bảng danh sách học viên kèm badge mức độ cảnh báo, số ngày không học video, điểm quiz trung bình, tiến độ khóa học và lý do vi phạm chi tiết bằng tiếng Việt

Scenario: Lọc danh sách học viên theo mức độ nguy cơ
  Given bảng danh sách cảnh báo học viên đang hiển thị
  When người dùng chọn bộ lọc mức độ: "ALL", "HIGH_RISK", "MODERATE_RISK", hoặc "ON_TRACK"
  Then danh sách học viên tự động lọc và cập nhật phân trang tương ứng
  And khối thẻ tổng kết (Summary) ở đầu trang vẫn giữ nguyên số liệu toàn cohort, không bị thay đổi theo bộ lọc hoặc trang hiện tại

Scenario: Xử lý trạng thái khi phân hệ Nâng cao bị tắt qua cấu hình
  Given tính năng Analytics nâng cao bị tắt bởi hệ thống (ADVANCED_ANALYTICS_ENABLED = false)
  When người dùng truy cập trang Cảnh báo học viên và nhận mã HTTP 503 ADVANCED_ANALYTICS_DISABLED
  Then giao diện hiển thị thông báo "Tính năng cảnh báo học viên hiện đang tạm tắt để bảo trì"
  And toàn bộ các chức năng học tập, xem video, làm quiz và Dashboard cơ bản của LMS vẫn hoạt động bình thường
```

#### [BE-ANALYTICS-01] Triển khai API Analytics nâng cao (mục 14.2)

- **Assignee:** Nguyễn Minh Quân (M2)

- **Nhiệm vụ phối hợp:** Tú (Database) rà soát truy vấn và index; Linh (PO) đối chiếu công thức và dữ liệu mẫu.

- **User Story:** Là một Lập trình viên Backend, tôi muốn xây dựng 3 endpoint tổng hợp số liệu chuyên sâu về tiến độ module, phổ điểm, thống kê video và bài thi quiz, để cung cấp dữ liệu số học chính xác và tối ưu cho giao diện Dashboard giảng viên.

- **Acceptance Criteria:**

```gherkin
Scenario: Cung cấp API Tổng quan lớp học (GET /api/v1/courses/{courseId}/analytics/overview)
  Given giảng viên sở hữu khóa học hoặc quản trị viên gửi yêu cầu hợp lệ
  When Backend thực thi truy vấn trong transaction READ ONLY REPEATABLE READ với cùng một thời điểm instant
  Then trả về mã HTTP 200 kèm danh sách "modules" được sắp xếp theo orderIndex ASC, id ASC
  And mỗi module thể hiện: requiredLessons, completedStudents, eligibleStudents (active + completed) và completionRate
  And nếu module có requiredLessons = 0 thì completedStudents = 0 và completionRate = null
  And nếu module có requiredLessons > 0 nhưng eligibleStudents = 0 thì completionRate = null
  And các trường hợp còn lại tính completionRate = (completedStudents / eligibleStudents) * 100
  And trả về "scoreHistogram" với basis = BEST_STORED_STUDENT_QUIZ_PAIR gồm 5 bins cố định: [0,20), [20,40), [40,60), [60,80), [80,100] dựa trên điểm cao nhất đã lưu của từng cặp student-quiz đã nộp bài
  And nếu khóa học chưa có bài nộp nào thì sampleCount = 0 và toàn bộ 5 bins đều có count = 0

Scenario: Cung cấp API Phân tích Video (GET /api/v1/courses/{courseId}/analytics/videos)
  Given client gửi yêu cầu phân trang hợp lệ (page, limit)
  When Backend tổng hợp dữ liệu video của các học viên eligible (active + completed)
  Then "totalWatchTime" được tính bằng tổng counter hợp lệ của mọi eligible session (bao gồm cả counter = 0); nếu chưa có phiên nào có counter hợp lệ thì trả về null
  And tập "positionSampleSessions" được lọc riêng biệt: bắt buộc có tracking_started_at khác null, session_watch_seconds > 0 và max_position hợp lệ trong khoảng [0, duration]
  And các session eligible còn lại không đủ điều kiện trên được đưa vào "excludedPositionSessions" để giải thích telemetry, không tính vào mẫu số của completion và drop-off
  And "videoCompletionRate" tính bằng (số position sample có max_position * 10 >= duration * 9) / positionSampleSessions * 100 (mẫu số = 0 trả về null)
  And "positionBins" trả về đủ 10 bins phân bố vị trí tối đa [0,10) ... [90,100], trong đó mỗi giá trị count đại diện cho số position sample nằm trong bin (không suy diễn là số lượng dừng hay thoát xem thực tế)
  And "dropOffProxy" xác định bin có count lớn nhất trong 9 bins dưới 90%; nếu đồng hạng (tie) thì chọn bin xuất hiện sớm hơn; "shareOfSample" tính trên mẫu số toàn bộ positionSampleSessions (trả về null nếu không có mẫu dưới 90%)

Scenario: Cung cấp API Phân tích Quiz (GET /api/v1/courses/{courseId}/analytics/quizzes)
  Given client gửi yêu cầu phân trang hợp lệ
  When Backend tổng hợp dữ liệu bài kiểm tra của khóa học
  Then tiêu đề bài thi (title) trong response bắt buộc lấy từ tiêu đề bài học (lessons.title) theo đúng thiết kế contract (mặc dù bảng quizzes trong DB schema có cột title)
  And trả về danh sách quiz kèm: attemptedStudents, submittedStudents, attemptRate, averageScore (AVG best stored score), passRate (tính trên điểm thô trước làm tròn >= 60%)
  And trả về hardestQuestion (câu hỏi có Question Success Rate thấp nhất tính trên toàn bộ các lượt nộp submitted; câu hỏi thiếu đáp án tính không đúng, không bị loại khỏi mẫu số)
  And response tuyệt đối không làm lộ đáp án đúng (isCorrect) hay bài làm cụ thể của học viên
  And nếu gặp bài nộp trạng thái submitted nhưng score IS NULL trong phạm vi tính điểm, hệ thống coi đây là vi phạm bất thường dữ liệu và trả về HTTP 500 với mã lỗi "INTERNAL_ERROR" (không ép về 0, không tự sửa DB)

Scenario: Kiểm soát phân quyền RBAC, Thứ tự kiểm tra và Feature Flag
  Given request gọi tới một trong 3 endpoint Analytics nâng cao
  When người gọi chưa xác thực hoặc token hết hạn -> trả về HTTP 401 Unauthorized
  When người gọi là sinh viên hoặc giảng viên không sở hữu khóa học -> trả về HTTP 403 Forbidden
  When người gọi đã vượt qua xác thực và quyền sở hữu hợp lệ nhưng biến môi trường ADVANCED_ANALYTICS_ENABLED = false -> trả về HTTP 503 ADVANCED_ANALYTICS_DISABLED
  When hệ thống phát sinh sự cố máy chủ -> trả về HTTP 500 với mã lỗi chuẩn "INTERNAL_ERROR" theo cấu trúc {code, message, requestId}
```

#### [BE-AI-01] Hỗ trợ M5 xử lý event thu thập & hỗ trợ xây API risk-students cho Advanced Scope

- **Assignee:** Nguyễn Minh Quân (M2)

- **Nhiệm vụ phối hợp:** Tú (Database) rà soát quyền; Linh (PO) đối chiếu quy tắc và ca biên.

- **User Story:** Là một Lập trình viên Backend, tôi muốn xây dựng API tự động đánh giá và gắn nhãn mức độ nguy cơ bỏ cuộc của học viên theo luật Heuristic tường minh, để hỗ trợ giảng viên theo dõi sát sao tình hình lớp học.

- **Acceptance Criteria:**

```gherkin
Scenario: Đánh giá và phân loại chính xác mức độ nguy cơ học viên
  Given khóa học có các học viên ghi danh với trạng thái enrollment = "active" (loại trừ dropped và completed)
  When Backend đánh giá theo thời điểm asOf của server:
    - Tiêu chí 1: lastActivityAt < (asOf - 7*24h) tính trên mốc cập nhật tiến độ video gần nhất -> inactive = true
    - Tiêu chí 2: averageQuizScore < 50.0 tính trên điểm lưu cao nhất (best stored score) của các quiz đã nộp -> lowScore = true
  Then phân loại chính xác:
    - HIGH_RISK: thỏa mãn đồng thời cả inactive VÀ lowScore
    - MODERATE_RISK: chỉ vi phạm một trong hai điều kiện inactive HOẶC lowScore
    - ON_TRACK: không vi phạm điều kiện nào (hoặc đang trong thời gian ân hạn)
  And danh sách trả về được sắp xếp ưu tiên: HIGH_RISK -> MODERATE_RISK -> ON_TRACK, sau đó đến lastActivityAt ASC, studentId ASC

Scenario: Áp dụng quy tắc Ân hạn 7 ngày đầu và Xử lý thiếu điểm Quiz
  Given học viên có ngày ghi danh enrolledAt >= (asOf - 7*24h) (đăng ký trong vòng 7 ngày gần nhất)
  When hệ thống đánh giá nguy cơ
  Then mặc định xếp loại ON_TRACK (grace = true) và gắn mã lý do "NEW_ENROLLMENT_GRACE_PERIOD" (không hiển thị các vi phạm bị ghi đè)
  And học viên chưa từng nộp bài quiz nào thì averageQuizScore = null, lowScore = false và gắn lý do "NO_QUIZ_SUBMISSION" (không tự coi là 0 điểm)

Scenario: Phân trang và Tính toán Summary toàn cohort
  Given client gọi API với tham số phân trang (page, limit) và bộ lọc (riskLevel)
  When Backend thực thi truy vấn
  Then object "summary" (activeStudents, highRisk, moderateRisk, onTrack) được tính toán trên TOÀN BỘ học viên active của khóa học trước khi phân trang hoặc lọc
  And trường "total" phản ánh đúng số lượng bản ghi sau khi lọc theo riskLevel nhưng trước khi phân trang limit
```

#### [SEC-ALL-01] Rà soát và kiểm thử toàn bộ 8 chuẩn bảo mật (SEC-01 -> SEC-08), chống truy cập trái phép chéo sinh viên

- **Assignee:** Phạm Văn Tú (M3)

- **User Story:** Là một Kỹ sư Bảo mật & Dữ liệu, tôi muốn kiểm thử và lập báo cáo rà soát 8 chuẩn bảo mật (SEC-01 đến SEC-08) trên toàn bộ hệ thống (đặc biệt là 4 endpoint Analytics mới), để đảm bảo an toàn thông tin, quyền sở hữu dữ liệu và ngăn chặn rò rỉ đề thi/bí mật.

- **Acceptance Criteria:**

```gherkin
Scenario: Kiểm thử Kiểm soát Truy cập Đối tượng và Phân quyền chéo (SEC-02, SEC-03, SEC-04)
  Given các endpoint Analytics nâng cao và Cảnh báo học viên mới được bổ sung
  When thực thi các ca kiểm thử bảo mật tự động:
    - Guest hoặc token JWT hết hạn/không hợp lệ -> nhận mã lỗi HTTP 401 Unauthorized
    - Sinh viên cố tình gọi các endpoint Analytics/Risk của giảng viên -> nhận mã lỗi HTTP 403 Forbidden
    - Giảng viên A cố tình truy vấn dữ liệu phân tích khóa học của Giảng viên B -> nhận mã lỗi HTTP 403 Forbidden
    - Giảng viên chủ sở hữu khóa học hoặc Quản trị viên (Admin) hợp lệ gọi API -> nhận mã phản hồi HTTP 200 OK
  Then các request trái quyền bị chặn chính xác ở tầng Backend; owner/admin hợp lệ truy cập thành công
  And khi ADVANCED_ANALYTICS_ENABLED = false, mã lỗi HTTP 503 ADVANCED_ANALYTICS_DISABLED chỉ được trả về sau khi đã xác thực danh tính và kiểm tra quyền sở hữu thành công (guest vẫn nhận 401, truy cập chéo vẫn nhận 403)

Scenario: Kiểm thử An toàn Dữ liệu, Chống SQL Injection và Bảo vệ Bí mật (SEC-05, SEC-06, SEC-07, SEC-08)
  Given toàn bộ hệ thống API của LMS
  When kiểm tra mã nguồn và gửi request chứa ký tự dị thường (SQL Injection payloads, UUID sai định dạng)
  Then hệ thống từ chối qua tham số hóa truy vấn (Parameterized queries), trả về mã lỗi HTTP 400 và không làm lộ cấu trúc SQL/stack trace
  And dữ liệu phản hồi Analytics tuyệt đối không chứa đáp án đúng (isCorrect) hay thông tin mật khẩu/token của học viên
  And các thao tác nhạy cảm (xóa khóa học, publish/unpublish) ghi nhận đầy đủ Audit Log an toàn trong cùng một database transaction
  And lập tài liệu báo cáo nghiệm thu bảo mật chính thức tại "docs/sprint7-security-review.md"
```

#### [QA-LOAD-01] Thực hiện Load Test 1.000 users đồng thời (NFR-05)

- **Assignee:** Phạm Văn Tú (M3) chủ trì chạy và lập report (Quân hỗ trợ account/flow, An hỗ trợ thứ tự request)

- **User Story:** Là một Kỹ sư QA & Vận hành, tôi muốn thực hiện kiểm thử tải bằng công cụ k6 mô phỏng 1.000 người dùng ảo đồng thời trên môi trường test cô lập, để đo lường mức độ suy giảm hiệu năng và xác nhận kiến trúc đáp ứng yêu cầu NFR-05.

- **Acceptance Criteria:**

```gherkin
Scenario: Thực thi Kiểm thử Tải Baseline 100 VUs và Load 1.000 VUs trên k6
  Given môi trường thử nghiệm cô lập và bộ dữ liệu seed cố định (1.000 tài khoản duy nhất, 100 khóa học có dữ liệu progress/quiz phân bố)
  When thực thi 3 cặp phép đo độc lập (mỗi run gồm: 60s warmup, 5 phút steady state, 30s cooldown):
    - Baseline: 100 VUs (90 student, 10 instructor) với think-time 3s
    - Load: 1.000 VUs (900 student, 100 instructor) với think-time 3s mô phỏng luồng đọc/ghi thực tế
  Then các tiêu chí kỹ thuật bắt buộc phải được đánh giá riêng trong cửa sổ steady state (5 phút) của từng run hợp lệ:
    - Tỷ lệ lỗi yêu cầu (Request Failures) đạt < 1%
    - Tỷ lệ kiểm tra phản hồi hợp lệ (Response Checks) đạt >= 99%
    - Ghi nhận đầy đủ sampleCount và phân vị P95 cho từng endpoint mục tiêu và toàn bộ workload
  And nếu máy phát tải (generator) thiếu tài nguyên hoặc không duy trì được số lượng VU yêu cầu thì run đó bị coi là INVALID, không được dùng để kết luận sản phẩm PASS hay FAIL

Scenario: Đánh giá Tiêu chuẩn Suy giảm Hiệu năng theo NFR-05
  Given kết quả đo lường trung vị P95 (Median P95) từ 3 cặp run hợp lệ
  When tính toán tỷ lệ suy giảm hiệu năng theo công thức: ((P95_1000 / P95_100) - 1) * 100%
  Then mức suy giảm hiệu năng của toàn bộ workload và từng endpoint mục tiêu phải đạt strictly < 20% so với baseline 100 VUs
  And workload 1.000 VUs có think-time 3s không đồng nhất với 1.000 request đồng thời và không dùng để thay thế phép đo NFR-01 (NFR-01 thuộc phạm vi Sprint 8)
  And lập báo cáo kiểm thử tải chi tiết tại "docs/sprint7-load-test-report.md" kèm raw JSON summary, thông số phần cứng và command đã che thông tin nhạy cảm
```

#### [QA-AC-01] Test toàn bộ Acceptance Criteria (AC-01 -> AC-11) & Kiểm thử 3 kịch bản E2E toàn hệ thống

- **Assignee:** Nguyễn Minh Quân (M2) điều phối (Linh expected, An browser/E2E, Tú DB/security)

- **User Story:** Là một Kỹ sư QA Điều phối, tôi muốn xây dựng ma trận kiểm thử toàn diện đối chiếu 11 Tiêu chí Chấp nhận hệ thống và 3 kịch bản End-to-End lớn, để xác nhận toàn bộ hệ thống EduTrack LMS sẵn sàng cho việc đóng gói phát hành.

- **Acceptance Criteria:**

```gherkin
Scenario: Kiểm chứng 3 Kịch bản End-to-End (E2E) lớn toàn hệ thống
  Given hệ thống được triển khai tích hợp đầy đủ
  When thực thi lần lượt 3 kịch bản:
    - Kịch bản 1: Instructor tạo/publish khóa học -> Student tìm kiếm, enroll, xem video, resume và lưu tiến độ
    - Kịch bản 2: Student làm quiz, nộp bài, nhận điểm tức thì, xem lịch sử -> cập nhật tiến độ toàn khóa và bảng phân tích lớp
    - Kịch bản 3: Hai instructor sở hữu 2 khóa học khác nhau kiểm tra phân quyền độc lập, admin giám sát toàn quyền và kiểm tra việc tắt/bật Feature Flag không phá vỡ luồng học tập lõi
  Then toàn bộ 3 kịch bản E2E đều pass thông suốt không phát sinh lỗi

Scenario: Nghiệm thu Toàn diện Ma trận AC-01 đến AC-11 và Bằng chứng Triển khai (AC-11)
  Given ma trận kiểm thử hệ thống tại "docs/sprint7-test-matrix.md"
  When đối chiếu bằng chứng kiểm thử thực tế với 11 Tiêu chí Chấp nhận (AC-01 đến AC-11)
  Then 100% tiêu chí từ AC-01 đến AC-10 đều có bằng chứng pass và liên kết PR/run CI xác thực
  And tiêu chí AC-11 được nghiệm thu khi chứng minh được luồng người dùng thực tế chạy thông suốt qua một trong hai lựa chọn:
    - Chạy ứng dụng qua URL public hoạt động ổn định
    - HOẶC chạy thành công toàn bộ hệ thống bằng một lệnh "docker-compose up" duy nhất trên môi trường test
  And nếu chưa có môi trường hoặc chưa có bằng chứng luồng chạy thực tế, tiêu chí AC-11 bắt buộc giữ trạng thái Pending (không dùng CI build/unit tests để thay thế bằng chứng deployment)
  And việc chuẩn bị rollout môi trường chung (#50) không phải là điều kiện tiên quyết để bắt đầu triển khai Backend Sprint 7
  And duy trì tỷ lệ bao phủ mã nguồn nghiệp vụ lõi (Code Coverage) đạt >= 60% và toàn bộ bài test hồi quy (Regression) pass trên CI
```

#### [PM-DROPOFF-01] Nghiệm thu phân tích điểm rơi (Drop-off point) & Viết tài liệu giải nghĩa các chỉ số Analytics

- **Assignee:** Trần Nguyễn Nhật Linh (M5)

- **User Story:** Là một Product Owner / Business Analyst, tôi muốn xây dựng 4 bộ dữ liệu mẫu tính tay chuẩn xác (Ground Truth), đồng bộ hóa các tài liệu đặc tả cũ và lập bảng giải nghĩa số liệu, để toàn đội ngũ có căn cứ đối chiếu kiểm thử độc lập và phục vụ buổi bảo vệ đồ án.

- **Acceptance Criteria:**

```gherkin
Scenario: Xây dựng và Bàn giao 4 Bộ Dữ liệu Mẫu tính tay chuẩn (docs/sprint7-ground-truth.md)
  Given tài liệu dữ liệu mẫu kiểm chứng Sprint 7
  When Linh thiết lập và tính tay kết quả kỳ vọng cho 4 kịch bản độc lập:
    - Bộ S7-A (Empty/Cold-start): Không enrollment, không submission, không session video (counts = 0, rates = null, bins đầy đủ)
    - Bộ S7-B (Boundaries): Bao phủ đầy đủ các mốc điểm biên [0,20), [20,40), [40,60), [60,80), [80,100], ca điểm thô 59.995%, module rỗng/bắt buộc
    - Bộ S7-C (Video/Quiz Analytics): Dữ liệu phiên xem video xác định Drop-off Proxy, tỷ lệ video completion và bài quiz xác định câu hỏi khó nhất (hardestQuestion)
    - Bộ S7-D (At-risk): Ma trận học viên tại mốc asOf UTC cố định kiểm chứng luật ân hạn 7 ngày, điểm trung bình biên 49.995% và phân loại 3 mức nguy cơ
  Then toàn bộ bảng tính tay kỳ vọng được bàn giao độc lập làm căn cứ đối chứng cho Backend, Frontend và QA

Scenario: Đồng bộ hóa các Tài liệu Đặc tả cũ và Lập Từ điển Giải nghĩa Nghiệp vụ
  Given các tài liệu "at-risk-rules.md", "analytics-events.md", "analytics-metrics-spec.md" đã ban hành từ các sprint trước
  When Linh cập nhật các tài liệu này bám sát Hợp đồng thiết kế Sprint 7 (sprint7-contract.md)
  Then làm rõ khái niệm Drop-off Proxy dựa trên vị trí tối đa (không khẳng định là điểm thoát thật), làm rõ nguồn tính Best Stored Score và Raw Pass Rate
  And hoàn thiện tài liệu thuật ngữ giải nghĩa (Glossary & Metric Explanation) sẵn sàng phục vụ kịch bản demo và bảo vệ đồ án
```

### SPRINT 8: Testing, Triển khai & Báo cáo bảo vệ

#### [FE-POLISH-01] Fix bug UI từ QA, tối ưu bundle size, hỗ trợ demo & luồng đăng ký <= 3 click

#### [BE-PERF-01] Tối ưu hiệu năng Backend đạt P95 < 500ms (NFR-01) & Rà soát tính khớp lệnh bảng API 12.1

#### [DB-BACKUP-01] Xây dựng kịch bản Backup/Restore CSDL & Hỗ trợ cấu hình CSDL môi trường triển khai thực tế

#### [QA-DEPLOY-01] Hoàn thiện Pipeline tự động triển khai (Deploy), nghiệm thu toàn bộ 11 AC và lập Test Report cuối kỳ

#### [PM-REPORT-01] Tổng hợp Báo cáo đồ án cuối kỳ, Slide thuyết trình, Kịch bản Demo & Biểu mẫu đánh giá chéo (Peer Review)
