# Tú — xử lý review PR #157 ngày 12/11/2026

Refs #157 #45 #47. Review của Quân trên head `9cc27c7` yêu cầu sửa hai điểm trong công cụ QA; không phải finding Backend lộ đáp án. Codex hỗ trợ Tú thực thi lượt kiểm này; chưa commit/push follow-up.

## Hai thay đổi

1. **Kiểm DTO theo key đệ quy:** thay regex trên chuỗi JSON bằng `assertSafeDto`. Đi qua cả object lồng trong arrays; chặn `isCorrect`/`is_correct`, password/token, selected/correct option/answer và awarded points theo tên camelCase/snake_case. Giá trị false/null cũng không được phép mang key cấm. Chuỗi tiêu đề có chữ `isCorrect` không bị kết luận nhầm là lộ field.
2. **Ràng buộc provenance trước DB:** manifest versioned gồm 48 file Backend runtime/package/migration của product `0304f48` và hai file runner của snapshot `298620c`. Đối chiếu SHA256 trước đọc private config, require product, mở pool hoặc INSERT fixture; từ chối file thiếu/sửa/thêm ngoài danh sách runtime hoặc app `.env`. Report lấy product/snapshot từ manifest đã kiểm, lấy checkout SHA/branch/dirty từ Git thực tế, không còn ghi cố định branch `work`.

Manifest nằm tại `scripts/fixtures/sprint7-product-manifest.json`, được tạo từ Git objects hai SHA đã có trong handoff. `manifestSha256` trong report là SHA256 của JSON manifest serialize bằng `JSON.stringify`. Manifest không attestation các byte trong node_modules; package/lockfile được kiểm. Muốn kiểm release khác phải review/cập nhật manifest, không đổi nhãn SHA tùy ý hoặc bỏ kiểm hash.

## Negative tests

- Payload review `{items:[{isCorrect:true}]}` phải bị từ chối.
- Tên cấm camelCase/snake_case lồng trong `items[].nested[]`, kể cả value false/null, phải bị từ chối.
- Metric hợp lệ, null và text value chứa tên field vẫn được chấp nhận.
- Sửa Backend, migration hoặc runner; thiếu file; thêm runtime module/app.env/migration: `SOURCE_MISMATCH`.
- CLI với product sai trả `SOURCE_MISMATCH` trước khi đọc private config không tồn tại, không execute product và không tạo report. Không mở DB cho negative tests này.

## Actual và phạm vi

| Kiểm | Kết quả |
|---|---|
| Negative/positive validation + guard/harness offline |59/59 đạt; 0 fail/skip|
| Hash snapshot hợp lệ |50/50 file khớp|
| Targeted Backend Analytics/read/Risk |24/24 đạt; 0 fail/skip|
| Supplemental HTTP chạy bằng tool đã sửa |126/126 đạt|
| Inventory trước/sau GET |16 bảng count/hash không đổi|
| EXPLAIN |4 query plan lưu lại; không là P95/load|

Node22.23.4, PostgreSQL14.24 trong container test riêng đã có `edutrack-s7-tu-resume`, loopback5547, DB `edutrack_s7_tu_resume_test`; tạo **schema mới** `s7_tu_reviewfinal` bằng seeder hiện có. Giữ nguyên schema/evidence lượt trước. Fixture synthetic cùng seed/asOf/fingerprint; không phải official expected của Linh. Probe thêm admin trước inventory; fixture này không dùng làm baseline full load sạch.

Product vẫn `0304f480429265034afaf2c07895f4eab33717dd`; runner snapshot `298620c1568baa685b02550ac8a794923be7d363`. Checkout thực tế `chore/tu-s7-qa-resume-20261111`, HEAD `9cc27c7` + thay đổi chưa commit tại lúc thực thi. Không gán kết quả cho commit tương lai, main mới hoặc UI chưa chạy.

Evidence: [verification](evidence/sprint7-tu-pr157-review-20261112/verification.json), [offline tests](evidence/sprint7-tu-pr157-review-20261112/offline-tests.txt), [targeted](evidence/sprint7-tu-pr157-review-20261112/backend-targeted.txt), [HTTP/inventory/plans/provenance](evidence/sprint7-tu-pr157-review-20261112/api-probes.json).

## Tái hiện

```sh
node --test backend/tests/sprint7-tu-probe-validation.test.js backend/tests/local-test-url.test.js tests/sprint7/load/*.test.cjs
node <snapshot>/scripts/sprint7-backend-check.cjs /private/qa.json
node scripts/sprint7-tu-api-probes.cjs /private/new-fixture.json <snapshot> /private/new-report.json
```

Snapshot phải có đầy đủ Backend/migrations product và hai file runner đúng manifest. Private fixture ngoài checkout, mode0600, chỉ DB loopback test riêng. Dùng schema mới nếu cần lặp lại probe; không reset fixture/evidence cũ.

## CI và phần còn mở

- #154/#155/#156 đã merge trên GitHub lúc xác minh12/11; không tự merge main vào nhánh của Tú và không sửa code của Quân/An.
- CI PR157 head9cc27c7: test-and-build đạt; E2E attempt1/2 bị chặn khi cài Chromium do DNS kho Ubuntu/apt exit100 trước test. Main vẫn dùng ubuntu-latest và install --with-deps. Follow-up chưa push nên chưa có CI mới; không nhận local PASS thay CI.
- Giữ Draft theo yêu cầu reviewer cho tới khi findings được review và CI đạt. Không tự request review/comment/mark Ready hoặc merge.
- Giữ #45/#46/#50/#47 mở; không full load mới, không index007, không sửa workflow chung, không rollout Neon. Finding NFR05 cũ vẫn cần raw sáu run/monitoring và lượt đo lại hợp lệ.
- Giữ nguyên report và evidence11/11; không sửa lại provenance lịch sử đã được Quân đối chiếu.
