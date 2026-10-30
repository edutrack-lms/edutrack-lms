## 1. Linked Issue

Refs #40, phối hợp #138 và Backend #139. Chưa tự động đóng #40 trước review và nghiệm thu tích hợp.

## 2. Description of Changes

Hoàn thiện migration `006_analytics_foundation.sql` để nâng cấp ba bảng Analytics hiện có, giữ nguyên 001–005 và lịch sử. Quân đồng bộ thay bản 006 nháp trong #139 để chỉ giữ một migration cuối.

- Giữ legacy chưa xác định ở NULL, kiểm schema/index/constraint/FK trước DDL; không dedupe/backfill giả. Thêm unique snapshot, kiểm period/counter và bảo toàn dữ liệu khi migration lỗi.
- Preflight READ ONLY kiểm schema và quyền hiệu lực. Sau review 30/10, kiểm thêm UPDATE từng cột, PUBLIC, membership/NOINHERIT nhiều cấp; từ chối quyền sửa Audit/Snapshot và UPDATE courses rộng hơn đề xuất id-only.
- Sửa fixture A/Quiz 2: score 50 nhưng chưa từng đạt thì progress **0/false**. Có assertion cho toàn bộ progress Quiz, best/latest và bảo toàn activity/passwords khi rerun. Headline expected không đổi.
- Template quyền tách khỏi migration; technical fixtures, credentials-file riêng và runbook vận hành.

### Điểm cần thống nhất trước rollout

Backend #139 dùng `FOR SHARE`, cần UPDATE trên ít nhất một cột courses. Template đề xuất `UPDATE(id)` vẫn là quyền sửa ID thật; **chưa được chốt cấp trên Neon**. Nhờ Quân thống nhất policy hoặc điều chỉnh khóa Backend trước rollout; không mở UPDATE toàn bảng.

Snapshot giữ current-state tại capture, frozen ở lần thành công đầu, kỳ ngày Asia/Ho_Chi_Minh. Audit success cùng transaction với mutation; không mở thêm API hoặc scope Sprint 7.

## 3. Type of Change

- [x] New feature
- [x] Bug fix after review
- [x] Documentation update
- [ ] Breaking change

## 4. Verification & Evidence Checklist

- [x] Tái hiện hai lỗi review trước sửa; log giữ riêng.
- [x] Local **PR #140 độc lập: 232/232 PASS**, 0 fail/skip, coverage dòng Backend **92.20%**; Node 22.23.4/PostgreSQL 14.24 SCRAM. Trong đó có **24 ca DB**.
- [x] Database constraints đạt; đối chiếu riêng ba technical fixture bằng nguồn metrics #139 `f09ac19` đạt, headline không đổi.
- [x] [Evidence review mới và log](https://github.com/edutrack-lms/edutrack-lms/tree/feature/DB-AUDIT-01-sprint6-schema/docs/evidence/sprint6-tu-db-review-20261030), [runbook](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/sprint6-db-audit-runbook.md).
- [ ] GitHub CI trên head sau bản sửa review — cần đối chiếu run mới. CI ở `897b4bd` trước sửa đã xanh.
- [ ] Quân chốt policy quyền/khóa course và đồng bộ đúng một migration 006 với #139.
- [ ] Linh bàn giao ba bộ expected chính thức #42; Tài đối chiếu độc lập API/DB/Snapshot/UI trên SHA tích hợp.
- [ ] Rollout Neon sau review; hiện chưa thay đổi schema/quyền/dữ liệu trên Neon chung.

**Các lượt lịch sử:** 227/227 là PR #140 trước review; 237/237, coverage 93.75% và probe 22 checks thuộc lượt local ghép #139 ngày 29/10. Không dùng số 237 làm số test CI của PR #140. Evidence cũ đã đánh dấu giới hạn checker/fixture trước sửa. Local DB không thay nghiệm thu browser/tracker hoặc dữ liệu expected chính thức.

Metadata tác giả năm commit được sửa sang email đã dùng với tài khoản GitHub `vantu242006-wq`, nên SHA đổi; cây mã và nội dung commit cũ giữ nguyên. Xem [ánh xạ SHA và cấu hình Git](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/sprint6-tu-git-identity.md). AI hỗ trợ code và local validation; review/QA độc lập tiếp tục theo phân công. Không chạy lại seed/reset/snapshot Sprint 5.

## 5. Peer Review Request

Nhờ Quân review hai điểm đã sửa, migration cuối và policy khóa course trước khi đồng bộ #139. Nhờ Tài cập nhật matrix với kết quả trên SHA tích hợp khi đủ đầu vào; phần expected chính thức #42 và rollout vẫn chờ xác nhận.
