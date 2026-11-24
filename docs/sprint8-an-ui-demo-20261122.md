# Demo UI / phối hợp QA với Tài

Refs #16, #51; đối chiếu Sprint 7 giữ Refs #14/#15/#47.

## Chuẩn bị môi trường

Tài dùng [Compose local đã có](sprint7-local-compose.md) trên DB test riêng và checkout được chốt. Launcher in URL thực, mặc định thử cổng 5173 rồi chọn cổng trống. Frontend build với `/api/v1`, proxy cùng origin; không sửa Neon. Mật khẩu/tokens chỉ đọc từ file private trên máy; không chụp chúng vào ảnh hoặc đưa vào nhóm.

Tài khoản demo kỹ thuật đã ghi trong hướng dẫn Compose. Chọn student test chưa enroll khóa demo hoặc project/fixture local mới; không reset volume/evidence lịch sử để tạo demo. Môi trường này là demo kỹ thuật, không phải official expected S7-A/B/C/D.

## Luồng demo student

1. Đăng nhập student đã được cấp. Từ “Khóa học của tôi”, click **Khám phá khóa học → Xem chi tiết → ENROLL NOW**. Xác nhận “ĐÃ ĐĂNG KÝ”; chỉ một POST enroll. Nếu bắt đầu ở Catalog thì cần hai click.
2. Mở lesson bằng chuột hoặc Tab/Enter, phát video local hoặc mở quiz theo dữ liệu demo đã sẵn sàng. Course và quyền phải do API cấp; không chỉnh localStorage để nâng quyền trong demo thật.
3. Nếu guest mở Course Detail, chọn “Đăng nhập để đăng ký”; sau login phải quay về đúng course, chưa tự enroll.
4. Khi enroll lỗi mạng thì có thông báo/thử lại. Khi enroll đã được ghi nhận nhưng GET detail lỗi thì “TẢI LẠI KHÓA HỌC” chỉ tải nội dung, không nộp enroll lần nữa. Có thể tái tạo an toàn các lỗi bằng runner synthetic `tests/sprint8/ui-polish.cjs`.

## Rà responsive và giảng viên

Kiểm 360/375/768/1440/1920px: header/nav truy cập được, tiêu đề dài không kéo viewport, nút đủ nhìn thấy, bảng Analytics/Risk cuộn riêng. Instructor/Admin mở Dashboard; KPI core, các panel và retry vẫn độc lập. Progress D phải được đối chiếu với actual của Quân trên cùng raw hash/clock khi gói official sẵn sàng. Không dùng fixture synthetic của #16 thay kết quả đó.

## Gửi finding cho An

```text
Issue/case:
UI checkout SHA + Backend/fixture/expected source:
URL/route, role, viewport/browser:
Input và bước tái tạo:
Expected:
Actual:
Ảnh/trace/log đã che thông tin nhạy cảm:
```

Sau sửa chỉ chạy lại flow/panel bị ảnh hưởng, cộng build/lint hoặc các kiểm liên quan. Ghi source SHA/hash của lượt mới; giữ nguyên nguồn evidence trước đó. Tài/Quân nghiệm thu môi trường thật và hồ sơ riêng; các kết quả mock/Compose/candidate không tự đổi thành official hoặc deploy PASS.
