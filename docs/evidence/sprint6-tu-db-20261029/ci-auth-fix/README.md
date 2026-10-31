# Sửa regression xác thực test role của PR #140

CI báo test-and-build fail. Đã tái hiện được `28P01` ở test quyền bằng PostgreSQL 14 cấu hình **scram-sha-256**, thay cho trust của môi trường kiểm thử trước.

Nguyên nhân: test tạo hai role LOGIN không có password, rồi chỉ thay username trong DATABASE_URL nên vẫn dùng password quản trị. Sửa bằng mật khẩu ngẫu nhiên riêng cho từng role, CREATE ROLE được quote qua PostgreSQL format(%I,%L), URL đặt cả username và password. Không đổi cấu hình CI, migration, quyền thật, password runtime/Neon hoặc bỏ qua test.

Validation sau sửa trên Node **22.23.4**, PostgreSQL **14**, password authentication:

- Ca quyền bị lỗi: PASS, có log trước/sau.
- **Đúng nhánh PR #140 độc lập:** 227 PASS / 0 FAIL / 0 SKIP, line coverage **92.20%**.
- Verify DB constraints: PASS.
- Frontend lint/build: PASS; còn các warning sẵn có, không sửa UI ngoài phạm vi lỗi.

Số 237/93.75% ở thư mục cha là lượt **ghép Backend #139**, giữ làm evidence lịch sử riêng. Không đổi nhãn số đó thành CI của PR #140. Đây vẫn là local CI-equivalent; GitHub Actions phải chạy lại trên commit mới trước khi kết luận CI xanh.

Tệp verification.json ghi hash file test sau sửa; các log đã bỏ trailing whitespace, không chứa connection string hoặc mật khẩu. Không có thay đổi trên Neon chung.
