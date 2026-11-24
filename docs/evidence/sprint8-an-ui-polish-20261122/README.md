# An — bắt đầu FE-POLISH-01 / #16

22/11/2026 · Refs #16. Kiểm độc lập trải nghiệm UI; không phải official Sprint 7 API/DB.

## Đã sửa

| Trigger / vấn đề | Hành vi sau sửa | Kiểm liên quan |
| --- | --- | --- |
| Mở Catalog trước đây tải chung code của Login/Editor/Dashboard/Chart | Tách tải theo route, có trạng thái loading và thông báo tải lại nếu chunk lỗi | Resource requests + lỗi chunk thật trên Chrome |
| POST enroll thất bại, trước đây chỉ ghi console | Hiển thị lỗi an toàn và cho thử lại; không hiển thị raw message Backend | Unit và browser 500 → retry |
| POST enroll đã thành công/409 nhưng GET nội dung lỗi | Ghi rõ đăng ký đã được nhận; nút tải lại chỉ GET, không lặp POST | Unit cho 201/409 và browser 503 → retry |
| Guest mở chi tiết không có CTA đăng ký, login mất course đang xem | CTA đăng nhập nhớ course; login quay lại course; từ chối return URL ngoài danh sách course nội bộ | Unit + browser return/invalid redirect |
| Điều hướng/headers trên mobile và tiêu đề dài | Thêm nav mobile, co giãn header/toolbar, wrap title/UUID, chọn bài học bằng button có thể dùng bàn phím | 360/375/768/1440/1920px và Enter |

Luồng **đăng ký khóa học (enrollment)** theo NFR-12: từ Dashboard học viên đã đăng nhập, click 1 “Khám phá khóa học”, click 2 “Xem chi tiết”, click 3 “ENROLL NOW”. Từ Catalog cần 2 click. Chrome đếm click thực tế ở event tin cậy, kiểm đúng một POST và trạng thái “ĐÃ ĐĂNG KÝ”. Việc nhập/đăng nhập tài khoản là bước tiền điều kiện theo tài khoản được cấp trong SRS, không gộp thành tuyên bố đăng ký tài khoản công khai ≤3 click. Guest không được tự enroll sau login.

## Kiểm đã chạy

- Frontend **82/82** test, 0 fail/skip; TypeScript và Vite build thành công.
- Lint exit 0, **0 errors / 11 warnings**; chưa nhận repo sạch warning. Cảnh báo chunk >500 kB không còn trong build mới.
- Chrome **53/53** kiểm browser, 0 lỗi ngoài dự kiến, trên bản production build với **API synthetic bị intercept**. Không dùng DB/Neon. [Từng expected/actual](browser-checks.json).
- Mỗi width kiểm Student Dashboard, Catalog, Course Detail, Instructor và Admin không tràn ngang viewport. Các bảng Analytics/Risk giữ cuộn riêng. Test dùng tên người dùng dài và tiêu đề có chuỗi không khoảng trắng dài.
- Lesson button chọn được bằng Enter; lỗi route chunk có thể tải lại thành công; login nhớ đúng course và không nhận URL ngoài app.
- Risk D được kiểm render progress 5 học viên ở mỗi width bằng expected fixture. Đây là **mock UI**, không chuyển 20 API/5 UI pending Sprint 7 thành PASS.

## Bundle và nguồn chạy

| Chỉ số | Trước | Sau |
| --- | --- | --- |
| Entry JS | 746.603 bytes | **346.787 bytes** (giảm **53,55%**) |
| Entry JS gzip, Node zlib mặc định | 228.813 bytes | 111.708 bytes |
| JS cần cho route Catalog, gồm static dependency chunks | Entry cũ chứa toàn bộ route | **119.030 bytes gzip** |
| Chunk JS lớn nhất | 746.603 bytes | 346.787 bytes |

[Bundle report](bundle-report.json) liệt kê asset hashes, manifest Vite, static import closure của Catalog và byte hashes của working tree Frontend. Phép đo gzip là kích thước artifact, **không đo timing, compression qua mạng hoặc tải API**. Catalog không yêu cầu chunk Editor/Instructor trong các kiểm browser. Budget NFR-06 được kiểm theo emitted assets; chưa nhận deploy production đã được đo.

Baseline là build lưu trước sửa, UI source `436f8ba` có frontend khớp main `b3173bb`, không gắn nhãn baseline thành một lượt build main mới. Checkout kiểm mới là `b3173bb` với Frontend working tree chưa commit; report ghi hash bytes thực. Commit bàn giao sau này không thay nguồn chạy bằng SHA tương lai.

Chrome `157.0.8103.80`. API boundary fixtures là synthetic cho #16; source Risk fixture lấy JSON expected từ `b3173bb`. Hash runner nằm trong report; [verification tổng hợp](verification.json) liên kết đúng source/build/report.

[Binding source/artifact](source-artifact-binding.json) tách hash bytes working tree đã dùng với hash Git clean artifact dự kiến khi An commit. Mỗi blob được kiểm là identity hoặc chỉ chuyển CRLF→LF; binary và source cũ mà Git giữ CRLF được ghi identity đúng theo clean policy thực tế. Giữ nguyên mọi hash runtime trong bundle report. Đây là metadata kiểm offline sau lượt chạy, không đổi code hoặc gán một SHA commit tương lai cho lượt UI.

Ảnh: [Catalog 375](catalog-375.jpg), [Login 375](login-375.jpg), [Course 360](course-360.jpg), [Course 375](course-375.jpg), [Course 768](course-768.jpg), [Course 1440](course-1440.jpg), [Course 1920](course-1920.jpg), [Instructor 375](instructor-375.jpg), [Admin 375](admin-375.jpg). Các ảnh còn lại tương ứng tên viewport trong thư mục này.

## Phần tiếp theo / phối hợp Tài

- Nhận finding QA với route, role, viewport, bước/input, expected/actual, SHA và ảnh/trace đã che thông tin nhạy cảm; tái tạo trước sửa và chạy lại phần bị ảnh hưởng.
- Tài phụ trách #51 và QA cuối kỳ. Cấu hình frontend trên Compose phải dùng `/api/v1` cùng origin; static chunk và HTML phải cùng build. Bản build này chưa được nhận đã deploy hoặc chạy lại Compose live.
- Bàn giao luồng demo theo [hướng dẫn demo](../../sprint8-an-ui-demo-20261122.md). Khi có dữ liệu official từ Quân, dùng đúng fixture/clock/source để kiểm API/DB/UI riêng; các mock trong gói này không dùng nghiệm thu số liệu.
- Giữ issue #16 mở cho finding QA/demo phát sinh, cùng phần xác minh môi trường thực tế của Tài. Giữ issue Sprint 7 theo gate nghiệm thu.

Tái tạo tại repository:

```powershell
npm --prefix frontend run build -- --manifest
npm --prefix frontend run lint
node tests/sprint8/ui-polish.cjs D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s8-ui-new
node tests/sprint8/bundle-report.cjs D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s8-bundle-new.json
```

Chrome path có thể đặt qua `S7_CHROMIUM_PATH`. Output phải mới. Runner intercept API bằng dữ liệu synthetic, chặn request ngoài preview/API test; token giả chỉ ở context browser, không export access hoặc mật khẩu. Không cần DB để chạy bộ kiểm UI này.
