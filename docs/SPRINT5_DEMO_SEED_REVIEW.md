# Sprint 5 demo seed — evidence và trạng thái

Issue: #116. PR seed gốc: #117; head `94ba6b1`, merge vào main `8ddda41`.
Backend baseline: `64dbdac36b1dd5131469ccc747f87c58000b4349`.

## Evidence bản gốc đã merge

Ngày 18/10/2026, Tú chạy trên PostgreSQL 14 local/Docker,
DB riêng `edutrack_s5_test_review_7daddb0`: **10 passed, 0 failed, 0 skipped**.

```text
node --test backend/tests/sprint5-demo-seed.test.js backend/tests/sprint5-demo-seed.integration.test.js
```

Đã kiểm tra UUID/liên kết, điểm/progress/dashboard, guard nhầm DB, rollback,
seed đồng thời, chạy lại giữ mật khẩu và hoạt động, phát hiện dữ liệu nền thiếu/sửa.
Test tích hợp tự tạo/dọn schema riêng. Evidence local được ghi nhận ở #116/#117.

Theo review của Quân trên PR #117 tại head `94ba6b1`:
- Đối chứng local: 10/10 test seed đạt.
- CI run [39134455401](https://github.com/edutrack-lms/edutrack-lms/actions/runs/39134455401):
  195 backend tests pass; API regression 70 passed, 6 skipped.
- Hai job sprint4-api-tests và test-and-build xanh; Quân approve.

Các số trên thuộc bản gốc, không phải kết quả CI của bản bổ sung.

## Neon — trạng thái trước seed

Ngày 18/10/2026, Tú đã chạy migrations 001–005 trên Neon PostgreSQL 17,
DB `edutrack_integration`, branch `production` dùng cho tích hợp/demo.
Ảnh evidence trong PR #117: constraints 004/005 validated, hai cột content,
questions.type NOT NULL/default single và các index liên quan.
Chưa chạy seed Neon; đang chờ URL video phát/tua được và thời lượng xác nhận.
Không tính đây là nghiệm thu nâng cấp dữ liệu legacy hay Browser E2E.

## Bản bổ sung Quiz Editor

Ngày 19/10/2026, Tú chạy lại trên PostgreSQL local/Docker,
DB riêng edutrack_s5_test_review_7daddb0:
12 passed, 0 failed, 0 skipped.

Đã kiểm tra luồng tạo/sửa/publish Quiz Editor qua service thật;
rerun/verify giữ nguyên thay đổi và không làm đổi analytics course tham chiếu.
CI bản bổ sung chưa có; chưa chạy seed trên Neon.
## Việc còn lại ở #116

- Chạy test DB local và CI trên commit bổ sung; review/merge PR bổ sung.
- Chốt video URL/thời lượng với An/Quân.
- Seed Neon -> rerun -> --verify; bàn giao SHA, IDs/routes, tài khoản và evidence API.
- Bàn giao mật khẩu riêng; kiểm thử Browser E2E do QA xác nhận.
