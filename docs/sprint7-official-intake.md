# Nhận và kiểm expected Sprint 7

Refs #43, #44, #47, #48, #14, #15. Chủ trì: Quân; nguồn expected: Linh; UI: An; DB/peer: Tú. Tooling đã thực thi trên PostgreSQL riêng; chưa có bộ official S7-A/B/C/D trong lượt này.

> Cập nhật 22/11/2026: #163 đã merge. Quân đã đối chiếu đầy đủ payload A/B/C/D với nguồn merged, gồm progress D. Kết quả và giới hạn mới tại §5; các mô tả Pending của lượt cũ giữ nguyên nguồn lịch sử.

## 1. Gói Linh bàn giao

Bàn giao A/B trước, C/D sau để kiểm song song. Mỗi gói gồm raw nguồn, bảng alias → UUID, công thức/tính tay, fixed `asOf`, JSON raw rows để nạp và expected assertions. Hai gói có thể dùng hai schema độc lập. Không lấy output Backend hoặc fixture của Quân để điền expected. Quân có thể chuyển CSV/alias sang JSON; Linh đối chiếu lại từng hàng, FK, timestamp và phép tính trước khi nhận là nguồn độc lập.

Raw rows version 1 có:

| Trường | Quy tắc |
| --- | --- |
| `kind` | `SPRINT7_RAW_ROWS` khi gói đã sẵn sàng; template bị từ chối |
| `author`, `independentFromImplementation` | Tên nguồn và `true` sau peer xác nhận; cờ tự khai không thay peer review |
| `asOf` | UTC ISO hợp lệ, ví dụ `2026-11-18T00:00:00.000Z`; timestamps dữ liệu phải được ghi rõ, tránh default NOW làm lệch biên |
| `datasets` | Một phần hoặc đủ `S7-A`/`S7-B`/`S7-C`/`S7-D` |
| `tables` | Hàng theo cột schema 001–006; cùng tập cột trong một bảng; tối đa 50.000 hàng/gói |
| `requests` | Tối đa 500 GET được khai báo; không nhận SQL, URL tùy ý hoặc mutation |

Các bảng được nạp theo FK: `users`, `courses`, `modules`, `lessons`, `video_assets`, `quizzes`, `questions`, `options`, `enrollments`, `submissions`, `answers`, `answer_options`, `lesson_progress`, `watch_sessions`. Không nạp audit/snapshot. Cột được đối chiếu catalog trước INSERT, giá trị bind parameters. Khai báo UUID cố định cho mọi `id`; `answer_options` dùng khóa ghép hiện có. Bảng không cung cấp giữ rỗng. Dữ liệu user là synthetic; view cấp token test nội bộ nên không cần dùng password thật.

Mỗi request gồm `id` chữ hoa dạng `S7-B-OVERVIEW`, `dataset`, `endpoint` (`overview`/`videos`/`quizzes`/`risk`), `courseId`, `actorId` thuộc users hoặc `null` cho guest. `query` là mảng cặp chuỗi, ví dụ `[["page","2"],["limit","10"]]`; giữ được repeated query cho negative cases. Template: [raw-format](examples/sprint7-raw-format.json), [expected-format](examples/sprint7-expected-format.json). Cả hai cố ý chưa phải official.

Expected dùng protocol [comparator](sprint7-expected-harness.md). `rawInputSha256` là SHA256 đúng file raw rows sau ánh xạ và peer kiểm; `asOf` phải giống từng ký tự. Không format lại raw sau khi hash. Chọn pointer theo actual thu được:

```text
/api/S7-B-OVERVIEW/status
/api/S7-B-OVERVIEW/body/modules/0/completionRate
/api/S7-D-RISK/body/generatedAt
/db/counts/enrollments
/db/inventoryUnchanged
```

Giữ mapping assertion → case matrix, alias → thứ tự sort/UUID. Mọi giá trị expected phải được tính độc lập trước khi đối chiếu. Không tự bỏ timestamp, UUID hoặc đổi null thành 0. Assertion `ui` được chuyển cho An; runner API không nhận chúng là PASS.

## 2. Quân chạy API/DB

Chuẩn bị PostgreSQL **test mới trên loopback**, DB tên `edutrack_s7_<alias>_test`; không dùng Neon, DB ứng dụng hoặc URI có query override. Connection owner test cần tạo schema/role. Dùng thư mục ngoài repo mode 0700; các file input/config mode 0600, thuộc người chạy. Config JSON gồm ba trường `databaseUrl`, `rawFile`, `expectedFile` với đường dẫn tuyệt đối; URI và mật khẩu chỉ nằm private.

```sh
node scripts/sprint7-official-qa.cjs /ABS/PRIVATE/config.json /ABS/PRIVATE/new-api-report
```

Runner tạo schema `s7_quan_official_<random>` và reader riêng, áp nguyên 001–006 rồi INSERT các hàng cùng transaction. Migration hiện hữu có transaction riêng; lỗi nạp không ghi một phần raw. Schema mới bị lỗi vẫn giữ để điều tra, không reset schema cũ. Bốn GET chạy bằng reader SELECT-only, transaction mặc định READ ONLY/UTC và clock injection qua app factory. Inventory 16 bảng trước/sau phải khớp. Không thêm query clock vào API sản phẩm.

Từ bản sửa [source binding19/11](sprint7-qa-source-binding-20261119.md), raw và expected mỗi nguồn được capture một lần qua guard private/no-follow/size/mode; parse và hash đúng cùng bytes trong bộ nhớ. `sourceExpectedSha256` không đọc lại file cuối lượt. File đổi sau capture không đổi nguồn đã nạp/so sánh; nếu oracle bind bytes khác thì từ chối trước tạo schema/mở DB. Không suy rằng đường dẫn file còn giữ cùng nội dung sau lượt kiểm.

Output private: `actual.private.json` (payload), `access.private.json` (reader credential), `comparison.json` (summary/provenance). Không gửi cả thư mục lên Git/nhóm. Chỉ công bố report đã kiểm dữ liệu nhạy cảm; đối chiếu phạm vi assertion trước khi kết luận. Thiếu expected → `PENDING_EXPECTED`, exit 2, zero pass, **không mở DB**. Sai input → lỗi trước nạp. Assertion lệch → exit 1. Mọi assertion đã cung cấp khớp → `COMPARISON_PASS`; acceptance Sprint 7 vẫn PENDING tới khi đủ UI/matrix/peer/NFR.

`--technical` là chế độ thu fixture thử, luôn zero official passes. Lượt chính thức yêu cầu runtime Backend/migrations đã commit và ghi manifest bytes thực tế; không gắn kết quả working tree vào SHA tương lai.

## 3. An kiểm UI cùng fixture/clock

```sh
node scripts/sprint7-official-serve.cjs /ABS/PRIVATE/new-api-report/access.private.json /ABS/PRIVATE/new-ui-access.json --port=5179
```

Server loopback kiểm runtime manifest và inventory trước khi mở, dùng reader/fixed clock của lượt API, chỉ cho GET/OPTIONS; POST/PATCH/DELETE bị 405. `new-ui-access.json` chứa origin và token synthetic theo actor, giữ private. An cấu hình proxy development `/api` tới origin này, dùng token trong browser test context rồi mở UI; không lưu token trong repo, ảnh hoặc log. Ghi commit UI thực tế, source hashes/dirty state, raw hash/asOf và ID assertion UI. Đóng server bằng Ctrl-C sau kiểm. View này chỉ dùng đối chiếu Analytics/Risk; ba luồng ghi E2E dùng Compose test riêng.

Nếu bytes Backend đổi hoặc fixture inventory đổi, view từ chối khởi động; thu lại actual bằng schema mới. Nếu tìm thấy sai khác, ghi ID/input/expected/actual/source rồi phân loại công thức, adapter hay sản phẩm; không sửa oracle cho khớp output.

## 4. Tái tạo kiểm hạ tầng

```sh
node --test backend/tests/sprint7-official-input.test.js
node tests/sprint7/official/runner.integration.cjs /ABS/PRIVATE/database.json /ABS/PRIVATE/new-infrastructure-report
```

`database.json` chỉ có `databaseUrl` của DB test riêng như trên. Lượt integration dùng dữ liệu synthetic và mock oracle để kiểm loader/comparator/view; **không chứng minh các công thức S7 đúng theo Linh**. POSIX Mac/Linux, Node 22+ và backend dependencies đã cài. Giữ output và schema test để peer đối chiếu; không xóa dữ liệu lịch sử.

## 5. Đối chiếu nguồn merged — Quân, 22/11/2026

Nguồn Linh: main `b3173bbb8a45d72801d581851742b26e8f87049e`, ground-truth SHA256 `07ef924240f8f5edc7b47341c8bf553e5e293e84feab2623d163cfc828b90bc6`. Không còn áp patch timestamp riêng vào oracle. Backend runtime/migrations có bytes không đổi từ product `0304f48`; checkout thực thi là `b3173bb` cộng tooling mới có hash trong report, không gán lượt chạy cho commit tương lai.

Đã chạy 5 GET trên 3 schema mới trong PostgreSQL 14 test riêng, Node 24.19.0. [Report](evidence/sprint7-quan-source-comparison-20261122/report.json) ghi **298/298 assertion khớp**: 268 assertion API (gồm 5 HTTP status, 5 whole-payload và 258 leaf assertions) và 30 assertion DB về số hàng/inventory. Ngoài ra **28 kiểm tra SQL** đối chiếu các cột raw với dữ liệu thực nạp, gồm completed counts D. Inventory count/hash của 16 bảng/schema giữ nguyên qua GET. Các nhóm không phải tổng số test duy nhất và không được cộng vào regression.

- A/B giữ nguyên các hàng nghiệp vụ từ candidate đã bàn giao; metadata nguồn được ghi lại nên có hash raw mới.
- C dùng module `c1000000-0000-4000-8000-000000000000`, Question 1 `cbd91926-dc90-42fb-8d3a-89e1f580e1a6` và bảy tracking timestamps từ nguồn merged. `started_at` được đặt bằng tracking timestamp cho fixture mới; đây là lựa chọn chuyển đổi cần peer kiểm, không sửa evidence cũ. Không kiểm grading cấp options bằng aggregate awarded_points.
- D có đúng 10 hàng progress thực; không tạo hàng cho `std_d4/les_d_v1` và `std_d5/les_d_q1`. Video/Quiz 1 required; Quiz 2 optional. Đã so đủ 20 trường courseProgress, không bỏ qua timestamp hoặc UUID.
- Raw mới vẫn `independentFromImplementation=false`, transcription peer review Pending; expected chỉ được chép từ JSON độc lập của Linh, không lấy từ actual Backend. **officialPass=0** cho tới khi peer nhận gói chuyển đổi và hoàn tất quy trình chính thức. `SOURCE_COMPARISON_PASS` không đồng nghĩa toàn bộ Sprint 7 PASS.

Các file raw/expected/actual công bố đều synthetic, không chứa access file hoặc credential. Gói [manifest](evidence/sprint7-quan-source-comparison-20261122/manifest.json) liên kết đúng bytes, source và clock. An/Tài có thể tái tạo từng gói trên DB local riêng; không thể dùng connection reader loopback của máy Quân từ máy khác.

Tái tạo:

```sh
node --test tests/sprint7/official/merged-source-intake.test.cjs
node tests/sprint7/official/merged-source-intake.cjs /ABS/PRIVATE/new-intake
# Tạo config.private.json mode 0600 cho từng AB/C/D theo §2, bằng DB test riêng.
node tests/sprint7/official/merged-source-check.cjs /ABS/PRIVATE/new-intake /ABS/PRIVATE/new-report
```

Runner mới luôn dùng collection technical và báo trạng thái peer Pending. Sau khi Linh/Tài review từng raw/expected cùng hash/clock, lưu xác nhận theo [peer handoff](evidence/sprint7-quan-source-comparison-20261122/handoff.json), rồi chạy quy trình official §2 trên input đã duyệt; mọi thay đổi bytes/metadata phải cập nhật binding hash, không sửa artifact lịch sử tại chỗ. An kiểm UI với đúng gói được nhận. Chưa dùng kết quả mới để đóng #14/#15/#43/#44/#47/#48 hoặc nhận NFR-05 PASS.

## 6. Quyết định gói dùng chung và tích hợp — 24/11/2026

Quân chọn **nguyên bytes của ba gói AB/C/D trong #168** làm đầu vào bàn giao chung, có hash/clock/expected/actual tại [canonical-inputs.json](evidence/sprint7-quan-closeout-followup-20261124/canonical-inputs.json). Đây là quyết định về UUID/metadata và đầu vào kiểm, chưa phải lời xác nhận peer của Linh. Không đổi `independentFromImplementation=false` trong raw lịch sử và không tăng `officialPass` trước khi review.

Đã đối chiếu candidate C/D từ #169: C chỉ khác author và bảy started_at; D chỉ khác author và mười UUID progress. Không có khác biệt giá trị nghiệp vụ progress. [Delta từng trường](evidence/sprint7-quan-closeout-followup-20261124/an-cd-peer-delta.json) giúp Linh/An/Tài kiểm một lần. Chốt UUID synthetic của #168 để không sinh bộ thứ ba; C started_at bằng tracking_started_at như giả định đã công khai ở §5. Candidate và các lượt evidence cũ của An giữ nguyên nguồn, không sửa hash để hợp với lựa chọn mới.

Linh xác nhận từng key AB/C/D, rawSha256, expectedSha256, asOf và mapping/defaults; sửa input nếu có sai khác thật. Sau peer, Quân tạo **file input mới** với khai báo độc lập đã được nhận và expected binding hash tương ứng, giữ nguyên các assertion từ nguồn Linh, rồi chạy runner §2. Không dùng cờ tự khai thay chứng cứ review. An có thể chuẩn bị/chạy đối chiếu UI trên gói chung ngay, nhưng report vẫn ghi Pending peer cho tới khi có xác nhận; Tài thực hiện replay độc lập và tổng hợp 11 AC/3 E2E.

Khi chạy ở máy khác, dựng PostgreSQL test riêng và nạp đúng file raw của gói chung. Chạy `merged-source-check.cjs` như §5 để có actual/schema và access.private.json trên chính máy đó; sau đó dùng `sprint7-official-serve.cjs` như §3. Không gửi access file, token hoặc connection URL của máy Quân lên nhóm; URL loopback của máy Quân không phải view dùng được từ máy An/Tài. View technical cũng không tự trở thành official khi đổi tên file.

Main sau #167/#169 là `5b4198a81bb556893ad02cfa7d78a45df03208de`. #167 đã Approve/merge công cụ; #169 đã Approve/merge code/UI polish và candidate theo Refs, không đóng issue nghiệm thu. Review local #169 đạt82/82,buildPASS,lint0errors/11warnings; không nhận là rerun53browser/Compose. Nhánh #168 đã merge main mới, vẫn cần một thành viên khác Approve; Quân không tự duyệt PR của mình. Kết quả298/298 và28SQL ngày22/11 giữ đúng nguồn, không gắn thành lượt official mới ngày24/11.

Host tải thật vẫn chưa truy cập được trong phiên này. Tú cần khôi phục/chỉ định host Linux theo profile đã chốt, xác minh lại actual PID/start/cgroup/process trees/monitoring/baseline rồi mới qualification và sáu run. Không thay host bằng máy Mac/Docker khác rồi gắn kết quả vào envelope2CPU/8GiB cũ. #50/#51 vẫn là gate rollout riêng, không chặn nghiệm thu chức năng Compose local và không cho phép tự apply lên Neon.
