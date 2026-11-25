# An — UI dùng bộ canonical #168, lượt local 25/11/2026

Refs #14 #15 #47 #48. Người chạy: Lê Nguyễn Vạn An. **Local comparison đạt; `officialPass=0`, chờ quy trình official API/DB và nghiệm thu cuối.**

## Đã có

| Phạm vi mới | Pass | Fail | Skip |
| --- | ---: | ---: | ---: |
| Assertion API/DB AB, C, D | 298 | 0 | 0 |
| Kiểm bảng SQL từ raw | 28 | 0 | 0 |
| Nhóm số liệu UI trên view API chỉ đọc | 32 | 0 | 0 |
| Kiểm chiều ngang tại 1440/768/375 | 9 | 0 | 0 |
| Controls offline về bytes/hash/clock/source của runner UI | 8 | 0 | 0 |
| Controls adapter #168 | 4 | 0 | 0 |

API/DB được replay mới tại máy An trước khi mở view. AB: 108 assertion; C: 104; D: 86. Đây là lượt local ngày 25/11, không đổi tên hay thay thế kết quả 298/298 và 28 SQL của Quân ngày 22/11.

UI gọi GET thật qua Vite Preview proxy đến ba read-only view dựng từ ba schema mới trên **DB PostgreSQL test riêng**. Không dùng mocked response để điền số liệu. Chrome 157.0.8103.80 trên Windows; Node v24.22.3 trong WSL; PostgreSQL 14.25. Đây là kiểm Analytics/Risk trên local view, chưa phải lượt Compose hoặc ba luồng ghi E2E mới.

- A/B: module, required lessons, counts/rates và histogram, phân biệt `null` với `0`.
- C: Watch Time 940 giây, mẫu vị trí 5/1, completion, bins/drop-off proxy và quiz metrics/hardest question. Dùng nguyên mapping Câu 1/FK, `started_at` và `tracking_started_at` của bộ Quân; không tạo UUID mới. C vẫn không kiểm grading từ đáp án/selected options vì nguồn không cung cấp chúng.
- D: summary, thứ tự học viên, mức cảnh báo/reasons, điểm, timestamp và **đủ 5 dòng progress**; 20 trường API progress đã khớp trong replay local. Timestamp Risk so cả nội dung và thuộc tính `datetime` đúng 6 digits; không cắt phần giây.
- 32 nhóm số liệu + 9 kiểm layout = **41/41 UI**. Có 9 ảnh đi kèm. Bảng rộng cuộn trong panel; document không tràn ngang sau khi biểu đồ resize.
- POST/PATCH/DELETE bị 405 ở cả ba view; inventory 16 bảng của mỗi schema không đổi sau browser. Ba schema lịch sử cũng được kiểm lại chỉ đọc, inventory giữ nguyên.

Lượt chẩn đoán đầu đo ngay sau `setViewportSize` có 4 FAIL layout tạm thời: canvas Chart.js còn kích thước cũ. Runner hiện chờ document hết tràn tối đa 5 giây rồi đo lại; hết thời gian vẫn tính FAIL. `layoutMeasurements` trong report ghi cả kích thước ban đầu và sau ổn định. Không sửa code frontend hay thay số liệu expected để xử lý vấn đề này.

Frontend tại SHA bên dưới đã chạy 82/82 tests và build thành công trong lượt này. Lint: 0 errors / 11 warnings hiện hữu. Build manifest và hashes runner nằm trong `ui-comparison.json`; chưa có CI cho phần bổ sung chưa commit này.

## SHA, bytes và clock

- UI checkout: `5b4198a81bb556893ad02cfa7d78a45df03208de`; frontend working tree sạch khi build/chạy. UI tree: `f67efc022a21bfff9599d0b8c7674ba51254cb5e`.
- Runtime Backend/QA: #168 tại `7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86`, checkout sạch. `frontend`, `backend` và migrations không khác main `5b4198a`; phần tooling mới lấy đúng #168.
- Nguồn tính tay: #163 tại `b3173bbb8a45d72801d581851742b26e8f87049e`, `docs/sprint7-ground-truth.md`; SHA-256 `07ef924240f8f5edc7b47341c8bf553e5e293e84feab2623d163cfc828b90bc6`.
- ZIP nhận: `sprint7-quan-canonical-handoff-20261124.zip`; SHA-256 `35b0b67abf7b884d298835605fe108c81107e45a720bf00c734ab45b9dd5a33a`.
- Manifest canonical: SHA-256 `b104bec1b5cf7f753f5342d182e725887bbeb364f31d8c06aa47cf1c68e4d275`.
- AB/C dùng nguyên chuỗi clock `2026-11-18T14:00:00.000Z`; D `2026-11-18T12:00:00.000Z`. So strict từ raw, expected, access và actual.

`canonical-inputs.json` và từng `AB|C|D/raw.json`, `expected.json` ở đây là bản sao **đúng bytes** từ ZIP/#168. Full SHA-256 của từng nguồn nằm trong manifest. Các đường dẫn trong manifest gốc vẫn trỏ đến nguồn #168, không sửa sang thư mục này. `local-actual.json` là actual mới từ máy An; hash của actual lịch sử trong canonical manifest không được dùng để gắn nhãn actual mới. Runner chỉ xác minh bytes actual lịch sử rồi so phần DTO với actual local.

`receipt-verification.json`: 30 file khớp delivery manifest; 11 blob nguồn khớp Git tại #168. `an-cd-peer-delta.json` được giữ nguyên để đối chiếu candidate An với bộ chung. Không sửa candidate/evidence cũ, author, cờ independence hay các pending trong nguồn.

## Peer và phần còn thiếu

[Linh đã nhận transcription AB/C/D bằng comment #168](https://github.com/edutrack-lms/edutrack-lms/pull/168#issuecomment-7121809020), xác nhận hash/clock/mapping/defaults, 7 phiên C và 10 dòng progress D. `peer-reference.json` lưu comment và thời điểm tra cứu riêng. Comment này chưa thay formal Approve hoặc nghiệm thu API/DB/UI; #168 vẫn open, chưa có formal review tại lần tra cứu.

Manifest và expected gốc là snapshot Pending, được giữ đúng bytes. Report mới vẫn **Pending official workflow/final acceptance**, `officialPass=0`; chưa đóng #14/#15/#47. Khi Quân bàn giao lượt official API/DB, đối chiếu nguồn/hash/clock của lượt đó với bộ này. Chỉ chạy lại phần bị ảnh hưởng nếu nguồn, sản phẩm hoặc môi trường cần nghiệm thu thay đổi. Giữ riêng nguồn evidence 11/11, Compose 3/3 và browser synthetic #169.

## Tái tạo

Cần Windows + Chrome + WSL/Linux có Node 22+, PostgreSQL 14 test loopback, backend dependencies và test Playwright dependencies. Không dùng loopback/access file của máy Quân. URI owner test chỉ giữ trong config private POSIX 0600, thư mục cha 0700; cấu trúc xem `docs/sprint7-official-intake.md`. DB phải mới, tên `edutrack_s7_<alias>_test`.

1. Dùng checkout chứa các runner trong PR này, với frontend tree giống `5b4198a` để tái tạo đúng UI đã kiểm; dựng một checkout Linux sạch #168 `7a27daa`, fetch head này nếu chưa có. Cài dependencies từ lockfile trong từng checkout. Runner ghi HEAD/tree UI thực tế; commit evidence sau này không được dùng để đổi SHA lượt đã ghi.
2. Tại repo Windows, nhận ZIP nguyên bytes vào thư mục mới (ví dụ cache ignored):

   ```powershell
   python tests/sprint7/official/receive-canonical.py C:/Users/PC/Downloads/sprint7-quan-canonical-handoff-20261124.zip frontend/node_modules/.cache/canonical-replay/handoff
   ```

3. Chạy trong WSL bằng user test, thay các đường dẫn bằng vị trí tại máy bạn. `OWNER_CONFIG` trỏ file JSON private gồm `databaseUrl` của PostgreSQL test loopback. Runner tạo DB mới, ba schema và view; không reset DB/schema cũ:

   ```sh
   node /mnt/d/my_webside/edutrack-lms/tests/sprint7/official/canonical-local.cjs \
     /home/s7an/canonical-qa-20261125 \
     /mnt/d/my_webside/edutrack-lms/frontend/node_modules/.cache/canonical-replay/handoff \
     /home/s7an/s7-canonical-replay \
     /ABS/PRIVATE/owner-config.json edutrack_s7_canonical_replay_test
   ```

4. Build frontend với API cùng origin rồi chạy browser từ Windows. Biến môi trường chỉ chọn distro/path runtime, không chứa token:

   ```powershell
   $env:VITE_API_URL = '/api/v1'
   npm --prefix frontend run build -- --manifest
   $env:S7_RUNTIME_ROOT = '/home/s7an/canonical-qa-20261125'
   $env:S7_PRIVATE_ROOT = '/home/s7an/s7-canonical-replay'
   $env:S7_WSL_DISTRO = 'EduTrack-S7-An-QA'
   node tests/sprint7/official/canonical-ui.cjs frontend/node_modules/.cache/canonical-replay/handoff frontend/node_modules/.cache/canonical-replay/new-ui-output
   node --test tests/sprint7/official/canonical-binding.test.cjs
   ```

Browser yêu cầu frontend working tree sạch; ghi UI checkout/tree SHA và compiled manifest. Runtime Linux buộc đúng SHA #168, sạch. Output và private root phải mới. Các scripts đều từ chối bytes/hash/clock lệch; không normalize dữ liệu cho qua.

Sau kiểm, dừng đúng các PID view trong `PRIVATE_ROOT/views/servers.json`; giữ DB/schema và hồ sơ private để peer tái tạo. Không gửi config, URI, access file hay token vào nhóm/Git. Các JSON/ảnh công bố ở đây chỉ chứa fixture synthetic và kết quả đã kiểm.

## File đọc nhanh

- `ui-comparison.json`: expected/actual từng nhóm UI, progress D, source/build/runner SHA, measurements và guard chỉ đọc.
- `local-api-db-replay.json`: assertion API/DB mới từ runner #168; tên acceptance/source trong file giữ nguyên output của runner.
- `verification.json`: kiểm tổng hợp, privacy/bytes/EOL và kết quả tests.
- `handoff.md`: mẫu gửi Quân/Tài/Linh; `pr-description.md`: mô tả PR theo template, dùng Refs.
