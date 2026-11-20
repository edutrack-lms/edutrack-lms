# Bổ sung metadata CRLF/LF sau review 06c3fe3

Lê Nguyễn Vạn An · 20/11/2026 · Refs #14, #15, #47, #48.

Đây là bổ sung nguồn artifact bằng kiểm offline, không phải lượt chạy API/UI/DB mới. Các report, raw, projection, clock, assertion, runner và hash lịch sử tại `06c3fe3403db353b1df64e26e39ebeee3f6ee71f` giữ nguyên. Kết quả 160 API / 19 nhóm UI đạt và 20 API / 5 UI progress D đang chờ vẫn thuộc lượt đã ghi, `officialPass=0`.

## Phân biệt hai loại bytes

`source.documentSha256` và `source.documents[].afterSha256` trong manifest/projection/report cũ là hash **bytes CRLF của snapshot được dùng khi chạy**. Sau đó Git lưu artifact Markdown dưới LF theo `.gitattributes`. Vì vậy hash blob GitHub khác hash source lúc chạy; không thay hash cũ bằng hash LF.

[Manifest bổ sung](source-artifact-manifest.json) tách `runSourceBytes` và `publishedArtifactBytes` cho cả ba tài liệu. Mỗi bên có SHA-256, độ dài bytes và số lượng CRLF/LF/bare CR. `base` ghi commit/hash blob trước patch; `patch` giữ hash bytes gốc, không đổi xuống dòng.

| Tài liệu sau patch | Bytes CRLF dùng lúc chạy | Bytes LF của artifact |
| --- | --- | --- |
| Contract | `f859c0ee…14c57cf` · 18.420 bytes | `9db42162…859393c` · 18.270 bytes |
| OpenAPI | `ac5b204c…c0e09f4` · 88.858 bytes | `ca76f5e4…3e60ee5` · 86.028 bytes |
| Ground truth / expected | `630e5ec1…428856` · 39.235 bytes | `16d40a57…fefce8` · 38.624 bytes |

Hash LF của expected được đối chiếu trực tiếp với blob `expected-source.md` tại `06c3fe3`, không chỉ với working copy Windows. Contract/OpenAPI sau patch trước đây chỉ có hash nguồn trong manifest; bổ sung bản [Contract LF](source-artifacts/sprint7-contract.md) và [OpenAPI LF](source-artifacts/openapi-spec.yaml) để review đủ ba artifact. Đây là snapshot bằng chứng của patch đang chờ Linh xác nhận, không thay thế contract/OpenAPI trong thư mục sản phẩm.

## Phép chuyển đổi và kiểm offline

Chỉ thay cặp byte `0D 0A` bằng `0A`. Giữ nguyên mọi byte khác, UTF-8, trạng thái không BOM và có/không newline cuối file. Ba tài liệu nguồn có CRLF thuần, không có bare CR. Phép ngược thay `0A` bằng `0D 0A` khôi phục đúng hash bytes đã chạy.

`verify-source-artifacts.cjs` tái dựng ba tài liệu từ blob base và patch được pin tại commit lịch sử. Lệnh apply của phép tái dựng dùng `core.autocrlf=false` và `core.eol=lf` riêng cho tiến trình, nên LF đã cố định **trước khi parse/hash**. Script kiểm:

- Hash và bytes LF tái dựng khớp artifact công bố; chuyển ngược khớp cả ba hash source CRLF lịch sử.
- Năm khối expected JSON không đổi qua phép chuyển CRLF/LF; expected trong projection AB/D, raw hashes và clock vẫn khớp lượt cũ.
- Cả 18 artifact cũ và hash của bốn runner cũ giữ nguyên. Git clean filter của từng artifact tạo đúng blob; EOL của ba artifact công bố được pin LF.
- `officialPass` và toàn bộ số pass/fail/skip trong report cũ giữ nguyên.

Chạy từ repository, không cần Docker/WSL/browser hoặc truy cập mạng:

```powershell
Set-Location -LiteralPath 'D:\my_webside\edutrack-lms'
node tests/sprint7/official/verify-source-artifacts.cjs
```

Xem [kết quả kiểm offline](source-artifact-verification.json). Script chỉ tạo thư mục tái dựng mới trong cache bị Git bỏ qua; không sửa report hay nguồn lịch sử, không stage/commit/push và không sửa Git config toàn cục.

Các lượt nhận expected tiếp theo cần cố định LF cho snapshot trước parse/hash, đồng thời ghi rõ hash bytes dùng khi chạy và hash artifact công bố. Adapter căn chỉnh cũ được giữ nguyên để bảo toàn hash runner và khả năng tái tạo lượt CRLF đã bàn giao. Đây là chuyển EOL của tài liệu bằng chứng; phép so DTO/timestamp vẫn strict.

## Bàn giao cho Quân

@Quân, mình đã bổ sung manifest phân biệt hash bytes source CRLF dùng lúc chạy và hash artifact LF công bố cho cả ba tài liệu. Phép chuyển byte có thể đảo ngược; expected-source LF khớp blob `16d40a57…fefce8`, source CRLF cũ vẫn giữ `630e5ec1…428856`.

Đã kiểm offline: 3/3 tài liệu, 5 payload expected không đổi, 18 artifact lịch sử và bốn runner cũ giữ nguyên; raw/clock/assertion không đổi. Không chạy lại API/UI/DB. Kết quả nghiệm thu vẫn chờ Linh xác nhận raw/mapping, patch timestamp và completion D; C giữ nguồn candidate cũ và giới hạn chưa kiểm grading, `officialPass=0`.

Delta nằm ở `source-artifact-manifest.json`, `source-artifact-verification.json`, `eol-provenance.md`, hai snapshot LF trong `source-artifacts/` và verifier offline. Mình sẽ gửi head mới sau khi commit/push để Quân review delta.
