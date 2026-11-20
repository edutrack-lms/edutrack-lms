# Sprint 7 — căn chỉnh timestamp và mapping Quiz 3

Lê Nguyễn Vạn An · 20/11/2026 · Refs #14, #15, #47, #48.

## Đã có

Lượt bổ sung sau review #165 tại `436f8ba`. Expected lấy từ #163 head `f81fb53`, áp đúng patch Quân bàn giao trong một snapshot riêng. Patch đang chờ Linh review, chưa được xem là expected chính thức đã duyệt. Contract/OpenAPI và tài liệu ground truth trong checkout sản phẩm không bị ghi đè; [patch gốc](timestamp-alignment.patch), [snapshot expected sau patch](expected-source.md) và [hash trước/sau từng tài liệu](intake-manifest.json) được lưu để peer đối chiếu.

Adapter xác minh patch SHA-256 trước khi tạo output. Năm payload trước patch phải khớp nguyên với nguồn lịch sử; sau patch chỉ được thay đúng 10 literal timestamp của D. `generatedAt` giữ 3 chữ số phần giây; `enrolledAt` và `metrics.lastActivityAt` Risk giữ 6. Comparator và thuộc tính `datetime` trong UI vẫn so strict, không qua Date hoặc normalize để bỏ microsecond.

A/B có raw/hash mới: Quiz 3 là optional của Module B2, dùng UUID lesson Linh công bố tại `f81fb53`. Các lesson A/B có UUID đầy đủ mới cũng được đồng bộ FK. Số required của B vẫn là **2 / 0 / 1** và histogram vẫn có 10 cặp, mỗi bin 2 mẫu. Bản B3 lịch sử giữ nguyên.

| Phạm vi chạy mới | API đạt / lệch / chờ | UI đạt / lệch / chờ |
| --- | --- | --- |
| S7-A/B | 99 / 0 / 0 | 7 / 0 / 0 |
| S7-D | 61 / 0 / 20 | 12 / 0 / 5 |
| Tổng lượt mới | **160 / 0 / 20** | **19 / 0 / 5** |

Đã bổ sung assertion tiến độ hiển thị cho từng học viên D. Vì raw completion chưa đủ, cả 5 assertion UI này được ghi SKIP với expected/actual và lý do, cùng 20 trường API đang chờ. Khi nhận raw hoàn chỉnh, projection cần bỏ omission tương ứng để bật cả API và UI; không dùng expected để tạo progress đầu vào.

**C được tái dùng** từ lượt [19/11](../sprint7-an-ground-truth-20261119/README.md): 91 assertion API và 3 nhóm UI đạt ở phạm vi candidate cũ. Không nhận C đã chuyển sang mapping mới hoặc đã kiểm grading. Các lượt [Vite 11/11](../sprint7-an-supplemental-20261112/README.md) và [Compose 3/3](../sprint7-an-compose-20261113/README.md) cũng giữ nguyên nguồn.

Frontend prebuild đạt **76/76**, production build thành công, vẫn có cảnh báo bundle lớn hơn 500 kB. Hai schema mới chạy trên PostgreSQL 14.25 test riêng trong Docker/WSL; POST/PATCH/DELETE qua view trả 405 và inventory 16 bảng mỗi schema không đổi sau UI. Token và kết nối DB chỉ lưu private trên máy.

Kiểm chứng âm tính trên chính view D: khôi phục expected timestamp 3 chữ số và bật tiến độ khi raw còn thiếu. Runner trả exit 1, bắt đúng 10 lỗi timestamp API, 5 nhóm timestamp UI, 11 trường tiến độ API khác expected và 5 dòng tiến độ UI khác expected. Đây là lỗi có chủ đích để xác minh comparator; không cộng vào số FAIL của lượt căn chỉnh. Xem [negative control](negative-control.json) và [verification](verification.json). Adapter lịch sử tái tạo 6 file raw/projection khớp byte; patch bị sửa một byte bị từ chối trước khi tạo output.

## Còn thiếu

- Linh review patch timestamp và xác nhận raw/mapping với đúng hash. `officialPass=0`; chưa có lượt official API/DB/UI.
- B: `std_b02` completed video hay quiz trong Module B1; các quiz UUID còn dạng rút gọn trong tài liệu. Ca 59.995% đã có phép tính 11999/20000, nhưng vẫn thiếu questions/options/answers/attempt cụ thể để kiểm grading.
- C: tracking timestamps và selected options/UUID còn chờ xác nhận. Evidence cũ chỉ nhận aggregate từ awarded points.
- D: tài liệu mới đã liệt kê video và Quiz 1 bắt buộc, nhưng chưa có các hàng completion theo học viên; Quiz D2 và một số UUID vẫn chưa đầy đủ. Lượt timestamp này giữ raw D cũ, nên **20 API + 5 UI progress vẫn pending**.
- #165 được Approve ở head `436f8ba` cho phạm vi sơ bộ; phần bổ sung này cần peer review lại sau khi An commit/push. Giữ Refs, chưa đóng issue nghiệm thu.

## SHA và evidence

- UI checkout thực thi: `436f8ba89affc68e9e632ee5103d035c1aac71a8`. Hai runner mới/sửa chưa commit; hash byte thực nằm trong [comparison](comparison.json).
- Backend/tooling checkout thực thi: `e2e483f63d26ba4fb8c92b6317c7f8d3f04fc26b`. Backend product tương ứng `0304f480429265034afaf2c07895f4eab33717dd`.
- Main được kiểm đối chiếu: `640cb76f1c677379838b7bdbb9c8644de87d737f`. Không có delta frontend, backend hoặc migrations so với các nguồn thực thi nêu trên; không gắn nhãn lượt chạy thành checkout main mới.
- Expected base: `f81fb53a6a8fcaa39a0f3e89d96c312f9d4c244b` + patch SHA-256 `034c19b64d8b728dcada6bbb469158ab0f50ccfe841dded1b49cca185fc5f169`.
- Expected document sau patch SHA-256: `630e5ec13f7cb007f2bfd73c72b71ba42ec09e65adda1fb96faccda6a4428856`.

| Gói | Clock | Raw SHA-256 | Nguồn |
| --- | --- | --- | --- |
| AB | `2026-11-18T14:00:00.000Z` | `8a59640f1dc42fa8bd3af8f76d1105d4b0be59743a63255ee9de12d51ab13af5` | Mapping B2/lesson UUID mới; chạy schema mới |
| C | `2026-11-18T14:00:00.000Z` | `7b128a58f53c6f5ff413e470b246d2cbb37690d303a37cf32d65983ecc7c813a` | Tái dùng evidence 19/11, không chạy lại |
| D | `2026-11-18T12:00:00.000Z` | `c18773604cecc7c6d863d8fdb3e86c9dc9a4fe57c3fc9f34cb24dbf59b1bccb6` | Raw cũ, expected timestamp mới; chạy schema mới |

Raw, projection và actual: [AB raw](AB/raw.json), [AB projection](AB/projection.json), [AB API](AB/api.json), [D raw](D/raw.json), [D projection](D/projection.json), [D API](D/api.json). Ảnh: [S7-A](AB/S7-A-OVERVIEW.jpg), [S7-B](AB/S7-B-OVERVIEW.jpg), [S7-D](D/S7-D-RISK.jpg). Các ảnh D vẫn phản ánh tiến độ candidate chưa đủ raw, không phải nghiệm thu progress.

## Bước tiếp theo

1. An commit/push phần bổ sung và nhờ Quân/Linh review delta của #165. Không sửa hay đổi nhãn FAIL trong evidence cũ.
2. Linh xác nhận từng gói raw/hash, bổ sung các dữ liệu còn thiếu và duyệt expected timestamp. Tiếp tục giữ ba gói AB/C/D, clocks 14Z/14Z/12Z.
3. Quân chạy official API/DB trên gói đã duyệt; An kiểm UI cùng hash/clock/source, bật đầy đủ progress D sau khi có raw. Chỉ chạy phần chịu ảnh hưởng.

Tái tạo adapter từ checkout có refs `7ff15d1`, `f81fb53`, `436f8ba`, `e2e483f`, chọn thư mục output **mới** bên trong checkout:

```powershell
Set-Location -LiteralPath 'D:\my_webside\edutrack-lms'
node tests/sprint7/official/aligned-intake.cjs D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s7-aligned-input-new D:/my_webside/edutrack-lms/docs/evidence/sprint7-an-alignment-20261120/timestamp-alignment.patch
$env:VITE_API_URL='/api/v1'
npm --prefix frontend run build
```

Theo intake của Quân tại checkout `e2e483f`, nạp raw AB/D bằng `scripts/sprint7-official-qa.cjs CONFIG NEW_OUTPUT --technical` vào PostgreSQL test riêng. Config/raw/output nằm ngoài checkout Linux, thư mục 0700/file 0600. Mỗi gói dùng schema mới, không sửa schema lịch sử. Dùng `scripts/sprint7-official-serve.cjs ACCESS NEW_UI_PRIVATE` để mở đúng access của lượt API vừa chạy. Trong lượt này dùng distro `EduTrack-S7-An-QA`, checkout `/home/s7an/official-qa`, private root `/home/s7an/s7-alignment-20261120`, với `AB-api/actual.private.json`, `AB-api/comparison.json`, `AB-api/access.private.json`, `AB-ui.private.json` và tương tự cho D.

```powershell
$env:S7_CHROMIUM_PATH='C:\Program Files\Google\Chrome\Application\chrome.exe'
node tests/sprint7/official/document-ui.cjs D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s7-aligned-input-new D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s7-aligned-ui-new --packs=AB,D --private-root=/home/s7an/s7-alignment-20261120
```

Để tái tạo negative control, sao chép input sang thư mục mới, giữ nguyên raw D, chỉ bỏ `projections[0].omitted` trong D projection và đưa đúng 10 timestamp expected về literal 3 chữ số của nguồn lịch sử. Chạy UI runner với `--packs=D` trên cùng view read-only, chọn output riêng. Kỳ vọng exit 1 với counts và phân loại lỗi đã lưu trong `negative-control.json`; không dùng input này cho nghiệm thu.
