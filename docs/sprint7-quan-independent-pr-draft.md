Tiêu đề: `[QA-AC-01] Bổ sung môi trường Compose và công cụ đối chiếu expected Sprint 7`

## 1. Linked Issue

Refs #47, #45, #43, #44.

PR này không đóng các issue nghiệm thu. Official expected, UI/QA tổng hợp và NFR-05 vẫn theo gate hiện tại.

## 2. Description of Changes

- Thay Compose placeholder bằng Frontend production + Nginx + Backend + PostgreSQL local riêng, khởi động bằng một lệnh. Launcher tự tạo private credentials/project, chặn remote daemon/repo secrets; down giữ volume.
- Áp migrations 001–006 trên volume mới, seed kỹ thuật idempotent, tách owner/runtime/operator. Dùng đúng policy FOR SHARE / UPDATE(id) đã chốt, không cấp operator cho Backend.
- Thêm smoke API on/off và read-only DB checker, workflow Compose riêng; media fixture local hỗ trợ playback/range/resume thật.
- Thêm comparator offline nhận expected độc lập, giữ null/0/type, hash và asOf. Thiếu expected trả PENDING/0 pass; chưa nối loader/actual adapter khi chưa có gói chính thức.
- Bổ sung hồ sơ QA/SEC, ảnh Player/quiz/Dashboard và hướng dẫn chạy lại. Không đổi mã nghiệp vụ Backend/Frontend, migration hoặc acceptance Sprint 5/6.

## 3. Type of Change

- [ ] Bug fix
- [x] New feature — môi trường và công cụ kiểm local
- [ ] Breaking change
- [x] Documentation update

## 4. Verification & Evidence Checklist

- [ ] Build/lint sạch mọi warning. TypeScript/Vite đã PASS; vẫn có cảnh báo chunk lớn hiện hữu. Chờ CI đúng head PR mới.
- [x] Có unit tests mới cho guard/comparator: 14 tests mới; tổng offline 76/76, 0 fail/skip.
- [ ] Coverage unit test ≥60% trên head PR mới. Lượt này không chạy lại full coverage; nguồn regression/CI cũ giữ đúng SHA, không gán cho PR này.
- [x] Có evidence local: API 6 nhóm on +3 nhóm off, 6 bước browser, quyền và count/hash 16 bảng giữ nguyên qua restart. Frontend image build gồm 76/76 tests.

[Bàn giao và giới hạn](https://github.com/edutrack-lms/edutrack-lms/blob/chore/QA-AC-01-sprint7-compose/docs/sprint7-quan-independent-20261113.md), [evidence](https://github.com/edutrack-lms/edutrack-lms/tree/chore/QA-AC-01-sprint7-compose/docs/evidence/sprint7-quan-independent-20261112), [hướng dẫn một lệnh](https://github.com/edutrack-lms/edutrack-lms/blob/chore/QA-AC-01-sprint7-compose/docs/sprint7-local-compose.md).

Chưa dùng official expected S7-A/B/C/D; chưa đủ toàn bộ 11 AC/3 E2E/SEC/NFR. Không dùng Neon chung, không tạo migration 007 hoặc rollout. CI GitHub mới chỉ có sau khi push PR; cập nhật link/head và checkbox tương ứng theo kết quả thật.

## 5. Peer Review Request

@vantu242006-wq nhờ bạn review Compose/role/secret boundaries, init idempotent và bảo toàn volume. An hỗ trợ xác nhận browser flows trên môi trường này khi có thời gian. Cần Approve chính thức và CI xanh trước merge.

---

Tin nhắn nhóm để Quân tự gửi sau khi tạo PR:

Mình đã hoàn tất phần có thể làm độc lập: môi trường Compose chạy ứng dụng thật trên DB local riêng, smoke API bật/tắt Analytics, kiểm Player/quiz/Dashboard và công cụ so expected. Local đạt 76/76 offline tests; API 6 nhóm bật +3 nhóm tắt; video phát/resume và Watch Time khớp UI/DB; dữ liệu 16 bảng giữ nguyên qua restart. Hướng dẫn và evidence có trong PR mình gửi kèm. PR dùng Refs, chưa đóng issue nghiệm thu.

Nhờ Tú review phần Compose/quyền khi rảnh. Các đầu vào đang chờ giữ nguyên: Linh bàn giao official expected A/B rồi C/D và đồng bộ #152; An bổ sung UI evidence trên head tích hợp; Tú bàn giao raw sáu run tải/monitoring để cùng xử lý NFR-05. Mình sẽ nối actual adapter/đối chiếu và hoàn tất QA #47 khi nhận đủ đầu vào. Hiện chưa đóng Sprint 7, chưa rollout Neon hoặc thêm migration 007.
