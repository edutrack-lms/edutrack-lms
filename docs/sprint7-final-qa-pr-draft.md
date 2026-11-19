Tiêu đề: `[QA-AC-01] Hoàn thiện runner expected và kiểm QA tích hợp Sprint 7`

Base: `main`; compare: `chore/QA-AC-01-sprint7-final-qa`.

## 1. Linked Issue

Refs #47, #45, #46, #48, #43, #44, #14, #15

## 2. Description of Changes

- Khi có raw/expected độc lập của Linh, Quân có thể nạp schema test mới, thu bốn GET API/DB cùng fixed clock và đối chiếu bằng comparator hiện có; view UI chỉ đọc dùng cùng fixture. Thiếu expected giữ PENDING/zero pass và không mở DB.
- Thêm gateway JWT/ownership, inventory GET và audit smoke cho Compose; inspector vận hành chỉ đọc, không nới grants Backend. Workflow chạy các guard mới và smoke này.
- Bàn giao ma trận11AC, target nghiệm thu Compose, campaign inputs và thứ tự công việc còn lại. Không thay nghiệp vụ/DTO/migration hoặc oracle, không chạy full load/Neon.

## 3. Type of Change

- [ ] Sửa lỗi sản phẩm
- [x] Bổ sung công cụ kiểm thử
- [ ] Breaking change
- [x] Cập nhật tài liệu/evidence

## 4. Verification & Evidence Checklist

- [x] Backend local375/375,0fail/skip; linecoverage94,53% trên PostgreSQL14 test riêng.
- [x]21tests guard/comparator/input đạt;10controls integration runner đạt, không gắn nhãn official expected.
- [x] Compose APIon6nhóm/off3nhóm, security/audit3nhóm đạt;16bảng và6credentialfiles giữ qua restart.
- [x] Evidence có nguồn checkout/hash và giữ nguyên dữ liệu untracked cũ.
- [ ] CI của PR mới đạt đúng head; chưa thay bằng kết quả local.
- [ ] Biên dịch/lint không còn mọi warning: chưa tuyên bố; Frontend có cảnh báo chunk hiện hữu, không đổi trong PR này.

[Report QA](https://github.com/edutrack-lms/edutrack-lms/blob/chore/QA-AC-01-sprint7-final-qa/docs/sprint7-quan-final-qa-20261118.md), [evidence](https://github.com/edutrack-lms/edutrack-lms/tree/chore/QA-AC-01-sprint7-final-qa/docs/evidence/sprint7-quan-final-20261118), [cách chạy](https://github.com/edutrack-lms/edutrack-lms/blob/chore/QA-AC-01-sprint7-final-qa/docs/sprint7-official-intake.md).

Official expected S7-A/B/C/D, UI numeric, qualification/sáu run NFR05 và peer nghiệm thu cuối còn pending. PR dùng `Refs`; không đóng issue/Sprint hoặc tự kết luận NFR đạt.

## 5. Peer Review Request

@vantu242006-wq nhờ Tú review loader/new-schema, private output/READ ONLY, inventory, audit inspector và quyết định target/campaign. @Vanan1507 nhờ An kiểm hướng dẫn view UI/fixed clock và cách bàn giao assertions. Nếu nội dung phù hợp và CI đạt, nhờ gửi Approve chính thức theo quy định peer review.
