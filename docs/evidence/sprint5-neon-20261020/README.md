# Bằng chứng tích hợp Neon — 20/10/2026

Đọc [biên bản nghiệm thu](../../sprint5-integration-verification-20261020.md) trước khi suy ra phạm vi đã đạt.

- Ứng dụng: `81ea926ae84fdf2a06b1d6c74901c84cc5b81415`.
- Seed: `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9`.
- [35 kiểm tra tài khoản/API nền](authenticated-api.json): 35 đạt, 0 không đạt.
- [8 hậu kiểm sau thao tác nộp bài UI](isolated-postchecks.json): 8 đạt, 0 không đạt.
- [ID dữ liệu kiểm thử tách riêng](isolated-fixture.json).
- [Kết nối WSS được xác minh](connection-wss.json); [kết nối ban đầu](connection-preflight.json); [HTTP ban đầu](http-preflight.json).
- [Nhật ký capture UI](ui-index.json): mỗi mục ghi URL local và thời điểm UTC. Tên trùng chỉ các lần ghi đè snapshot cùng tên; file hiện tại giữ lần ghi nhận cuối.
- Các file `.md` còn lại là snapshot DOM; `.jpg` là ảnh chụp trình duyệt.
- [Manifest SHA-256](manifest.json) ghi kích thước và digest từng file, không bao gồm chính manifest.

![Dashboard giảng viên của khóa demo chính](instructor-dashboard.jpg)

## Giới hạn

Đây là bằng chứng local trên Neon bằng transport WSS tạm, không phải kết quả CI hoặc hướng dẫn khởi động deployment chính thức. Còn kiểm tra Player/video thật, xác nhận độc lập của An/Tài và cấu hình kết nối lâu dài. Không chạy reset/test fixture tự động trên DB chung.

Course và student có tiền tố S5 VERIFY là dữ liệu tạo riêng trong lượt nghiệm thu; không thuộc 8 tài khoản seed chính. Trạng thái hiện tại có thể thay đổi khi nhóm tiếp tục thao tác. Không có mật khẩu/token trong gói bằng chứng.
