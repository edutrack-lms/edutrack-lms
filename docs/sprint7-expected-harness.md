# Tiếp nhận expected độc lập Sprint 7

Refs #47, #48, #43, #44. Comparator đã chuẩn bị; dữ liệu chính thức S7-A/B/C/D vẫn chờ Linh. Không lấy DTO mock, fixture kỹ thuật hoặc actual Backend để tạo oracle.

## Adapter và dữ liệu vào

Linh tiếp tục bàn giao raw JSON/CSV, alias mapping, phép tính tay và fixed `asOf` theo contract. Đây là định dạng **adapter cho bộ so sánh**, không thay định dạng nghiệp vụ của Linh hoặc DTO sản phẩm. Khi có raw chính thức, Quân viết/chốt adapter nạp fixture, thu actual API/DB và ánh xạ alias theo chính dữ liệu đó; phần loader còn chờ định dạng thực tế, không tự seed dữ liệu được gắn nhãn official.

Expected JSON version 1 có:

- `kind`: `INDEPENDENT_SPRINT7_EXPECTED`; `author`; `independentFromImplementation: true` sau khi peer xác nhận nguồn.
- `rawInputSha256`: hash SHA256 bộ raw canonical đã thống nhất; `asOf`: UTC ISO-8601 hợp lệ, dùng cùng clock cho fixture/API test nội bộ.
- `cases`: từng assertion có `id` duy nhất (`S7-...`), `dataset` S7-A/B/C/D, `channel` api/db/ui, `pointer` JSON Pointer vào `actual.data`, `expected` là giá trị JSON literal đã tính độc lập. Có thể thêm suffix vào case ID cho từng assertion/API/DB; giữ mapping về matrix gốc trong report nghiệm thu.

Actual version 1 có `productSha` đủ 40 ký tự hex, cùng `rawInputSha256` và `asOf`, cùng object `data`. Chỉ điền `asOf` khi lượt API đã thật sự dùng clock injection nội bộ theo contract; không gắn timestamp kỳ vọng lên response lấy bằng đồng hồ hiện tại. Không thêm query clock vào API sản phẩm. Ghi provenance UI/fixture/runner và trạng thái dirty/source hashes trong report thu actual đi kèm.

Ví dụ cú pháp ở [sprint7-expected-format.json](examples/sprint7-expected-format.json) **bị comparator từ chối có chủ đích**, vì chỉ là template, không là expected đã được Linh bàn giao.

## Chạy

```sh
node scripts/sprint7-compare-expected.cjs /private/official-expected.json /private/actual.json /reports/comparison-new.json
```

Output dùng tên mới và không ghi đè. Nếu chưa có expected file, lệnh không đọc actual, trả `PENDING_EXPECTED`, zero pass và exit 2. Source hash/asOf không khớp, thiếu oracle, ID trùng hoặc input sai trả lỗi (exit 1), không coi là kết quả so sánh hợp lệ. Assertion lệch trả FAIL/exit 1; các assertion được cung cấp đều khớp trả `COMPARISON_PASS`/exit 0.

So sánh chính xác kiểu JSON: null không bằng 0; number không bằng string; array giữ thứ tự contract. Pointer thiếu khác giá trị null, không duyệt prototype. Harness không tính lại công thức để sinh expected và không tự bỏ các trường timestamp/UUID: adapter phải ánh xạ đúng trước khi so. Assertion chọn subset phải được reviewer đối chiếu mức bao phủ; comparator không tự suy rằng toàn response đã kiểm đủ.

Report chỉ lưu ID/pointer/status/reason và metadata, không chép expected/actual payload hoặc credential. `missingDatasets` nêu bộ còn thiếu. Kể cả assertions khớp, `sprint7Acceptance` luôn `PENDING`: cần peer review tính độc lập, đủ matrix, UI/SEC/NFR/AC-11 trước khi kết luận #47.

## Việc đã hoàn thành và việc chờ

Đã có core comparator, CLI, negative tests và ca không có expected. Đã kiểm null/0/type, source/asOf mismatch, calendar invalid, thiếu pointer/oracle, ID trùng và chống ghi dữ liệu vào report.

Chờ Linh: raw/alias/công thức/expected S7-A/B trước, sau C/D. Sau đó Quân hoàn tất adapter/loader và thu actual có provenance; An đối chiếu UI, Tú tiếp nhận phần DB/security. Kết quả kỹ thuật Compose không thay bộ dữ liệu độc lập này.
