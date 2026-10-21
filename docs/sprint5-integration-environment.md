# Môi trường tích hợp Sprint 5 — Neon PostgreSQL

Quân xác nhận phương án ngày 18/10/2026 (Asia/Ho_Chi_Minh).
Tú đã có quyền Editor riêng project và đã bàn giao migration/seed trên Neon.
Ngày 20/10/2026, backend local tại main `81ea926` đã kết nối Neon thành công;
health check và các truy vấn chỉ đọc khớp dữ liệu demo. Sau khi nhận tài khoản demo,
đã xác minh đăng nhập, Dashboard, Editor và luồng nộp Quiz trên dữ liệu kiểm thử riêng.

## Trạng thái cập nhật ngày 20/10/2026

- Mốc ứng dụng: `81ea926ae84fdf2a06b1d6c74901c84cc5b81415` (main sau merge #114).
- Mốc mã seed đã bàn giao: `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9` (#120).
- Tú đã báo chạy migrations 001–005 và seed trên Neon. Kiểm tra lần này xác nhận có
  `answer_options`, `questions.type` và dữ liệu demo; không chạy lại migration/seed.
- Backend trên máy Quân: `http://localhost:3000/api/v1`; `GET /health` trả 200,
  `{"status":"OK","message":"Database connected"}`. Kết nối client dùng TLS 1.3,
  xác minh chứng chỉ thành công.
- Chuỗi kết nối Neon chỉ được cấp vào bộ nhớ của tiến trình đang chạy. File `backend/.env`
  vẫn giữ cấu hình local cũ; khởi động backend theo cách thông thường chưa tự dùng Neon.
- Xem [biên bản xác minh](sprint5-integration-verification-20261020.md) để phân biệt
  kiểm tra HTTP, đọc DB/service và phần nghiệm thu chưa thực hiện.
- Lượt nghiệm thu có xác thực: **43/43 kiểm tra API đạt**, kèm thao tác trình duyệt
  Editor/Start/Submit/Result/History/Dashboard. Đây là bằng chứng local trên Neon, không phải số test CI.
- Kết nối TCP PostgreSQL sau đó gặp `ECONNRESET`. Backend local hiện dùng adapter
  WebSocket của Neon qua WSS/TLS 1.3 trong bootstrap tạm; mã ứng dụng và dependencies
  trong repository không thay đổi. Chi tiết và phạm vi còn lại nằm ở biên bản.

## Cấu hình đã chốt

| Hạng mục | Giá trị |
| --- | --- |
| Dịch vụ / gói | Neon Free |
| Khu vực | AWS Singapore (`aws-ap-southeast-1`) |
| PostgreSQL | 17 |
| Tên project | `edutrack-lms-integration` |
| Project ID | `floral-sea-81928463` |
| Organization | `EduTrack LMS` (`org-autumn-math-84474494`) |
| Branch mặc định | `production` (`br-withered-rice-az3fw1vc`) |
| Database | `edutrack_integration` |
| Chủ tài khoản | Quân |
| Phụ trách DB, migration, seed | Tú |
| Quyền truy cập của Tú | Collaborator trong organization; Editor riêng project (đã xác minh) |
| Mục đích | Tích hợp, kiểm tra thủ công và demo dùng chung |

[Mở project trên Neon](https://console.neon.tech/app/projects/floral-sea-81928463/branches/br-withered-rice-az3fw1vc).
Tên branch `production` là mặc định của Neon Console; môi trường này được dùng cho tích hợp/demo của nhóm.

## Kết quả kiểm tra ngày 18/10/2026

Neon Console xác nhận Free plan, region Singapore và PostgreSQL 17.
Truy vấn chỉ đọc trong SQL Editor trả về:

| Chỉ số | Giá trị |
| --- | --- |
| `current_database()` | `edutrack_integration` |
| `server_version` | `17.11 (59c914d)` |
| Số bảng ứng dụng trong schema `public` | `0` |

```sql
SELECT current_database() AS database_name,
       current_setting('server_version') AS postgres_version,
       (SELECT COUNT(*)
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_type = 'BASE TABLE') AS public_table_count;
```

Đây là ảnh chụp trạng thái ban đầu ngày 18/10, trước khi Tú chạy migrations/seed;
khi đó chưa xác minh kết nối từ ứng dụng Node.js hoặc máy An/Tài/Tú.

Mốc backend/backlog tại thời điểm 18/10: `64dbdac36b1dd5131469ccc747f87c58000b4349`
(main sau khi merge #109 và #110). Frontend và seed phải ghi SHA thực tế của bản đang kiểm tra.
PostgreSQL 17 của môi trường mới cần được xác minh bằng migration và kiểm tra tích hợp;
CI PostgreSQL 14 hiện có vẫn là bằng chứng cho môi trường CI đó.

## Phân công

- **Quân:** giữ quyền sở hữu project, cấp quyền cho Tú, hỗ trợ kết nối và lỗi backend/API.
- **Tú:** tiếp nhận database đã tạo, kiểm tra schema/dữ liệu, chạy migration còn thiếu và chuẩn bị seed demo trong PR riêng.
- **An:** tích hợp frontend với backend dùng database chung và xác minh các luồng UI trên mốc đã chốt.
- **Tài:** quản lý dữ liệu cho test tự động trên DB local/CI riêng; kiểm tra luồng tích hợp và ghi bằng chứng theo SHA.
- **Linh:** cập nhật phụ thuộc/owner và trạng thái nghiệm thu trong backlog.

Phạm vi quyền cho Tú: `Collaborator` trong organization và `Editor` riêng project
`edutrack-lms-integration`. Quân đã hoàn tất thao tác cấp quyền.
Neon xác nhận `Granted Editor to 1 user` và danh sách Project permissions hiển thị
Tú (`Van Tu Pham`) có `Editor`, Quân giữ `Admin` kế thừa từ organization.

## Trình tự triển khai

1. Project Free với PostgreSQL 17 tại Singapore đã tạo trong tài khoản Quân.
   Tú đã vào organization dưới vai trò `Collaborator` và được cấp `Editor` riêng project.
2. Tú tiếp nhận database `edutrack_integration` đã tạo. Lấy chuỗi kết nối từ mục Connect, giữ cấu hình TLS của Neon.
   Dùng kết nối direct cho migration và công cụ quản trị; cấu hình `DATABASE_URL` của backend theo môi trường.
   Frontend gọi API backend; chuỗi kết nối DB chỉ nằm ở cấu hình backend/quản trị.
3. Tú kiểm tra database đang trống hay đã có schema/dữ liệu. Với DB mới, chạy đúng thứ tự từ mốc code đã chốt:
   - `001_init_schema.sql`
   - `002_auth_hardening.sql`
   - `003_course_content_fields.sql`
   - `004_video_progress_constraints.sql`
   - `005_quiz_engine.sql`
   Nếu đã có dữ liệu, đối chiếu migrations thực tế trước khi áp dụng phần còn thiếu; không chạy lại 001 vào DB đã khởi tạo.
4. Tú bổ sung seed demo Sprint 5 chạy lại không tạo trùng, kèm hướng dẫn và kết quả mong đợi:
   - Tài khoản instructor/student và enrollment.
   - Khóa học có video/quiz bắt buộc và bài tùy chọn.
   - Quiz single/multiple choice; dữ liệu cho Result/History, chưa đạt/đã đạt và giới hạn lượt.
   - Các mức tiến độ và dữ liệu cho Student/Instructor Dashboard.
   - ID/route để An và Tài tìm đúng dữ liệu demo.
   `scripts/seed-auth-users.js` hiện chỉ tạo tài khoản, không thay thế seed demo Sprint 5.
5. An và Quân chạy frontend/backend theo phiên bản đã ghi nhận, kết nối DB chung và kiểm tra các luồng đăng nhập, Quiz, tiến độ và dashboard.
6. Tài xác minh tích hợp và lưu bằng chứng. Test tự động dùng DB riêng vì helper hiện có thao tác xóa dữ liệu;
   không trỏ bộ test/reset fixture vào `edutrack_integration`.

## Thông tin bàn giao sau khi tạo môi trường

- Project ID/link, region, phiên bản PostgreSQL và tên database.
- SHA backend, SHA frontend, SHA/version seed và danh sách migrations đã chạy.
- Người phụ trách, thời điểm cập nhật và kết quả kiểm tra.
- Tài khoản demo và đường dẫn thao tác được chia sẻ qua kênh phù hợp; không lưu mật khẩu/connection string thật trong Git hoặc log.

Kết nối được database chưa đồng nghĩa nghiệm thu Sprint 5. Bằng chứng Player/Quiz trên CI
và nghiệm thu thủ công trên Neon cần được ghi nhận theo đúng SHA, môi trường và phạm vi;
biên bản kết nối ngày 20/10 không thay thế nghiệm thu tích hợp tại issue #116.
Neon Free tự ngủ khi không hoạt động và có hạn mức sử dụng; kiểm tra kết nối cùng hạn mức trước mỗi buổi demo.

## Tài liệu tham chiếu

- [Neon pricing](https://neon.com/pricing)
- [Manage projects](https://neon.com/docs/manage/projects)
- [Regions](https://neon.com/docs/introduction/regions)
- [Postgres compatibility](https://neon.com/docs/reference/compatibility)
- [Connect from any application](https://neon.com/docs/connect/connect-from-any-app)
