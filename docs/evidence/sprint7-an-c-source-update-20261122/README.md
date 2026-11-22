# An — cập nhật candidate C theo Linh d476741

22/11/2026 · Refs #14, #15, #47, #48.

## Đã có

Đã cập nhật candidate C theo [nguồn #163 tại d476741](https://github.com/edutrack-lms/edutrack-lms/blob/d476741123bb0ab548bdf5bde10a83cbdd96a517/docs/sprint7-ground-truth.md) và comment bàn giao của Quân. Bản mới nằm riêng, không ghi đè candidate `927d4328…` hay các report trước đó.

| Thành phần | Candidate trước | Candidate mới |
| --- | --- | --- |
| Module C | `c1000000-0000-4000-8000-000000000000` | Giữ nguyên |
| Câu 1 | `c2000000-0000-4000-8000-000000000001` | `cbd91926-dc90-42fb-8d3a-89e1f580e1a6` |
| Bốn FK answers của Câu 1 | UUID Câu 1 trước | UUID Câu 1 theo `d476741` |
| Câu 2 / hardestQuestion | `c2000000-0000-4000-8000-000000000002` | Giữ nguyên |
| 7 tracking_started_at | Giá trị mặc định của candidate trước | Literal cụ thể từ bảng 5.1.1 của Linh |

| Session alias | tracking_started_at mới |
| --- | --- |
| watch_c0 | `2026-11-18T13:00:00.000Z` |
| watch_c1 | `2026-11-18T13:10:00.000Z` |
| watch_c2 | `2026-11-18T13:20:00.000Z` |
| watch_c3 | `2026-11-18T13:30:00.000Z` |
| watch_c4 | `2026-11-18T13:40:00.000Z` |
| watch_c5 | `2026-11-18T13:55:00.000Z` |
| watch_c6 | `2026-11-18T13:00:00.000Z` |

Đúng **12 trường raw** thay đổi: 1 question ID, 4 answer FKs và 7 tracking timestamps. Đảo các thay đổi khôi phục đúng mọi row candidate trước. Counter/max_position, scores/awarded_points, enrollment/cohort, fixed clock **`2026-11-18T14:00:00.000Z`**, requests và hai expected payload C giữ nguyên. `watch_c5` vẫn có counter 0, `watch_c6` vẫn thuộc học viên dropped. `started_at` và các timestamp ngoài trường tracking không được nguồn mới thay thế nên giữ giá trị candidate trước, tiếp tục được ghi là adapter defaults; không tự lấy tracking_started_at để sửa các mốc khác.

Đã kiểm offline **7/7 tests**, 0 fail/skip. Các kiểm bao gồm session thiếu/trùng, định dạng timestamp strict, student/counter/position không khớp, FK, output có sẵn bị từ chối ghi đè, tái tạo deterministic và chặn candidate chưa độc lập ở intake official. Đây là kiểm bộ chuyển đổi đầu vào, không phải số case API/UI mới.

## SHA và evidence

- Source Linh: `d476741123bb0ab548bdf5bde10a83cbdd96a517`.
- Candidate trước được đọc từ Git blob tại `756eea67d3c0bc901512b33a92a84771cf26baa5`, raw hash `927d4328f716aba25f3f9c171703575c08380b71ab0aec97ee6f7eb4e775b71d`.
- **Raw hash mới: `fe0447ff52fb74009f878d6dfeb5b5bbe495fc988e9fafa697593ec4af85b9ef`.**
- Source document được cố định LF trước parse/hash; Git blob source, canonical source và [artifact LF công bố](source.md) cùng SHA-256 `9bee784a3575c37d28964f7f95f9b18232b770c31db3d83228adc9b2ec252706`. Không đổi EOL của raw để làm khớp hash.
- Checkout chuẩn bị: `756eea67d3c0bc901512b33a92a84771cf26baa5`; hash script thực thi được ghi riêng trong [manifest](manifest.json). Commit evidence sau đó không thay source SHA của lượt chuẩn bị.
- [Raw C](C/raw.json), [projection và assumptions](C/projection.json), [12 thay đổi và alias/source rows](manifest.json), [kiểm offline](offline-verification.json).

## Còn pending

**PREPARED_NOT_EXECUTED; officialPass=0.** Candidate mới chưa có lượt official API/DB/UI cùng raw hash. Giữ `independentFromImplementation=false` cho tới khi gói raw được peer chốt theo đúng bytes; không dùng việc có đầu vào mới để chuyển trạng thái thành PASS.

D đã có nguồn required/progress trong mục 6.2.1 của Linh, kể cả những dòng chỉ rõ không tồn tại row. Quân phụ trách chuyển đổi và chạy official API/DB rồi bàn giao An view/actual cùng hash/clock. **20 trường API và 5 nhóm UI progress D pending trong report cũ giữ nguyên**, chờ kết quả lượt mới. Không nạp D từ expected hoặc tự ghi nghiệm thu.

C chỉ kiểm aggregate từ `awarded_points`; selected options vẫn thiếu nên chưa nhận đã kiểm thuật toán grading all-or-nothing. Các nguồn C cũ (`7b128a58…`, `927d4328…`), lượt Vite11/11 và Compose3/3 giữ nguyên hash/kết quả/provenance.

## Tái tạo và bước tiếp theo

Từ checkout có Git objects `756eea6` và `d476741`, chọn output mới:

```powershell
Set-Location -LiteralPath 'D:\my_webside\edutrack-lms'
node tests/sprint7/official/prepare-c-source-update.cjs D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s7-c-source-new
node --test tests/sprint7/official/prepare-c-source-update.test.cjs
```

Raw/projection/source giữ byte ổn định khi tái tạo. `checkoutSha` trong manifest ghi đúng checkout thực thi, có thể khác khi tái tạo sau commit. Chỉ tài liệu source được chuyển CRLF→LF trước parse/hash, không normalize timestamps của DTO.

An bàn giao raw hash mới cho Quân/Linh chốt. Khi Quân gửi official API/DB + raw/expected hashes + clock + backend/tooling SHA + view private, An kiểm UI phần C/D tương ứng và ghi report/ảnh mới. Tiếp tục giữ Refs #14/#15/#47/#48; không chạy lại các luồng cũ chỉ vì đổi tài liệu/candidate.
