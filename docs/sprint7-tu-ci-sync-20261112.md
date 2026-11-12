# Tú — đồng bộ main và sửa CI cho PR #157, 12/11/2026

Refs #157 #45 #46 #50 #47. Thực hiện yêu cầu Quân bàn giao main `d5af764dcf32aa96a1b00d77876be1e41d956d12`. Codex hỗ trợ Tú; chưa commit/push đợt này tại thời điểm ghi report.

## Chuẩn bị tích hợp

- Nhánh `chore/tu-s7-qa-resume-20261111`, HEAD `1a1b8b633d7f2f15d171cc854315f7032e70c129`.
- Fetch main đã chốt, kiểm merge-tree không conflict, chuẩn bị merge bằng `git merge --no-commit --no-ff d5af764...`. HEAD chưa đổi, MERGE_HEAD là main bàn giao; không tự tạo merge commit hoặc merge PR trên GitHub.
- Runtime Backend/Frontend và migrations trong working tree khớp main bàn giao; không sửa implementation của Quân/An. Hai commit của Tú đã sửa identity trên GitHub vẫn thuộc `vantu242006-wq`. Evidence cũ giữ nguyên source/SHA dù identity rewrite làm đổi hash commit nhánh.

## Sửa CI đã thống nhất

- Chỉ job `sprint4-api-tests` pin `ubuntu-24.04`; job `test-and-build` giữ nguyên.
- Bước install gọi Bash helper `.github/scripts/install-playwright-chromium.sh`, dùng Playwright từ lockfile qua `npx --no-install`.
- Tối đa3 lần, chờ15giây giữa các lần thất bại, mỗi lần timeout300giây (kill grace10giây). Lưu `attempt-1.log`...`attempt-3.log` và upload artifact kể cả install thất bại.
- `set -euo pipefail` giữ exit status của pipeline; lỗi cả3lần thì fail job, không continue-on-error. Giữ nguyên mọi bước migration, E2E, official QA và điều kiện bật job.
- Mô phỏng success-first, fail-fail-success, fail cả3lần:3/3 đạt. Không gọi apt/download trong các unit tests này. Các test Bash mock chỉ dành POSIX/Ubuntu, skip trên Windows.
- Đã parse YAML và so từng step với main: chỉ runner/install/log upload thay đổi. `bash -n` đạt. Pin runner giảm biến động môi trường, chưa chứng minh DNS trên GitHub đã được sửa.

## Kiểm local trên bản tích hợp chưa commit

| Kiểm | Actual |
|---|---|
|Tool/guard/harness targeted|62/62,0fail/skip|
|Backend regression|345/345,0fail/skip; lines94.53%|
|Frontend|76/76; lint0errors; buildPASS|
|Progress/video/player/quiz E2E|115/115 đạt|
|Official Sprint6 API/DB/Snapshot/UI browser|6/6 đạt|

Backend345 gồm suites main và các tests bổ sung của Tú, không ghi thành291 của lượt cũ. Node22.23.4, PG14.24 trong container QA `edutrack-s7-tu-resume`, loopback5547. Regression dùng DB `edutrack_s7_tu_resume_test`; E2E dùng **DB test mới** `edutrack_s7_ci_e2e_test`, chỉ khởi tạo001–006 trong DB mới. Các cleanup/fixture của suite chỉ chạy ở đây, không reset DB ứng dụng hoặc fixture full-load.

Browser local dùng `/usr/bin/chromium`. Cho115E2E, config ngoài Git giữ test cases nhưng chọn executable hệ thống và output riêng; webServer/backend/frontend chạy bằng biến DB test rõ ràng. Official6 dùng config sẵn có với `S6_CHROMIUM_EXECUTABLE`, frontend build `VITE_API_URL=/api/v1`. Không nhận đây là install thực trên runner Ubuntu24 hoặc CI xanh. Dòng Network Error trong player log thuộc test fault injection `PLAYER-RETRY-01`, sau đó test retry đạt.

Raw output official harness có label executor cố định từ bàn giao trước; không republish label đó thành Quân chạy thủ công lượt này. Executor thực của kết quả mới là Codex hỗ trợ Tú. Không nhận official S6 thành expected S7 của Linh.

Evidence mới: [verification và hash nguồn](evidence/sprint7-tu-ci-sync-20261112/verification.json), [Backend](evidence/sprint7-tu-ci-sync-20261112/backend-summary.txt), [E2E](evidence/sprint7-tu-ci-sync-20261112/e2e-summary.txt), [official6](evidence/sprint7-tu-ci-sync-20261112/official-browser-summary.txt).

## Bàn giao security/load

[Ma trận SEC01–08 và danh sách evidence đã tìm/còn thiếu](sprint7-tu-sec-evidence-map-20261112.md) map126record, giữ nguồn Backend0304f48/runner298620c; không đổi nhãn thành main mới. Hai finding isCorrect/provenance đã có negative tests trong nhánh; số62targeted bao gồm các test này và retry.

Chưa tìm thấy đủ raw sáu run/monitoring/config/reset trace của finding NFR05 cũ trong checkout/workspace/tmp và thảo luận GitHub đã kiểm. Chưa tái tạo hoặc giả số liệu để điền comparator. Nhờ Quân/Tú đối chiếu vị trí private của dữ liệu; chưa kết luận pool/index là nguyên nhân duy nhất, chưa migration007 và chưa full-load mới.

#50 giữ ROLLOUT_PENDING; target/permissions/backup-retention/RPO/RTO và approval chưa đủ. Không chạm Neon/shared DB. Giữ #45/#46/#47 mở và PR157 Draft cho tới reviewer/CI xác nhận.

## Lệnh tái hiện chính — cấu hình private ngoài Git

```sh
node --test backend/tests/playwright-install-retry.test.js backend/tests/sprint7-tu-probe-validation.test.js backend/tests/local-test-url.test.js tests/sprint7/load/*.test.cjs
node scripts/sprint7-backend-check.cjs /private/qa.json --regression
cd frontend
npm run lint
npm run build
# Bước build riêng cho official browser:
VITE_API_URL=/api/v1 npm run build
```

E2E local dùng cùng selection như CI `playwright test e2e/progress/ e2e/videos/ e2e/player/ e2e/quiz/` với config tạm chọn Chromium hệ thống; official dùng `playwright test --config=sprint6/official/playwright.config.js` và URL DB test/S6_PRIVATE_DIR/S6_EVIDENCE_DIR/S6_OFFICIAL_RESULTS_DIR rõ ràng. Không lấy fallback .env ứng dụng. Các summary không chứa credential/token.

Sau khi chủ nhánh duyệt commit/push, PR mới chạy CI. Phải kiểm hai job thực sự đạt, migration/E2E/official không skip rồi mới xin Quân review lại. Chưa có link CI cho commit chưa tồn tại; không đưa link run cũ như kết quả mới.
