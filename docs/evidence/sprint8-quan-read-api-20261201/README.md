# Evidence hai GET core và harness NFR-01 — 01/12/2026

Refs #49 #47. Code commit `7dc24dfefd338e0b2b8345c56cd8a3e768c1a2bc`. [Tiến độ/phân công Quân](../../sprint8-quan-execution-20261201.md).

| Phạm vi | Kết quả | Nguồn |
| --- | --- | --- |
| New API/service integration + transaction failures | 18/18, zero fail/skip | `targeted-test-report.json`, `targeted-test-output.txt` |
| Full Backend regression/coverage | 433/433, zero fail/skip, line95,76%; new service/router100% | `coverage-test-report.json`, `coverage-test-output.txt` |
| NFR-01 synthetic controls | 7/7; real loopback transport proves500 overlap, wrong status/body/deadline fail closed | `nfr01-controls-verification.json`, `nfr01-controls.txt` |
| Schema contract | 15 HTTP responses kỹ thuật, 3 negative controls; 215 refs; đủ13 SRS operations trong OpenAPI | `contract-captures.json`, `contract-validation.json` |
| Provenance/source | Runtime sạch sau commit, full source/tooling hashes | `source-manifest.json` |
| DB test | Container/volume/cổng loopback mới, PostgreSQL14.24, DB cap2CPU/1536MiB | `test-db-public.json` |

Local execution dùng Node24.19.0/macOS + PostgreSQL14.24. Tests chạy trước commit khi checkout `7d67f35...` dirty; các file thực chạy khớp nguyên hash với commit `7dc24df...`. Kết quả này không phải CI Node22/Linux. Functional fixture/schema là kỹ thuật của Quân, không phải raw độc lập của Linh.

Controls chỉ dùng server synthetic; một attempt sandbox bị EPERM khi listen và lượt được cấp quyền sau đó đạt. Không đổi attempt đó thành lỗi sản phẩm hoặc benchmark. Chưa chạy NFR-01/NFR-05, chưa qualification host tải, chưa nhận toàn Sprint PASS.

Tái hiện tests trên PostgreSQL14 test mới loopback, cấu hình private và migration001–006: đặt `DATABASE_TRANSPORT=tcp` và các biến test DB (`DATABASE_URL`, `S7_TEST_DATABASE_URL`, `QUIZ_TEST_DATABASE_URL`, `PROGRESS_TEST_DATABASE_URL`, `ANALYTICS_TEST_DATABASE_URL`, `VIDEO_TEST_DATABASE_URL`, `OFFICIAL_TEST_DATABASE_URL`) tới DB test riêng. Không đưa connection URI vào log/PR. Chạy tests/coverage theo `backend/package.json`; lượt local này dùng đầy đủ file test với `--test-concurrency=2` cho DB container2CPU, không loại suite hoặc hạ threshold.

Controls: `node --test tests/sprint8/nfr01/controls.test.cjs` với quyền listen loopback. Full contract assertions thuộc `backend/tests/content-read.integration.test.js`. JSON captures được kiểm bằng jsonschema4.23.0/Draft2020-12 với FormatChecker, canonical OpenAPI tại source cùng commit. Đây là response schema/ref/SRS-presence validation, không phải full OpenAPI meta-schema audit.

`manifest.json` liệt kê SHA-256/bytes của các file evidence, trừ chính manifest. Hồ sơ không chứa config private, password, token, auth headers hoặc dump DB.
