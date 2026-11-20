# An — chuẩn bị UI intake sau merge #165/#166

20/11/2026 · Refs #14, #15, #47, #48.

## Đã có

Đã đồng bộ từ main `d054b482a350ab62948d2d0b7a5cb96d3a243b5e` vào nhánh `codex/s7-an-official-ui-prep`. #165 đã merge tại `2cf2cd9`, #166 tại `d054b48`. Phần sản phẩm Frontend/Backend và migrations không đổi so với nguồn đã kiểm của An; chỉ Backend tests và tooling khác. Không có lý do chạy lại Vite11/11, Compose3/3 hoặc gán source mới cho các lượt cũ.

Nguồn kiểm trạng thái: [#165](https://github.com/edutrack-lms/edutrack-lms/pull/165), [#166](https://github.com/edutrack-lms/edutrack-lms/pull/166), [#163](https://github.com/edutrack-lms/edutrack-lms/pull/163). Tại thời điểm kiểm, #163 vẫn ở `f81fb53`, Request changes còn hiệu lực; comment Quân ngày 20/11/2026 13:33:56Z vẫn yêu cầu Linh xác nhận từng gói raw. Chưa thấy bàn giao official API/DB mới trong các nguồn này.

**Đã chuẩn bị riêng một candidate C mới để peer review**, không thay source hoặc số liệu của evidence C cũ:

| Alias adapter | Alias trong nguồn Linh | UUID mới |
| --- | --- | --- |
| mod_c1 | mod_c1 | `c1000000-0000-4000-8000-000000000000` |
| question_c1 | ques_c1 | `c2000000-0000-4000-8000-000000000001` |
| question_c2 | ques_c2 | `c2000000-0000-4000-8000-000000000002` — đã khớp từ trước |

Chỉ 8 vị trí ID/FK trong raw đổi giá trị. Đảo mapping khôi phục đúng toàn bộ rows trước đây; các counter, awarded points, scores, timestamps, fixed clock `2026-11-18T14:00:00.000Z` và hai expected payload không đổi. Các giả định tracking của C được giữ rõ trong projection, không tự chuyển thành raw đã duyệt.

[Raw C mới](C/raw.json) · [Projection và assumptions](C/projection.json) · [Manifest có mọi ID/FK đổi](manifest.json) · [Kiểm offline](offline-verification.json).

Raw cũ: `7b128a58f53c6f5ff413e470b246d2cbb37690d303a37cf32d65983ecc7c813a`.

Candidate C mới: `927d4328f716aba25f3f9c171703575c08380b71ab0aec97ee6f7eb4e775b71d`.

Đã kiểm offline: protocol intake technical hợp lệ, intake official từ chối candidate chưa độc lập; ba file tái tạo khớp byte trong cùng checkout, output cũ bị từ chối ghi đè, tất cả ID/FK và giá trị nghiệp vụ được kiểm. Tài liệu mapping được cố định LF trước parse/hash; hash byte source và hash canonical đều được ghi. Bộ verifier EOL lịch sử cũng PASS trên main tích hợp, giữ 18 artifact và bốn runner cũ.

**Trạng thái lượt này: PREPARED_NOT_EXECUTED, officialPass=0.** Chưa có lượt API/DB/UI mới cho raw C này, nên không chuyển 91 assertion API/3 nhóm UI của C cũ sang hash mới.

## Còn thiếu

| Gói | Đầu vào cần nhận | Việc của An khi nhận đủ |
| --- | --- | --- |
| AB | Linh xác nhận raw hash/clock, UUID/FK và bài std_b02 đã hoàn thành; Quân bàn giao official API/DB + view chỉ đọc | Đối chiếu module/histogram trên cùng hash/clock/source; lưu report mới |
| C | Linh xác nhận candidate mapping mới, từng tracking_started_at và raw; Quân bàn giao official API/DB | Đối chiếu video/quiz trên raw hash mới. Chưa có selected options thì chỉ nhận aggregate, chưa nhận grading all-or-nothing |
| D | Raw required/completion từng học viên và Quiz D2 lesson_id/UUID; Linh duyệt patch 10 timestamp; Quân bàn giao official API/DB | Bật cả 20 trường API và 5 nhóm UI progress D, kiểm percent/completedLessons/requiredLessons trên từng dòng; giữ timestamp strict |

Chưa suy ngược completion rows từ expected. Issue nghiệm thu giữ mở; các kết quả 160 API / 19 UI và 20 API / 5 UI pending vẫn thuộc lượt căn chỉnh cũ.

## SHA, ZIP và phạm vi kiểm

- Checkout chuẩn bị: `d054b482a350ab62948d2d0b7a5cb96d3a243b5e`; hash script chuẩn bị thực nằm trong `manifest.json`.
- Mapping source C: `f81fb53a6a8fcaa39a0f3e89d96c312f9d4c244b`, tài liệu LF SHA-256 `ca4d36c1eb864247ce5e88c99745092a78d5e62cb2fec28367a7a706043174ab`.
- Candidate gốc được pin từ commit `a9d3dfaaad0588205924465f37d9d81bca031b26`, không đọc dữ liệu lịch sử từ file working tree có thể thay đổi.
- ZIP nhận từ Quân: `sprint7-tu-campaign-20261120.zip`, SHA-256 `a8602857338ef985e4aaa047be1f8226958bf9e21df350d80163cd9f5f8e10b7`.
- [Kiểm ZIP](zip-review.json): 6/6 file khớp hash/byte length, patch check trên main PASS; ba target là monitor.py, test_monitor.py và README của process-monitor. Chỉ áp xem thử trong cache bỏ qua bởi Git; không áp patch đo tải vào nhánh sản phẩm hay nhận đã qualification.
- README của ZIP ghi gói dành cho Tú, `campaignExecuted=false` và `fullCampaignAllowedNow=false`. Host thật, monitoring, baseline/reset và ba cặp 100/1.000 VU thuộc Tú/Quân. Kiểm ZIP của An không thay qualification trên host thật; chưa chạy Python/Go controls của patch hay campaign ở lượt này.
- Không có lượt tải, seed DB hay thao tác Neon trong phần chuẩn bị UI này. Password/token/config private không được đưa vào evidence.

## Bước tiếp theo

1. An bàn giao candidate C mới cho Linh/Quân peer, cùng raw hash và mapping source. Candidate AB đã có vẫn giữ nguồn; không cần đổi hash nếu Linh xác nhận nguyên bytes.
2. Nhận từng gói raw đã duyệt và official API/DB từ Quân, gồm đúng raw hash, expected source/hash, clock, checkout/tooling SHA, actual và access view private trên máy.
3. Chỉ chạy API/UI phần thay đổi. Báo cáo mới ghi riêng expected/actual, pass/fail/skip, source SHA và evidence; không sửa nhãn hoặc số PASS lịch sử.
4. C chỉ chuyển khỏi candidate khi được peer xác nhận; D bỏ omission progress khi đủ raw. Giữ Refs #14/#15/#47/#48 cho đến nghiệm thu.

Tái tạo candidate vào thư mục mới, không cần DB/browser:

```powershell
Set-Location -LiteralPath 'D:\my_webside\edutrack-lms'
node tests/sprint7/official/prepare-c-mapping.cjs D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s7-c-mapping-new
node tests/sprint7/official/verify-source-artifacts.cjs
```

Checkout cần có git objects `a9d3dfa` và `f81fb53` (nhánh #163 của Linh). Tái tạo raw/projection giữ nguyên hash giữa các checkout; `checkoutSha` của manifest phải phản ánh checkout thực thi mới.
