# Tú review thiết kế PR #151

Head đã đọc: `6bc3a483f6b7004f6e7b3436ada6fe028c098bfb`; baseline `1fa32e5480174afbb6274cf430481dc2e242990b`. Phạm vi được Quân giao: nguồn dữ liệu, quyền, timestamp và kế hoạch tải. Đây là review tài liệu/các probe PostgreSQL semantics, **chưa là GitHub Approve, test API mới hoặc expected nghiệp vụ độc lập của Linh**.

## Kết luận theo phạm vi

| Phần | Đối chiếu | Kết quả |
| --- | --- | --- |
| Nguồn/cohort | 001–006, progress/watch/submission/answers; Analytics active/completed và risk chỉ active; lesson title làm nguồn canonical | Thiết kế phù hợp schema hiện tại; `quizzes.title` thực tế có nhưng không cần dùng cho DTO. Không cần tự thêm bảng/migration nghiệp vụ |
| Số học | NUMERIC best stored trước AVG/threshold; raw pass vẫn từ earned/total | SQL probe trả AVG49.995, low_score=true và JSON display50.00; một stored attempt đã thành50.00 không bị tính lại thành49.995 |
| Timestamp | Legacy TIMESTAMP phải diễn giải UTC, cùng instant/read view; lastActivity là progress update, không là playback |4 tổ hợp NodeTZ/sessionTZ UTC/AsiaHoChiMinh nhất quán khi dùng AT TIME ZONE UTC; exact7d grace, inactive strictlyolder, future clamp0 đạt trong probe SQL |
| Quyền | Bốn GET có Bearer, owner/admin; auth/ownership trước flag/aggregate, không trả answer; READ ONLY REPEATABLE READ | Phù hợp thiết kế. Cần probe actual khi Q1–Q3 có API; chưa kết luận SEC PASS |
| Tải | k6 constant-vus100/1000,90/10identity, think3s,6runs, steady300s, per-endpoint P95<20%, failures<1%, checks>=99% | Phù hợp phương án; generator/VU/resource/reset phải có evidence thật; chưa có resource/API head để kết luận NFR |
| API/mock | YAML không trùng key,184 localrefs resolve,4 DTO example validate,4 route planned/Bearer,10 file diff đều docs | [Raw static checks](evidence/sprint7-tu-pr151-review/openapi-checks.json). Mock không thành official expected hoặc implementation |

DB probes tại [db-probes.json](evidence/sprint7-tu-pr151-review/db-probes.json), Node22.23.4/PG14.24, read-only trên fixture synthetic; không ghi nguồn, không chạy API mới. Không thay toàn bộ kiểm API/DB/UI của Q4/Linh/An. Chưa có query mới để EXPLAIN nên không đề xuất007.

## Hai điểm cần Quân làm rõ

1. **Mã lỗi500:** [contract line129](https://github.com/edutrack-lms/edutrack-lms/blob/6bc3a483f6b7004f6e7b3436ada6fe028c098bfb/docs/sprint7-contract.md#L129) gọi `INTERNAL_SERVER_ERROR` là mã hiện có, trong khi [handler line85](https://github.com/edutrack-lms/edutrack-lms/blob/6bc3a483f6b7004f6e7b3436ada6fe028c098bfb/backend/index.js#L85) đang fallback `INTERNAL_ERROR`. Đồng bộ wording/code dự kiến trước khi chốt error expectations của API mới; không tự sửa handler chung trong nhánh review.
2. **Submitted nhưng score NULL:** [schema001 line154](https://github.com/edutrack-lms/edutrack-lms/blob/6bc3a483f6b7004f6e7b3436ada6fe028c098bfb/migrations/001_init_schema.sql#L154) và constraint005 vẫn cho score NULL; không có constraint ghép status/score. Contract nói mọi cặp đã submitted có best stored score, histogram count=sum samples và risk phân biệt chưa nộp. Nếu một cặp chỉ có submitted/NULL thì MAX vẫn NULL, không thể đưa vào5 bins như một điểm thật. Nhờ ghi rõ đây là nguồn không hợp lệ bị preflight loại, hoặc quy tắc lọc/đếm của API. App submit hiện tại ghi status+score cùng transaction, fixture có9.000 submitted và0 NULL; **chưa phát hiện dữ liệu lỗi trên target thật**, không yêu cầu migration/backfill hoặc đổi công thức S6 để xử lý một tình huống chưa quan sát.

Hai mục trên là nhận xét thiết kế/đầu vào để Quân chốt; không khẳng định Backend hiện có đang lỗi, không cản phần mock/harness/expected độc lập tiếp tục. Linh vẫn chốt công thức/cohort/ca biên; An đối chiếu DTO với UI. Review actual quyền, query plan và hiệu năng làm sau trên exact implementation SHA.

## Comment để Tú đăng tại PR151

```text
Mình đã rà head6bc3a48 trong phạm vi nguồn dữ liệu/quyền/timestamp/kế hoạch tải, có AI hỗ trợ rà và probe local. Hướng current-state/NUMERIC/UTC/owner-admin/read-only và k6 constant-vus phù hợp để tiếp tục implementation; không cần tự thêm migration nghiệp vụ,007 chỉ khi có EXPLAIN query mới chứng minh.

OpenAPI:184 local refs resolve,4 DTO mẫu validate; đây là kiểm contract/mock, chưa phải test API. Probe PostgreSQL14.24/Node22 trên DB riêng xác nhận aggregate49.995 so<50 trước làm tròn, exact7d/future và diễn giải UTC nhất quán qua4 cấu hình timezone.

Nhờ Quân làm rõ2 điểm: (1) contract ghi INTERNAL_SERVER_ERROR là mã hiện có nhưng handler đang fallback INTERNAL_ERROR; (2) schema cho submitted/scoreNULL nên cần nêu invariant hoặc quy tắc lọc/đếm để không tính NULL thành0 hoặc sample không thuộc bin. Fixture kiểm hiện có9.000 submitted,0NULL; chưa có finding dữ liệu target thật và không đề nghị đổi nguồn/công thức S6.

Mình tiếp tục harness/DB/security theo phân công; kiểm API/query plan/load thực tế sẽ ghi riêng exact SHA và evidence khi có Q1–Q3. Chưa nhận contract thành PASS #45/#46 hay rollout #50.
```
