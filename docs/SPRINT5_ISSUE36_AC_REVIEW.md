# Issue #36 — Đối chiếu Migration 005 và transaction submit

Nguồn AC: người dùng đã cung cấp nguyên văn hai scenario trong cuộc trao đổi
ngày 21/10/2026. Không suy đoán AC từ số issue. GitHub API vẫn không đọc được.
Mốc implementation: main `1c2e0463696925bdf0f5b254ed81725f5cea5eb6`.

## AC đã cung cấp

```gherkin
Scenario: Thực thi Migration 005 bảo toàn dữ liệu cũ
  Given hệ thống đã có sẵn các bảng Quiz từ Sprint 1
  When thực thi migration 004 -> 005 (bổ sung bảng answer_options liên kết nhiều option cho mỗi answer)
  Then migration chạy thành công mà không làm mất dữ liệu lịch sử bài làm cũ
  And bảng questions và submissions có đủ ràng buộc check điểm số hợp lệ

Scenario: Đảm bảo tính nhất quán Transaction ACID khi submit bài thi (BR-10)
  Given sinh viên nộp bài kiểm tra trắc nghiệm
  When hệ thống thực hiện đồng thời: lưu danh sách answer_options, cập nhật điểm submission và cập nhật lesson_progress
  Then toàn bộ các thao tác trên phải nằm trong một Database Transaction duy nhất
  And nếu xảy ra bất kỳ lỗi runtime nào, toàn bộ giao dịch phải Rollback sạch sẽ, không lưu điểm nửa vời
```

## Mapping implementation và evidence

| AC | Implementation hiện có trên main | Bằng chứng |
| --- | --- | --- |
| 004 → 005 giữ lịch sử | `migrations/005_quiz_engine.sql`: BEGIN/COMMIT, tạo answer_options, backfill selected_option_id với ON CONFLICT DO NOTHING | `quiz-migration.integration.test.js`: `005 upgrades existing quiz history without losing selections; safe rerun`; tạo dữ liệu legacy sau 001–004, kiểm tra giữ nguyên submission, answer, selection và awarded_points sau migrate/rerun |
| Multiple choice giữ lựa chọn lịch sử | Phân loại type dựa trên options; chỉ backfill lựa chọn đã lưu | Test `005 classifies legacy multiple-choice questions without inventing selections or regrading history` |
| CHECK điểm hợp lệ | `chk_question_points` (points > 0), `chk_submission_score` (NULL hoặc 0–100); thêm CHECK type/max_attempts/attempt_no | Test chặn points=0, score=101 bằng SQLSTATE 23514; kiểm tra từng CHECK bị thiếu được khôi phục; lỗi legacy khiến rollback DDL/backfill |
| Một transaction khi submit | `quiz.service.js:submit` gọi `transaction(db, async c => ...)`; mọi INSERT answer/options, UPDATE submission, UPSERT lesson_progress, syncEnrollment đều dùng cùng c | `services/transaction.js` pin một client, BEGIN → action → COMMIT; lỗi → ROLLBACK → release |
| Lỗi không để dữ liệu nửa vời | Wrapper rollback cùng client, không trả thành công trước COMMIT | Test hiện có `transaction rollback if progress write fails; retry succeeds`; hai regression bổ sung bên dưới đối chiếu toàn bộ snapshot |

## Regression bổ sung

File mới: `backend/tests/quiz-acid-rollback.integration.test.js`, ở nhánh
`chore/s5-tu-runtime-followup-20261021`, chưa được coi là đã merge vào main.

1. Gây lỗi tại INSERT lesson_progress, sau khi đã ghi answers/answer_options và score.
2. Gây lỗi tại UPDATE enrollment, sau khi lesson_progress đã được ghi.

Cả hai đối chiếu trước/sau trên answers, answer_options, submissions (gồm
score/status/submitted_at), lesson_progress và enrollments. Tất cả khớp nguyên
trạng sau lỗi; bỏ trigger rồi retry thành công, kiểm tra đủ 2 answers/3 lựa chọn,
score=100, progress completed và enrollment completed.

Kiểm thử: **2/2 ca mới đạt**; chạy đầy đủ backend trên main + file test mới:
**204 pass / 0 fail / 0 skip**, Node 24.19.0/PostgreSQL 14.24 local riêng.
Đây khác lượt review #128 tại `49af414` có 202 pass; không đổi số của CI #128
hay mô tả 204 là một run trên main chưa có test mới.

[Log 2 ca](evidence/sprint5-tu-completion-20261021/issue36-acid-tests.txt),
[log toàn bộ backend](evidence/sprint5-tu-completion-20261021/backend-tests.txt),
[manifest/phạm vi](evidence/sprint5-tu-completion-20261021/verification.json).

## Kết luận theo hai AC đã cung cấp

Implementation hiện có và kiểm thử local đáp ứng hai scenario. Có căn cứ cập
nhật/đóng #36 trong phạm vi Migration 005 và atomic submit sau khi gắn evidence;
không cần thay đổi migrations hoặc service để đáp ứng lại các AC này.
Các test bổ sung được bàn giao cho review/CI của nhánh followup.

Việc đổi mật khẩu runtime, xác minh live Neon và UI/Player độc lập vẫn theo dõi
ở #116. Đóng #36 không kết luận toàn bộ Sprint 5 đã đạt.

## Comment để sao chép vào #36

```text
Đã đối chiếu hai AC của #36 với implementation tại main 1c2e0463696925bdf0f5b254ed81725f5cea5eb6:

1. Migration 004 → 005: tạo/backfill answer_options, giữ nguyên lịch sử submission/answer/selection/awarded_points; rerun không tạo trùng. Có CHECK points > 0 và score NULL hoặc 0–100, kèm test vi phạm và rollback DDL/backfill.
2. Atomic submit: answers/answer_options, score, lesson_progress và enrollment dùng cùng client trong BEGIN/COMMIT; lỗi dẫn tới ROLLBACK. Test hiện có xác minh lỗi progress; đã bổ sung 2 regression so sánh toàn bộ snapshot khi lỗi tại progress INSERT và enrollment UPDATE sau khi progress đã ghi. Retry sau bỏ lỗi thành công.

Local Node 24.19.0/PostgreSQL 14.24, DB riêng: 2/2 ca bổ sung đạt; toàn bộ backend main + test mới 204 pass, 0 fail, 0 skip. Các test mới nằm trên nhánh followup, chưa coi là đã merge hoặc CI mới của main. Lượt review #128 tại 49af414 trước đó có 202 pass riêng.

Bằng chứng và mapping:
https://github.com/edutrack-lms/edutrack-lms/blob/chore/s5-tu-runtime-followup-20261021/docs/SPRINT5_ISSUE36_AC_REVIEW.md

Hai AC trên đã có implementation và bằng chứng tương ứng; cập nhật hoàn tất #36 trong phạm vi DB/transaction. Giữ #116 mở cho runtime Neon, đổi mật khẩu và nghiệm thu UI/Player độc lập.
```
