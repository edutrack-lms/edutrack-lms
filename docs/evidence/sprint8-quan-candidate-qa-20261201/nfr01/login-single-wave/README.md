# Finding: 500 login đồng thời không đạt trên envelope candidate

**FAIL tại single-wave qualification**, không phải kết quả campaign20waves/3replicas và không phải campaign1.000VU của #46. Application/runtime/tooling vẫn `94b3f4127e9e34a51236275013eb861c8b98e12f`; script probe bổ sung có hash riêng trong [report](report.json), không sửa harness hoặc code sản phẩm.

| Quan sát | Kết quả |
| --- | --- |
| Tải | Một wave500POST `/api/v1/auth/login`, 500student khác nhau, password synthetic hợp lệ, TCP preconnect; không warmup |
| Concurrency | wirePeak500, có khoảng chồng lấp ở500 |
| Response trước deadline | 236HTTP200, đúng identity/tokens trong bộ nhớ, không export response body/token |
| Lỗi | **264/500 DEADLINE_EXCEEDED tại30giây**, không loại timeout khỏi samples |
| P95 quan sát | **30.037,33ms** gồm timeout; tail bị chặn ở deadline, không phải P95 hoàn thành thực của các request đã timeout |
| Request dưới500ms | 0/500 |
| Generator | Node22.23.5, event-loopP99=15,81ms; CPUuser429.840µs/system92.596µs trong capture |
| Dữ liệu/quyền | Hash cả16bảng, grants và roles không đổi |

Topology/limits như bốn profile đọc: SUT2CPU/768MiB, generator2CPU/768MiB, DB2CPU/1536MiB, Linux arm64 trên Docker Engine8logicalCPU; ghi tải nền và sampling. Không suy kết quả này thành một lượt trên máy12CPU của Tú, host bare-metal hoặc envelope chưa đo.

## Chẩn đoán có giới hạn

[Resource analysis](resource-analysis.json) trong cửa sổ capture: SUTmedian199,765%CPU (gần hạn mức2CPU), DBmedian0,305%, generatormedian0,52%. Đây là phần trăm theo quy ước100%=một logicalcore. [EXPLAIN](login-query-explain.json) sau probe dùng `users_email_key` IndexScan, execution0,832ms; đây không phải query latency dưới tải.

Mã login gọi `bcrypt.compare` trong password service và giữ **BCRYPT_COST=12**. CPU bị bão hòa cùng đường xác thực là dấu hiệu cần peer/profiling chi phí hashing/capacity; các quan sát chưa phải CPU profile chứng minh mọi thời gian nằm trong bcrypt. Không tăng pool/index hoặc hạ hash cost dựa trên phỏng đoán. Không cache kết quả xác thực, bỏ kiểm password hoặc bỏ login khỏi coverage để làm báo cáo xanh.

Sau khi client timeout, Backend có thể vẫn xử lý password work. Đã chờ drain, lưu [CPU observations](post-deadline-drain.json), lấy after-state rồi mới dừng đúng SUT/DB test riêng. Tiêu chí CPU quiet của helper là quan sát chẩn đoán, không tự chứng nhận host hoặc resource qualification của #46.

## Cần quyết định và xử lý

Tú/Quân peer bottleneck, tài nguyên và tính khả thi của SLA trên envelope được chốt. Nếu giữ login trong NFR-01, phải xử lý và đo lại đúng endpoint/envelope trước nghiệm thu; bốn readprofile đạt không che finding này. Mọi đề xuất SLA/phạm vi đăng nhập riêng cần nhóm chốt và review rõ trước khi sửa SRS/protocol; lịch sử FAIL giữ nguyên, không tự ghi fullPASS. Giữ chuẩn bảo mật mật khẩu.
