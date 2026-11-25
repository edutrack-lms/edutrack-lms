# An — UI theo input official API/DB, 25/11/2026

Refs #14 #15 #47 #48. Người chạy: Lê Nguyễn Vạn An. Đây là **lượt UI mới trên đầu vào accepted của Quân**, tiếp nối evidence canonical của #171; không đổi nhãn hoặc ghi đè lượt cũ. Kết quả đối chiếu supplied cases đạt; **nghiệm thu UI chờ peer, chưa kết luận toàn Sprint 7 PASS**.

## Kết quả mới

| Phạm vi | Pass | Fail | Skip |
| --- | ---: | ---: | ---: |
| API/DB replay local không dùng `--technical` | 298 | 0 | 0 |
| SQL đối chiếu raw columns/progress | 28 | 0 | 0 |
| Nhóm số liệu UI từ API thật | 32 | 0 | 0 |
| Layout 1440/768/375 | 9 | 0 | 0 |
| Controls offline mới về accepted input | 9 | 0 | 0 |
| Controls canonical cũ chạy lại | 8 | 0 | 0 |

API/DB: AB 108, C 104, D 86 supplied assertions, gồm 268 API và 30 DB. Ba schema mới thuộc một DB test mới trên PostgreSQL 14.25, loopback riêng tại máy An; runner `scripts/sprint7-official-qa.cjs` nhận nguyên raw/expected mới, **không truyền `--technical`**. Actual DTO local khớp DTO trong gói Quân. Kết quả mới này tách với lượt official API/DB của Quân ngày 24/11 và lượt canonical local trước đó của An.

Browser Chrome 157.0.8103.80 gọi GET thật qua Vite Preview proxy tới ba read-only view được tạo từ access file của lượt local này. Không dùng mocked API để điền số liệu. Node WSL v24.22.3. Role `instructor`, route `/instructor/dashboard`; mỗi case trong `ui-comparison.json` ghi route/role/viewport/input hash/clock/expected/actual/UI SHA/Backend SHA, đủ đầu vào cho finding. Không có finding trong phạm vi đã kiểm, không có page error hoặc mutation từ browser.

- A/B: module/required lessons, completion counts/rates, histogram, phân biệt `null` và `0`.
- C: Watch 940 giây, 5 position samples / 1 excluded, completion 20%, proxy `0_10` 2 phiên / 40%, quiz metrics/hardest question. Giữ nguyên Câu 1/FK và timestamps của bộ accepted; không sinh UUID khác. Không kiểm grading từ selected options vì nguồn chưa có đáp án độc lập cho phần đó.
- D: summary, order, score/reasons, timestamp và đủ 5 learner progress. Có 20 trường API progress khớp trong replay và 5 nhóm progress UI khớp mới. D6 completed bị loại khỏi danh sách risk.

| Learner | Required | Completed lessons | Percent | UI expected = actual |
| --- | ---: | ---: | ---: | --- |
| std_d1 | 2 | 0 | 0 | `0% · 0 / 2 bài bắt buộc` |
| std_d2 | 2 | 1 | 50 | `50% · 1 / 2 bài bắt buộc` |
| std_d3 | 2 | 1 | 50 | `50% · 1 / 2 bài bắt buộc` |
| std_d4 | 2 | 0 | 0 | `0% · 0 / 2 bài bắt buộc` |
| std_d5 | 2 | 1 | 50 | `50% · 1 / 2 bài bắt buộc` |

Tổng UI **41/41**, 0 fail/skip: 32 nhóm số liệu và 9 kiểm layout, kèm 9 ảnh. Risk timestamp so text và thuộc tính `datetime` đúng 6 digits; generatedAt/clock giữ đúng 3 digits. Không cắt phần giây, đổi UUID hay thay null bằng 0 để so khớp. Layout chờ canvas Chart.js resize tối đa 5 giây rồi đo; timeout vẫn FAIL. Bảng rộng cuộn trong panel; document không tràn ngang sau khi ổn định.

POST/PATCH/DELETE tới mỗi view bị 405. Inventory 16 bảng/schema giữ nguyên sau browser. Sáu schema lịch sử (intake cũ và canonical local trước đó) cũng được kiểm lại chỉ đọc: inventory không đổi.

## Nguồn và SHA

- UI checkout khi chạy: `d4eaca176efdf9169f295a423d22cc713060fbd8`; frontend working tree sạch. UI tree `f67efc022a21bfff9599d0b8c7674ba51254cb5e`, giống bản build trước tại main `5b4198a81bb556893ad02cfa7d78a45df03208de`.
- Backend/QA runtime sạch: `7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86`. Runtime manifest `f9db96e3eb64b625b72262ab2351ff058fdff88e4f1c65224c43f4ff55af4340`, giống gói Quân.
- Expected tính tay: #163 tại `b3173bbb8a45d72801d581851742b26e8f87049e`; SHA-256 tài liệu `07ef924240f8f5edc7b47341c8bf553e5e293e84feab2623d163cfc828b90bc6`.
- ZIP `sprint7-official-api-db-handoff-20261124.zip`: SHA-256 `0977aac65b49774b826b17c13e8b82b19ed3cae95b5ac2f8b7b80bc07eb33e5a`.
- Manifest nguồn mới: `c894985044dc3fe1d036cf8ec29fa1fa08f6a9eaaef67a383125025d8e8c7562`; report Quân: `57ffecb401da919b64af763ac1a04d7e16c2eaa7659e7d26a87d7f1ac3975bb9`.

| Pack | Raw SHA-256 mới | Expected SHA-256 mới | Clock |
| --- | --- | --- | --- |
| AB | `0d0f49a57aafdfb6a0d2f8ec0b35f89694e175d53445f10bf2ba5d32725dd369` | `9aac1f1d2485b9931966285c2985e19afda8ca98fd31b600f5adaf04c2f53e7b` | `2026-11-18T14:00:00.000Z` |
| C | `33fe14970cba4cb90f4cadaa49d6c7f2a3639868e174b772057344937621d469` | `7b3395fa2f22f02b8b02a4533499ce4eaa06a707b6ae1227172e3cf6f5773b18` | `2026-11-18T14:00:00.000Z` |
| D | `a663d8be313616413697e927a57d9cb88e142979f2c7bf402eb4f5ca750d61f2` | `f0e202b5d410c1b684db44cc30ed83abcadc44ae1544d9d9bf3bfaa21f08353f` | `2026-11-18T12:00:00.000Z` |

`source-handoff/` giữ nguyên toàn bộ 18 file ZIP, thêm receipt verification riêng. 17 file được manifest liệt kê đều khớp size/hash. Receiver không format hay đổi EOL. `accepted-handoff.cjs` kiểm byte hash trước parse, sau đó xác minh metadata-only so với raw/expected canonical đã lưu: rows/requests/clock/expected assertions giống hệt. Cờ independence mới và peer ACCEPTED lấy từ **gói Quân đã bàn giao**, không sửa cờ trong canonical cũ. Hash mới thay cho hash cũ trong lượt này.

[Comment Linh nhận transcription](https://github.com/edutrack-lms/edutrack-lms/pull/168#issuecomment-7121809020) được dẫn trong nguồn. `input-derivation.json`/expected.source chứa trạng thái trước thực thi, giữ nguyên bytes; kết quả thực thi mới được ghi tại report Quân và report local riêng. Không sửa snapshot Pending trước đó để làm như lượt cũ đã chạy bằng bytes mới.

Build frontend được tái dùng có kiểm UI tree và hash manifest giống lượt canonical trước; `buildProvenance` ghi nguồn đó. Kết quả Frontend 82/82, build đạt và lint 0 errors/11 warnings thuộc lượt trước, **không tính là regression/build mới** trong lượt accepted-input này. Không sửa code sản phẩm. Hash các runner mới được ghi riêng do chúng chưa commit tại thời điểm chạy; head evidence sau commit không thay UI SHA đã đo.

## Còn thiếu và bàn giao

- Nhờ Quân/Tài peer phần UI mới theo cùng raw/expected/hash/clock. Kết quả supplied fixture đạt không tự nghiệm thu toàn UI/Sprint 7.
- COV-04/11/12 và raw biên độc lập bổ sung, grading C, QA 11 AC/3 E2E, actual Compose UI polish #169, finding #170, SEC/NFR/load giữ đúng owner/gate của Quân. Không nhận các mục này PASS từ 41 nhóm UI ở đây.
- Giữ nguyên evidence 11/11, Compose 3/3, synthetic #169, candidate/canonical cũ. Không chạy lại ba luồng ghi E2E hoặc kiểm tải trong lượt này. #50/#51 rollout tách riêng; không thao tác Neon.

## Tái tạo trên máy An/Tài

Cần Windows/Chrome + WSL với Node 22+, PostgreSQL 14 test loopback, backend dependencies và test Playwright. Dùng checkout có các runner mới và một runtime Linux sạch tại `7a27daa`. Runtime DB/config/access của Quân không được tái dùng. Cấu trúc config private xem `docs/sprint7-official-intake.md`: thư mục 0700, config/raw/expected 0600; URI chỉ ở file private ngoài repo.

1. Nhận ZIP vào thư mục mới:

   ```powershell
   python tests/sprint7/official/receive-official.py C:/Users/PC/Downloads/sprint7-official-api-db-handoff-20261124.zip frontend/node_modules/.cache/accepted-replay/handoff
   ```

2. Từ WSL chạy script Linux dưới đây, thay đường dẫn/distro theo máy; DB phải mới và đúng quy tắc tên. Script kiểm hash/binding/peer/runtime trước khi tạo DB, gọi official runner không có `--technical`, tạo schema mới và giữ lại toàn bộ hồ sơ private:

   ```sh
   node /mnt/d/my_webside/edutrack-lms/tests/sprint7/official/accepted-local.cjs \
     /home/s7an/canonical-qa-20261125 \
     /mnt/d/my_webside/edutrack-lms/frontend/node_modules/.cache/accepted-replay/handoff \
     /home/s7an/s7-accepted-replay \
     /ABS/PRIVATE/owner-config.json edutrack_s7_accepted_replay_test
   ```

3. Build UI cùng frontend tree của lượt này, API cùng origin. `accepted-ui.cjs` buộc hash manifest giống bản đã kiểm; nếu UI thay đổi thì phải ghi provenance build mới thay vì gắn vào nguồn cũ:

   ```powershell
   $env:VITE_API_URL = '/api/v1'
   npm --prefix frontend run build -- --manifest
   $env:S7_RUNTIME_ROOT = '/home/s7an/canonical-qa-20261125'
   $env:S7_PRIVATE_ROOT = '/home/s7an/s7-accepted-replay'
   $env:S7_WSL_DISTRO = 'EduTrack-S7-An-QA'
   node tests/sprint7/official/accepted-ui.cjs frontend/node_modules/.cache/accepted-replay/handoff frontend/node_modules/.cache/accepted-replay/new-ui-output
   node --test tests/sprint7/official/accepted-binding.test.cjs tests/sprint7/official/canonical-binding.test.cjs
   ```

4. Sau kiểm dừng đúng PID view ghi trong private `views/servers.json`; giữ DB/schema để review. Không gửi access/config/URI/token, kể cả ảnh hoặc trace. Evidence công bố chỉ có dữ liệu synthetic, payload và báo cáo đã kiểm. Xem `cleanup.json` cho lượt tại máy An.

## File đọc nhanh

- `ui-comparison.json`: từng expected/actual UI, route/role/viewport/input/SHA và guards.
- `local-api-db-replay.json`: 298 supplied assertions và 28 SQL mới tại máy An, `technical=false`.
- `source-handoff/report.json`: kết quả gốc Quân 24/11; manifest/derivation và raw/expected/actual gốc ở cùng thư mục.
- `verification.json`: proof hash/source/EOL/privacy, controls và tách nguồn build cũ.
- `handoff.md`, `pr-description.md`: mẫu bàn giao và mô tả cập nhật PR #171.
