# Sprint 5 demo seed — evidence và trạng thái

Issue: #116.

## Cập nhật tiếp nhận dữ liệu — 21/10/2026

PR #120 đã merge tại `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9`.
Evidence của Quân trên [PR #124](https://github.com/edutrack-lms/edutrack-lms/pull/124)
ghi nhận Neon đã có seed, khóa demo chính giữ số liệu ban đầu, đồng thời có
course Isolated submit và quiz mới tạo qua Editor.

Tú đã [ghi nhận IDs, trạng thái cần giữ và nguồn evidence](SPRINT5_NEON_DATA_HANDOFF.md).
Đã kiểm tra 38/38 file trong manifest của PR #124 và summary 35+8 HTTP checks;
chưa chạy lại HTTP hoặc truy vấn Neon trong lượt tiếp nhận này. Không seed lại,
reset hay thay đổi dữ liệu dùng chung. Hai tài liệu cấu hình đính kèm được
ghi nhận riêng vì mô tả nhánh cấu hình chưa có trên main `81ea926`.

Các mục dưới đây là lịch sử ngày 18–19/10, gồm các việc lúc đó còn chờ.
Đối với trạng thái hiện tại, dùng bản bàn giao trên; #116 tiếp tục mở để
An/Tài bổ sung xác minh UI/Player và Linh đối chiếu nghiệm thu.

- PR seed gốc: #117; head `94ba6b1`, merge vào main `8ddda41`.
- PR bổ sung Quiz Editor: #120; head được review `6d09bfe`.
- Backend baseline: `64dbdac36b1dd5131469ccc747f87c58000b4349`.

## Evidence bản gốc đã merge

Ngày 18/10/2026, Tú chạy trên PostgreSQL 14 local/Docker, DB riêng
`edutrack_s5_test_review_7daddb0`: **10 passed, 0 failed, 0 skipped**.

Lệnh kiểm thử:

```text
node --test backend/tests/sprint5-demo-seed.test.js backend/tests/sprint5-demo-seed.integration.test.js
```

Đã kiểm tra:

- UUID và liên kết fixture nhất quán; điểm/progress/dashboard đúng kỳ vọng.
- Chặn nhầm DB và rollback khi lỗi giữa chừng.
- Seed đồng thời chỉ tạo một bộ dữ liệu.
- Chạy lại giữ nguyên mật khẩu và hoạt động demo.
- Phát hiện dữ liệu nền thiếu hoặc bị sửa, không tự ghi đè.

Test tích hợp tự tạo/dọn schema riêng. Evidence local được ghi nhận ở #116/#117.

Theo review của Quân trên PR #117 tại head `94ba6b1`:

- Đối chứng local: 10/10 test seed đạt.
- [CI run 39134455401](https://github.com/edutrack-lms/edutrack-lms/actions/runs/39134455401):
  195 backend tests pass; API regression 70 passed, 6 skipped.
- Hai job `sprint4-api-tests` và `test-and-build` xanh.
- Quân approve; PR #117 đã merge.

Các số trên thuộc bản gốc, không phải kết quả CI của bản bổ sung.

## Neon — trạng thái trước seed (lịch sử ngày 18/10/2026)

Ngày 18/10/2026, Tú đã chạy migrations 001–005 trên Neon PostgreSQL 17,
DB `edutrack_integration`, branch `production` dùng cho tích hợp/demo.

Ảnh evidence trong PR #117:

- Constraints 004/005 đã validated.
- Hai cột `lessons.content` và `lessons.content_url`.
- `questions.type` có NOT NULL và mặc định `single`.
- Index email, index `answer_options` và unique active-attempt index.

Đây là evidence chạy migrations trên DB mới, không thay thế kiểm thử
nâng cấp dữ liệu legacy hoặc nghiệm thu Browser E2E.

Ở thời điểm bản ghi ngày 18/10, chưa chạy seed trên Neon. Trạng thái này đã được
thay thế bởi evidence và bản tiếp nhận ngày 21/10 ở đầu tài liệu.

An đã cung cấp video mẫu:

- URL: https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4
- Thời lượng An cung cấp: 596 giây.

Cần kiểm tra metadata, khả năng phát/tua trên player và xác nhận thời lượng
trước khi dùng cho lần seed chung đầu tiên.

## Bản bổ sung Quiz Editor

PR #120 bổ sung:

- Course Quiz Editor riêng, có lesson chưa có quiz và quiz draft chưa có attempt.
- Output có editor IDs để bàn giao An/Tài.
- Kiểm tra tạo/sửa/publish qua service thật.
- Rerun và `--verify` giữ nguyên thay đổi từ Editor.
- Giữ nguyên progress/analytics của course demo tham chiếu.
- Sửa Markdown và cập nhật evidence kiểm thử.

### Kiểm thử local

Ngày 19/10/2026, Tú chạy trên PostgreSQL local/Docker,
DB riêng `edutrack_s5_test_review_7daddb0`:
**12 passed, 0 failed, 0 skipped**.

Đã kiểm tra luồng tạo/sửa/publish Quiz Editor qua service thật;
rerun/verify giữ nguyên thay đổi và không làm đổi analytics course tham chiếu.

### Review và CI

Quân đã review và approve PR #120 tại head `6d09bfe`,
không phát hiện lỗi chặn merge trong phạm vi code, tài liệu và test seed.

Theo review của Quân,
[CI run 39155119520](https://github.com/edutrack-lms/edutrack-lms/actions/runs/39155119520)
tại head `6d09bfe` đã pass:

- Backend: 197 tests pass.
- Frontend: 9 tests pass.
- Build: pass.
- API regression: 70 passed, 6 skipped.

Các ca skip chưa tính nghiệm thu.

Evidence trên thuộc commit `6d09bfe`; commit cập nhật tài liệu sẽ được
kiểm tra bằng lượt CI tiếp theo. Ở thời điểm bản ghi ngày 19/10, PR #120 đang
chờ hoàn tất cập nhật evidence và merge; sau đó đã merge tại `f8f4b24`.

## Việc còn lại ở #116 tại thời điểm 19/10/2026 (lịch sử)

- Xác nhận CI của commit cập nhật tài liệu và merge PR #120.
- Kiểm tra video mẫu phát/tua được và xác nhận thời lượng chính xác.
- Dùng bản bổ sung cho lần seed Neon đầu tiên.
- Chạy seed → chạy lại → `--verify`, lưu kết quả từng bước.
- Bàn giao SHA thực tế, IDs/routes, tài khoản demo và evidence API cho An/Tài.
- Bàn giao mật khẩu qua kênh riêng.
- Browser E2E do QA xác nhận riêng.

Nếu DB đã có seed bản cũ và gặp `SEED_PARTIAL_DATA`, phối hợp chủ DB xử lý
riêng; không xóa/reset dữ liệu chung.

Giữ #116 mở đến khi hoàn tất seed và bàn giao.
Merge code/test seed chưa đồng nghĩa hoàn tất nghiệm thu môi trường tích hợp.
