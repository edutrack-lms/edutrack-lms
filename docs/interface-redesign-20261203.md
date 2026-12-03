# EduTrack — bản xem trước giao diện StudyMate / Glass

Ngày bàn giao: **03/12/2026**. Nhánh: `codex/edutrack-study-glass-20261203`. Giao diện được phát triển trên nhánh này; release triển khai được quản lý riêng, không tự thay bằng việc tích hợp source.

## Mở bản chạy

- **Giao diện mới:** <http://127.0.0.1:5182/> — server local đã mở.
- **Bản release giữ nguyên để đối chiếu:** <http://127.0.0.1:5174/courses>.
- **Tham chiếu đã khảo sát:** <http://localhost:8080/> — StudyMate.
- **Ảnh toàn trang mới:** [home-full-1440.jpg](evidence/interface-redesign-20261203/home-full-1440.jpg).

Nếu đã dừng server, tại thư mục repository chạy:

```bash
bash scripts/run-interface-preview.sh
```

Script dùng dependency frontend hiện có, bind `127.0.0.1:5182`, bật proxy phát triển `/api` tới release local `5174`. Không thay API URL của bản production. Ở checkout mới, cài dependency bằng `npm ci` trong `frontend/` trước khi chạy. Bản API/release local cần đang hoạt động.

Preview dùng API và dữ liệu local thật. Các hành động đăng ký tài khoản/ghi danh/nộp bài vẫn có hiệu lực nghiệp vụ; trong lượt QA này chỉ đăng nhập và điều hướng đọc dữ liệu, không tạo enroll/attempt/submission trên DB demo. Dùng các tài khoản demo đã có, mật khẩu bàn giao riêng. Không có mật khẩu/token/config private trong gói giao diện hoặc ảnh bàn giao.

## Khảo sát trước khi sửa

| Hạng mục | Hiện trạng và cách xử lý |
|---|---|
| Công nghệ | React 19, TypeScript, Vite, Tailwind CSS 3; tiếp tục dùng stack này |
| Thành phần nền | Button/Input/Card/Dialog dựa trên các thành phần hiện có, Radix Dialog/Slot, lucide-react |
| Form | React Hook Form + Zod; giữ tên trường, validation và payload login/register |
| Dữ liệu/quyền | Axios API client + Zustand auth; giữ token, role và các cổng quyền backend |
| Biểu đồ | Chart.js, bảng chữ tương đương, null/zero và các trạng thái lỗi có sẵn; chỉ đổi palette |
| Vai trò | Guest; Student: My Courses/video/quiz; Instructor: thống kê/biên soạn; Admin: thống kê |
| Điều hướng gốc | `/` trước đây chuyển thẳng Catalog; nay là landing page thật; `/courses` giữ vai trò thư viện |
| Tìm kiếm/lọc | Tìm tên trong trang hiện tại; category/pagination dùng endpoint và params cũ. Giới hạn tìm theo trang được ghi rõ trên UI |
| Upload/biên soạn | Một số nút thêm module/bài hoặc chọn video của form cũ chưa có handler; hiển thị disabled thay vì để affordance không có tác dụng |
| Theme/ngôn ngữ | Giao diện gốc chưa có công tắc theme hoặc i18n; giữ hook token `.dark`, chưa thêm công tắc hoặc nhận đã nghiệm thu dark toàn website. HTML đặt `lang="vi"` |
| Hồ sơ/reset mật khẩu | Không có route hồ sơ hay luồng reset thực trong frontend gốc; không tự thêm endpoint/nghiệp vụ. Link Quên mật khẩu cũ vẫn là giới hạn cần triển khai riêng |

Không sửa file backend, schema/migration, grading, watch tracking, cách tính Analytics, phân quyền API hoặc dữ liệu đã lưu. Không thay thông số NFR hay nhận số đo hiệu năng mới từ việc đổi giao diện.

## Hệ thiết kế

Biến dùng chung nằm tại `frontend/src/index.css`: màu chữ `#183E32`, xanh nhấn `#176B55`, chữ phụ `#516A60`, nền `#F5F5EF`, xanh rừng `#102C23`; glass fill/border/blur/shadow; header height/offset; content width/gutter; bán kính và thời gian chuyển động.

- Inter variable hỗ trợ tiếng Việt, phục vụ local, `font-display: swap`, có fallback hệ thống và giấy phép OFL.
- Header/khu giới thiệu/sidebar/form/filter/dialog dùng kính mờ. Bảng và nội dung dài có nền đục hơn để giữ khả năng đọc.
- Ảnh lớn kết hợp đoạn giới thiệu, danh sách bước học, nhóm lĩnh vực, thư viện, FAQ và footer; không thêm review giả, thành tích giả hoặc số người học không có nguồn.
- Tổng khóa trên trang chủ lấy từ `GET /courses`; số liệu Dashboard giữ nguyên API và phạm vi dữ liệu gốc.
- Header đo chiều cao hàng điều hướng bằng ResizeObserver. Sticky sidebar lấy offset từ biến này, có chiều cao giới hạn và overflow riêng.
- Menu mobile là nút thật có trạng thái expanded; Enter/Escape/Tab thao tác được. Có skip link, focus visible và hỗ trợ `prefers-reduced-motion`.
- Ảnh có kích thước/tỷ lệ cố định; hero ưu tiên tải, các ảnh phía dưới tải lazy. Không tải ảnh hoặc font từ dịch vụ bên ngoài khi xem trang.
- Giữ ảnh đã lưu trong dữ liệu khóa nếu có; nếu thiếu thì dùng ảnh local theo chủ đề. SVG cũ với palette trầm là fallback khi ảnh lỗi.

## Các màn hình được triển khai

| Màn | Thay đổi |
|---|---|
| Trang chủ | Hero có ảnh thật và kính xanh; CTA; số khóa từ API; nhóm lĩnh vực; khóa nổi bật; quy trình học; giới thiệu số liệu; FAQ; footer |
| Catalog | Tiêu đề/phân cấp mới, kính sáng cho toolbar, ảnh riêng theo nội dung, thẻ gọn, nhãn tìm kiếm/lọc/phân trang rõ |
| Chi tiết/học | Bìa ảnh, đường dẫn thư viện, nội dung chính và syllabus sticky; video/quiz và logic ghi danh giữ nguyên |
| Login/Register | Khung ảnh học tập, kính tối trên ảnh, form sáng dễ đọc; lỗi liên kết với trường bằng aria-describedby/aria-invalid; h1 rõ |
| Student | Shell chung, điều hướng cá nhân, bảng My Courses trong vùng cuộn riêng; tránh link lồng button |
| Instructor/Admin | Shell/Sidebar/KPI/bảng/chart dùng cùng palette; nhãn và số liệu cũ được giữ, trạng thái selected đúng route |
| Khóa giảng dạy | Thay trang giữ chỗ bằng danh sách khóa đã xuất bản thuộc giảng viên, đọc đủ các trang API; dẫn tới nội dung/biên soạn hiện có |
| Biên soạn | Cấu trúc module/bài là nút có expanded/pressed; form có nhãn; các nút icon trong QuizEditor có tên; responsive cho nhóm radio/input |
| Quiz | Giữ payload/chấm điểm/attempt/reveal; nhóm nút nộp/kết quả tự xuống dòng, tiêu đề câu hỏi không làm tràn mobile, lịch sử cuộn trong vùng riêng |
| 403/404 | Trang trạng thái theo hệ thiết kế, có lối quay về thư viện; 403 vẫn do role guard quyết định |

## Kiểm tra và bằng chứng

Log lượt preview ban đầu (85 tests): [build.log](evidence/interface-redesign-20261203/build.log), [lint.log](evidence/interface-redesign-20261203/lint.log). Quan sát browser: [responsive-checks.json](evidence/interface-redesign-20261203/responsive-checks.json).

- Lượt preview ban đầu `npm run build`: **85/85 frontend tests**, TypeScript và Vite production build. Không bỏ hoặc thu hẹp assertion cũ; ba test files chỉ bổ sung mock Router cho các dependency UI mới.
- `npm run lint`: không có lỗi chặn; còn các warning effects/Fast Refresh tại các vị trí nền của dự án, ghi trong log.
- Home, Catalog, Course, Instructor, Login và Register: kiểm các độ rộng **360, 390, 768, 834, 991, 1024, 1440px**; tablet dùng chiều cao **600px**. Bản ghi nêu viewport thực tế, không suy từ tên file.
- Bổ sung Student ở 390/834, Admin ở 390/1440, editor ở 360, quiz minh họa ở 360.
- Đã bấm menu mobile, lọc/tìm React/Design, chọn bài khi chưa ghi danh, login trả về đúng khóa, đổi khóa Dashboard, lọc cảnh báo và click mục cuối sidebar sau cuộn.
- Ở 834×600, sidebar được kiểm top 104px so với đáy header 86px; filter và các mục điều hướng bấm được. Sửa trường hợp sidebar trượt lên dưới header khi trang ngắn lại sau lọc.
- Student thật mở trang Instructor bị cổng 403 frontend; không nhận đây là chạy lại toàn bộ kiểm thử bảo mật backend.
- Kiểm validation form không tạo tài khoản; Tab chuyển focus bình thường; hộp thoại 640×267,5px nằm trong viewport 834×600, nút Close sử dụng được.
- FAQ mở được; điều hướng logo trở về `scrollY = 0`; anchor đợi section của lazy route xuất hiện.
- Không thấy tràn ngang toàn trang trong các quan sát chuẩn. Hai lỗi tràn quiz đã được phát hiện và sửa; bản ghi ban đầu và bản sau sửa được giữ riêng trong JSON. Bảng lịch sử có thể cuộn ngang bên trong vùng của nó.

### QA quiz cô lập

<http://127.0.0.1:5182/interface-preview.html> là **entry dành riêng cho development**, có nhãn rõ **DỮ LIỆU MINH HỌA — KHÔNG GỌI API HOẶC DB THẬT**. Trang dùng chính QuizPlayer, adapter chỉ chấp nhận các request mock đã liệt kê và từ chối request ngoài danh sách. Auth mock dùng storage no-op, không ghi đè phiên đăng nhập đã lưu. Entry này không được import bởi App và không nằm trong output production mặc định.

Mục đích là kiểm layout taking/result/history và nút nộp mà không tạo lượt bài trên DB demo. Kết quả 60/100 ở entry này là fixture cố định, **không phải bằng chứng chấm điểm sản phẩm**. Kiểm logic grading vẫn thuộc bộ test thật đã có. Các ảnh tên `illustrative` cũng giữ giới hạn này.

## Ảnh bản chạy

| Ảnh | Nguồn |
|---|---|
| [Bản release cũ, Catalog](evidence/interface-redesign-20261203/before-catalog-1440.jpg) | Tab mới đọc release 5174, sáu khóa hiện hành |
| [Trang chủ desktop](evidence/interface-redesign-20261203/home-1440.jpg) | Preview mới, guest, 1440×900 |
| [Toàn trang chủ](evidence/interface-redesign-20261203/home-full-1440.jpg) | Preview mới, full page |
| [Trang chủ mobile](evidence/interface-redesign-20261203/home-390.jpg) | Preview mới, guest, 390×844 |
| [Catalog mới](evidence/interface-redesign-20261203/catalog-1440.jpg) | API thật |
| [Chi tiết khóa desktop](evidence/interface-redesign-20261203/course-1440.jpg) | API thật, chưa ghi danh |
| [Chi tiết khóa tablet](evidence/interface-redesign-20261203/course-834.jpg) | API thật, 834×600 |
| [Instructor desktop](evidence/interface-redesign-20261203/instructor-1440.jpg) | Tài khoản giảng viên, số liệu cohort lúc chụp |
| [Instructor mobile](evidence/interface-redesign-20261203/instructor-390.jpg) | API thật |
| [Student mobile](evidence/interface-redesign-20261203/student-390.jpg) | Tiến độ đã có, không tạo lượt học mới |
| [Admin desktop](evidence/interface-redesign-20261203/admin-1440.jpg) | Tài khoản Admin thật |
| [Login desktop](evidence/interface-redesign-20261203/login-1440.jpg) | Form thật, chưa nhập mật khẩu |
| [Register mobile](evidence/interface-redesign-20261203/register-390.jpg) | Validation local; không tạo account |
| [Hộp thoại tablet](evidence/interface-redesign-20261203/dialog-834.jpg) | Xem điều khoản, không có thao tác chấp nhận pháp lý mới |
| [Editor mobile](evidence/interface-redesign-20261203/editor-360.jpg) | Đọc cấu trúc/quiz của khóa; không lưu/xuất bản |
| [403 mobile](evidence/interface-redesign-20261203/forbidden-390.jpg) | Student thật vào trang Instructor |
| [Quiz taking minh họa](evidence/interface-redesign-20261203/quiz-360-illustrative.jpg) | Adapter cô lập, không DB |
| [Quiz result minh họa](evidence/interface-redesign-20261203/quiz-result-360-illustrative.jpg) | Fixture UI; không chấm bài thật |

Ảnh là quan sát của từng thời điểm; dữ liệu cohort có thể thay đổi do người dùng thao tác sau đó. Không dùng chúng như baseline DB hoặc kết quả benchmark.

## Tệp và thành phần

- `frontend/src/components/design/`: Brand, SiteHeader, SiteFooter, WorkspaceLayout, AuthFrame, CourseCard, StatePage, RouteViewport.
- `frontend/src/index.css`: token, glass, typography, bố cục, responsive, focus/motion, bridge cho component cũ và hook dark.
- `frontend/src/lib/coursePhotos.ts`: ánh xạ ảnh dự phòng theo chủ đề, không sửa dữ liệu khóa.
- `frontend/src/pages/Home.tsx`, `courses/`, `auth/`, `student/`, `instructor/`: các màn được nêu ở trên, thêm `InstructorCourses.tsx`.
- `frontend/src/layouts/`: Public/Student/Instructor/Admin dùng shell chung.
- `frontend/src/components/quiz/`: layout và accessibility, giữ contract và xử lý nghiệp vụ.
- `frontend/src/components/analytics/`: palette Chart.js, anchor cảnh báo; không đổi công thức.
- `frontend/src/components/CourseCover.tsx`, `ProtectedRoute.tsx`, `App.tsx`, `frontend/index.html`: fallback, màn trạng thái, route Home/404, metadata tiếng Việt.
- `frontend/vite.config.ts`, `scripts/run-interface-preview.sh`: proxy local opt-in và lệnh chạy preview.
- `frontend/interface-preview.html`, `frontend/src/tests/interface-preview.tsx`: QA minh họa riêng.
- `frontend/public/images/learning/`, `frontend/public/fonts/`: chín ảnh local, Inter và giấy phép.
- `source-manifest.json` trong thư mục evidence liệt kê SHA-256 của tệp source/assets hiện hành. Không dùng base Git SHA như SHA của bản sửa chưa commit.

## Nguồn ảnh và font

Danh sách tác giả, link ảnh, giấy phép, cách dùng và giới hạn được ghi tại [SOURCES.md](../frontend/public/images/learning/SOURCES.md). Các tệp ảnh được tái sử dụng từ tài nguyên StudyMate đã có trên Mac; không gọi đây là lượt tải ảnh mới. Dùng ảnh minh họa bối cảnh, không nhận người trong ảnh là học viên/giảng viên hoặc người chứng thực EduTrack.

Chín JPEG tổng 1.208.327 bytes (khoảng 1,21 MB); Inter TTF 876.576 bytes. Ảnh/card có aspect ratio ổn định, lazy loading; font phục vụ local và preload. [assets.json](evidence/interface-redesign-20261203/assets.json) ghi size/hash chính xác. Không thêm dependency runtime mới; Prettier chỉ chạy từ cache tạm để định dạng mã.

## Giới hạn và phạm vi nghiệm thu

- Kiểm browser trên engine Chrome hiện có; chưa nhận Safari/Firefox hay mọi thiết bị vật lý là đạt.
- Chưa chạy lại toàn bộ backend/CI, NFR, load test, deployment hoặc recovery. Kết luận NFR-01 FAIL / NFR-05 NOT_EVALUATED trước đó không thay đổi.
- Không gửi POST ghi danh, submit thật, publish hoặc upload lên DB demo trong lượt kiểm UI. Các contract/regression cũ được kiểm qua bộ frontend tests.
- Theme dark chỉ giữ hook token cũ, chưa có UI toggle hay QA dark hoàn chỉnh. Chưa bổ sung i18n/profile/reset mật khẩu vốn chưa có luồng hoàn chỉnh.
- Một số công cụ biên soạn cấu trúc/upload cũ chưa có handler, đã vô hiệu hóa affordance chưa khả dụng. Việc lưu nội dung bài học/authoring toàn diện cần đánh giá nghiệp vụ riêng; không nhận redesign là đã triển khai tính năng đó.
- Đây là bản chạy để đánh giá thiết kế, chưa phải artifact release mới hay Gate50 mới.

## Giữ bản cũ / khôi phục

Bản release container tại **5174** không bị thay. Source trước sửa đã được lưu tại:

`/Users/mac/.codex/visualizations/2026/11/24/01a20bb3-6eb7-75f2-972a-d0ac926c02da/EduTrack-interface-redesign-20261203/frontend-before.tar.gz`

Một bản tạm cũng còn tại `/private/tmp/edutrack-interface-before-20261203.tar.gz`.

Archive gồm frontend trước sửa, bỏ node_modules/dist/.env. Base Git HEAD được ghi trong manifest của từng lượt kiểm; lịch sử Git giữ nguồn trước thay đổi. Có thể đối chiếu `git diff` từng tệp; nếu muốn khôi phục, chọn đúng các tệp frontend cần trả lại, tránh ghi đè thay đổi mới của người khác. Không dùng lệnh reset/clean toàn repository, không restore DB và không dọn Docker để đổi giao diện.

## Kiểm tra trước khi tích hợp GitHub

Bổ sung 4 regression tests cho dữ liệu trang chủ và danh sách khóa giảng viên: dùng tổng từ API thay vì số card đang thấy; lỗi API không bị biến thành thư viện rỗng; đọc đủ các trang và lọc đúng owner; lỗi có thể retry về empty state thật. Không sửa code sản phẩm trong lượt bổ sung này. Lượt preview 85 tests và ảnh trước đó giữ đúng nguồn; lượt build/review mới được ghi riêng tại `evidence/interface-redesign-20261203/pre-pr-build.log`, `pre-pr-lint.log` và `github-publication-review.json`.
