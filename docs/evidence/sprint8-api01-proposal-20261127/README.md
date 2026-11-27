# API-01 proposal — source và kiểm tài liệu

Refs #49 #46 #50 #51. [Contract và ma trận kiểm quyền](../../sprint8-api01-contract-proposal-20261127.md), [OpenAPI nháp](../../proposals/sprint8-api01.openapi.yaml), [intake Tú/Tài](../../sprint8-peer-intake-20261127.md).

`verification.json` ghi merge/source, kiểm cấu trúc YAML/ref/examples/local links, checksum ZIP Tú và bản nguồn lịch sử. `manifest.json` băm các file giao trong lượt này. Các kiểm này là **document/source validation**, không phải kiểm endpoint hoặc JSON Schema/OpenAPI conformance đầy đủ; không có dependency validator mới được cài.

Nguồn sản phẩm main `7d67f35ebb909b28de36bac568e6e3e094ba7158` đã merge #172. Runtime/frontend/migrations/canonical SRS/OpenAPI và cả hai harness được giữ nguyên. Hai tài liệu Sprint7 sửa sẵn và toàn bộ file untracked trước lượt này được giữ nguyên byte.

Đề xuất bổ sung hai operation vẫn chờ peer quyết định và implementation riêng; API-01 chưa được đóng. Không chạy lại Backend/UI/official API-DB hoặc controls/checker lịch sử cho một thay đổi tài liệu. CI của PR mới, nếu chạy, ghi đúng source riêng và không thay benchmark.

Không có host/preflight/qualification mới, không chạy 500 request hoặc 1.000 VU, không backup/restore/deploy hay thao tác DB. NFR-01/NFR-05 vẫn NOT_EVALUATED. Nguồn campaign #46 đã gửi nhóm là `b521e7f676bf465a30ca0bcf47df2c0992fd1701`, không trôi theo main sau #172.
