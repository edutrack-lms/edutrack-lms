# Sprint 7 — đối chiếu nguồn PR #163 qua API và view UI

Lê Nguyễn Vạn An · 19/11/2026 · Refs #14, #15, #47, #48.

## Đã có

Đã chuyển phần raw mô tả và JSON kỳ vọng của Linh thành ba gói nạp thử A/B, C và D. Mỗi gói có file raw, mapping alias, danh sách giả định, SHA-256 và clock riêng. Các giá trị kỳ vọng được trích nguyên từ năm khối JSON trong PR #163. Dữ liệu được nạp bằng runner của Quân ở chế độ `--technical`; cùng schema/reader và fixed clock được dùng để mở view UI chỉ đọc.

**Nguồn raw chuyển đổi đang chờ Linh xác nhận.** Chưa cộng lượt này thành official pass. Raw có `independentFromImplementation=false`, và runner báo `officialPass=0`. Các cột chưa được Linh cung cấp được ghi rõ trong `assumptions`; phần tiến độ khóa học của D được để chờ raw.

| Bộ | Kiểm trường API đạt / lệch / chờ | Kiểm UI đạt / lệch | Kết quả nghiệp vụ đã đối chiếu |
| --- | --- | --- | --- |
| S7-A | 46 / 0 / 0 | 3 / 0 | Cohort 0, completion null, năm bins bằng 0. |
| S7-B | 53 / 0 / 0 | 4 / 0 | Module 50% / null / 100%, năm bins 2/2/2/2/2, sampleCount 10. |
| S7-C | 91 / 0 / 0 | 3 / 0 | Watch 940 giây, 5 position samples, 1 phiên bị loại, completion 20%, proxy chọn 0_10 với share 40%. Quiz average 50, pass 33.33%, attempt 75%, câu khó nhất có success 25%. |
| S7-D | 51 / 10 / 20 | 7 / 5 | Summary 5/1/2/2, thứ tự học viên và các riskLevel/score khớp. Timestamp có khác biệt độ dài chuỗi. |
| Tổng | **241 / 10 / 20** | **17 / 5** | Đây là số assertion trường/nhóm UI, không phải số luồng E2E. |

POST/PATCH/DELETE qua cả ba view đều trả 405. Inventory 16 bảng của từng schema giữ nguyên sau lượt kiểm UI. PostgreSQL 14.25 chạy trong Docker của WSL 2. Bộ guard input của Quân đạt 10/10 trên Linux. Frontend prebuild đạt 76/76, TypeScript/Vite build thành công, Vite vẫn cảnh báo chunk lớn hơn 500 kB.

## Còn thiếu và finding cần cùng chốt

### GT-01 — file raw độc lập có hash và alias đầy đủ

PR #163 head `7ff15d1` hiện chỉ có `docs/sprint7-ground-truth.md`. Bản mô tả và expected đã có, nhưng chưa có file raw rows theo protocol intake, hash gắn với chính file raw đó, và bảng UUID cho mọi khóa ngoại/bản ghi. Bản adapter của An tạo ID ổn định cho những alias còn thiếu và ghi riêng trong projection. Nhờ Linh đối chiếu ba file raw/mapping bên dưới rồi xác nhận hoặc gửi bản raw chuẩn có hash. Việc tự đặt cờ độc lập trong adapter cần được peer xác nhận.

### GT-02 — B thiếu vị trí Quiz 3 và raw của ca 59.995%

Phần cấu trúc B liệt kê Quiz 1 và Quiz 2, nhưng bảng histogram có thêm Quiz 3. Bản nạp thử đặt Quiz 3 trong một lesson tùy chọn của Module B3 để giữ số required đã ghi. Linh cần chốt module/order/required và UUID của lesson/quiz này. `std_b02` hoàn thành 1/2 bài ở Module B1 nhưng chưa nêu bài nào; adapter chọn video và ghi giả định.

Ca điểm thô 59.995% hiện ở dạng ghi chú, chưa có câu hỏi, trọng số, answers và attempt cụ thể. Lượt này đối chiếu đúng mười cặp trong bảng điểm, còn ca grading 59.995% chờ input.

### GT-03 — C thiếu tracking timestamps và selected options

Các counter/max_position, lượt nộp và awarded points đã đủ để chuyển các aggregate chính. Adapter đánh dấu bảy phiên là tracked bằng `tracking_started_at` cố định. Nguồn chưa ghi các timestamp này và UUID selected options. Linh cần xác nhận tracking và bổ sung options/answers nếu dùng gói này nghiệm thu thuật toán chấm bài. Lượt này kiểm aggregate từ awarded points đã mô tả.

### GT-04 — D thiếu required structure và raw completion

Expected của D có `requiredLessons=2`, ba học viên có `completedLessons=1`, nhưng phần raw chưa liệt kê module/lesson, required flags và những bản ghi completed tương ứng. Adapter chỉ nạp activity video và điểm đã ghi. **20 trường courseProgress trong expected được ghi SKIP**, không dùng expected để sinh raw completion. Nhờ Linh bổ sung các hàng này.

### DTO-01 — timestamp milliseconds và microseconds

Với fixed clock `2026-11-18T12:00:00.000Z`, ví dụ case `S7-D-RISK/items/0/enrolledAt`:

| Nguồn | Giá trị |
| --- | --- |
| Expected PR #163 | `2026-10-01T00:00:00.000Z` |
| API và thuộc tính datetime trong UI | `2026-10-01T00:00:00.000000Z` |

Cả mười trường enrolledAt/lastActivityAt lệch chuỗi theo cùng mẫu. Năm nhóm kiểm timestamp UI cũng ghi FAIL. Các thời điểm tương ứng và mức cảnh báo khớp, còn phép so strict JSON giữ nguyên khác biệt này. Cần Quân và Linh chốt cách biểu diễn timestamp trong DTO/expected, có xét dữ liệu độ chính xác microsecond. Sau khi chốt, chạy lại các case D chịu ảnh hưởng.

## SHA và evidence

- UI checkout `530ae6e23e70eafa4f2706423790d6c890f0657d`, main sau merge #160. Mã sản phẩm khớp nguồn đã kiểm trước.
- Backend/tooling checkout `e2e483f63d26ba4fb8c92b6317c7f8d3f04fc26b`, nhánh `chore/QA-AC-01-sprint7-final-qa`. Backend sản phẩm và migrations khớp `0304f480429265034afaf2c07895f4eab33717dd`. [PR QA #162](https://github.com/edutrack-lms/edutrack-lms/pull/162)
- Nguồn expected `7ff15d18e57330a5bd243fad537845dd5027a583`, tài liệu SHA-256 `f8744b21ce52dc64f9186c7c56209f81f949c455c984efb6a7b2cf6180654e51`. [PR dữ liệu #163](https://github.com/edutrack-lms/edutrack-lms/pull/163)
- [Report từng assertion và giả định](comparison.json), [A/B raw](AB/raw.json), [A/B projection](AB/projection.json), [C raw](C/raw.json), [C projection](C/projection.json), [D raw](D/raw.json), [D projection](D/projection.json).
- Actual API của [A/B](AB/api.json), [C](C/api.json), [D](D/api.json) chỉ chứa DTO tổng hợp từ tài khoản synthetic. Các file access, token và connection string chỉ nằm private trong WSL.
- Các file raw và script runner của lượt này được giữ LF bằng thuộc tính Git trong hai thư mục tương ứng để hash theo byte tái tạo ổn định trên Windows.
- Ảnh [A](AB/S7-A-OVERVIEW.jpg), [B](AB/S7-B-OVERVIEW.jpg), [C video](C/S7-C-VIDEOS.jpg), [C quiz](C/S7-C-QUIZZES.jpg) và [D](D/S7-D-RISK.jpg).

| Gói nạp thử | Clock | SHA-256 raw |
| --- | --- | --- |
| AB | 2026-11-18T14:00:00.000Z | `7d72ae6581f099b82ec622ec60c343dd5b0f7d3b8375931506bce0e7e3392442` |
| C | 2026-11-18T14:00:00.000Z | `7b128a58f53c6f5ff413e470b246d2cbb37690d303a37cf32d65983ecc7c813a` |
| D | 2026-11-18T12:00:00.000Z | `c18773604cecc7c6d863d8fdb3e86c9dc9a4fe57c3fc9f34cb24dbf59b1bccb6` |

## Bước tiếp theo

1. Linh review candidate raw/mapping, bổ sung các đầu vào ở GT-01–04 và chốt hash/clock tương ứng.
2. Quân/Linh chốt DTO-01, sau đó chạy official runner và view UI trên cùng gói đã xác nhận.
3. An đối chiếu lại các case bị ảnh hưởng và bàn giao kết quả cho #14/#15/#47. Lượt [Vite 11/11](../sprint7-an-supplemental-20261112/README.md) và [Compose 3/3](../sprint7-an-compose-20261113/README.md) giữ nguyên provenance.

## Tái tạo lượt chuyển dữ liệu và xem UI

Từ checkout có refs `7ff15d1` và `e2e483f`, chạy adapter với thư mục mới:

```powershell
node tests/sprint7/official/linh-document-adapter.cjs D:/private/s7-an-input-new
$env:VITE_API_URL='/api/v1'
npm --prefix frontend run build
```

Theo [intake của Quân](https://github.com/edutrack-lms/edutrack-lms/blob/e2e483f/docs/sprint7-official-intake.md), dùng DB PostgreSQL 14 test riêng trên loopback. Nạp từng raw của AB/C/D bằng `scripts/sprint7-official-qa.cjs CONFIG OUTPUT --technical`; mỗi gói một schema mới. Config/output cùng thư mục private POSIX 0700, file 0600. Dùng `scripts/sprint7-official-serve.cjs` mở lại access của chính lượt API. Nhờ vậy API/UI có cùng raw hash, clock và inventory.

Runner của lượt này dùng distro `EduTrack-S7-An-QA`, checkout Linux `/home/s7an/official-qa`, và access files dưới `/home/s7an/s7-official-20261119`. Sau khi các view đã được mở theo ba gói:

```powershell
$env:S7_CHROMIUM_PATH='C:\Program Files\Google\Chrome\Application\chrome.exe'
node tests/sprint7/official/document-ui.cjs D:/private/s7-an-input-new D:/private/s7-an-ui-new
```

Runner ghi các chuỗi timestamp khác nhau thành FAIL và trả exit 1. Report `collectionComplete=true` xác nhận đã thu đủ ba gói. Đổi distro/path trong runner nếu tái tạo trên môi trường khác. Mọi file output cần mới để giữ lịch sử.
