# Tú/Quân — worksheet chốt campaign NFR-05

Refs #46, #45, #47, #50. Nguồn kỹ thuật đã kiểm: main `bffaef7f8bf2e3ea71b96916a9239f95610cb876`. Trạng thái **PREPARED / BLOCKED_TEAM_INPUT**, không còn blocker D0 API 404. Worksheet này bổ sung trạng thái hiện tại, không sửa lịch sử trong [load plan](sprint7-load-plan.md) và không cho phép rollout.

## Đã có / còn thiếu

| Hạng mục | Actual tại 17/11/2026 | Gate tiếp theo |
| --- | --- | --- |
| API/prerequisite |Backend 368/368; 126 HTTP probes và browser policy local đạt |Quân cùng Tú chốt exact release SHA cho campaign; lượt mới phải ghi SHA thực tế |
| Harness |19/19 unit; inspect 100/1.000 đạt, 390 s, think 3 s |Giữ nguyên workload/comparator/ngưỡng; lưu script/config hash |
| Raw sáu run cũ |Chưa được bàn giao; chưa tìm được trong các vị trí đã kiểm |Quân/Tú chỉ ra private location và envelope từng run; không đăng credential/raw token |
| Generator/SUT/DB |Chưa có máy/cấu hình được nhóm chốt |Alias, topology, CPU/RAM/limits, Node/k6/PG, pool/index/timeout, clock và sampling thực |
| Capacity/monitoring |Cloud hiện tại 2 CPU/8 GiB; DB QA 1 CPU/2 GiB; cùng host |Đánh giá tài nguyên và khả năng duy trì VU; thống nhất cách review missing/stale/gaps/throttling/oom |
| Clean dataset cho 6 run |Seeder/read-only snapshot/invariants đã có |Mỗi run một schema test mới, cùng seed/asOf/logic/passwordHash; trace tạo mới +inventory/default-fields review |
| Fix cần đo lại |Chưa xác định nguyên nhân từ raw/monitoring |Quân/Tú điều tra trước khi chọn sửa pool/query/index; chưa đủ căn cứ thì chưa 007 |
| SUT/runtime |Launcher local hiện có dùng pool 5, runtime role |Chốt cấu hình áp dụng giống nhau cả 6 run; không thay giữa các run |

[Snapshot tài nguyên](evidence/sprint7-tu-readiness-20261117/resources.json) chỉ là một thời điểm. [k6 inspect](evidence/sprint7-tu-readiness-20261117/k6-inspect-summary.json) chỉ kiểm init/options, không chạy setup/default, không tạo request tải hoặc chứng minh duy trì VU. Không tự suy min hardware hoặc nhận máy đạt từ hai artifact này.

## Ma trận sáu lượt — chưa thực thi

| Pair | VU | Release/config/hardware/index hashes | Reset/inventory | Raw summary +monitoring | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| 1 |100 |Chờ chốt |Chưa tạo |Chưa có |NOT_RUN |
| 1 |1000 |Chờ chốt |Chưa tạo |Chưa có |NOT_RUN |
| 2 |100 |Chờ chốt |Chưa tạo |Chưa có |NOT_RUN |
| 2 |1000 |Chờ chốt |Chưa tạo |Chưa có |NOT_RUN |
| 3 |100 |Chờ chốt |Chưa tạo |Chưa có |NOT_RUN |
| 3 |1000 |Chờ chốt |Chưa tạo |Chưa có |NOT_RUN |

Fixture có admin/đã chạy smoke hoặc progress/watch không được dùng làm baseline. Không reset schema/DB có sẵn; dùng seeder create-new-only trên DB local test đã được chỉ định. Nếu cần remote test riêng, review connection guard và quyền trước; không bỏ guard để trỏ Neon/shared DB. Không thay lỗi prerequisite thành lỗi hiệu năng sản phẩm.

## Gói thông tin cần Quân/Tú chốt trước campaign

1. **Nguồn:** SUT release SHA; harness SHA/workload SHA256; build/dependency/runtime versions. Revision `bffaef7` mới kiểm local là candidate đã biết, chưa tự nhận là release campaign đã được nhóm chốt.
2. **Máy:** alias generator/SUT/DB, topology, host/container CPU/RAM/limits, network; owner/đầu mối và khoảng chạy. Connection/secret chỉ qua private configuration. Máy riêng có thể cùng host nếu được nhóm đánh giá/chấp nhận và monitoring đủ; không mặc định coi topology bất kỳ là hợp lệ.
3. **DB/app:** DB/schema test riêng, role runtime/operator, PG settings/max_connections/pool/timeout, index catalog hash, asOf, seed và dataset fingerprint. Default launcher pool 5 không phải kết luận cần tăng pool.
4. **Tài nguyên/điều tra:** raw monitoring generator/SUT/DB, VU, time series throughput/error, PG connections/waits, pool queue và nếu cần latency instrumentation. Queue depth không thay pool wait latency; PG wait không đồng nghĩa node-pg pool queue.
5. **Raw lịch sử:** sáu summary, meta, reset trace, time series, script/config thực chạy và comparator input/output. Không đổi nhãn Backend 0304f48 / runner 298620c thành main mới.

## Trình tự khi các gate đã được chốt

1. Xác minh đúng máy/DB test/revision/config. Kiểm đường thu bằng smoke nhỏ riêng nếu có thay đổi môi trường; giữ hash và giới hạn của smoke, không dùng summary smoke làm official run.
2. Mỗi run tạo schema mới cùng dữ liệu logic; snapshot before READ ONLY. `seededFieldsMatch:true` vẫn có `baselineClean:null`: review full inventory/default fields và trace tạo mới trước khi xác nhận reset. Không tự điền cờ true.
3. Tạo output riêng 0700/0600, bật monitoring quanh warmup 60 s + steady 300 s + cooldown 30 s; ghi timestamp UTC và sai lệch/gap thực, PID/container/image/VU/pool source. Chạy official workload 390 s, gracefulStop 30 s, think 3 s, timeout 30 s; không đổi threshold hoặc bỏ bước prerequisite.
4. Snapshot after và invariants; giữ raw time series/summary private. Kiểm `setup_data` và token trước công bố; chỉ xuất public metrics/root_group đã lọc và scan. Không đưa raw summary nguyên trạng vào Git.
5. Review resource/sustainedVU/reset/clock/source evidence từng run. Thiếu tài nguyên, không duy trì VU, thiếu monitoring/reset hoặc nguồn không khớp → **INVALID**, không ép PASS/FAIL sản phẩm. `monitoringValid` và `fixtureResetVerified` phải trỏ tới evidence đã được review.
6. Sau khi đủ 6 run hợp lệ, dùng comparator hiện có. Mỗi run steady: failures <1%, checks ≥99%, có sampleCount từng endpoint. So median của 3 P95_100 với median của 3 P95_1000: suy giảm **strictly<20%** cho từng endpoint và toàn workload; đúng 20% là FAIL. Không lấy metric chuẩn k6 bao warmup/setup thay steady `s7_*`.
7. Quân/Tú review finding, raw và quyết định fix/đo lại. 1.000 VU không phải 1.000 request đồng thời hoặc 1.000 browser; không suy kết quả sang NFR-01/#49. Chỉ đề nghị nghiệm thu #46 khi đủ evidence và peer review.

Chi tiết cấu hình và collector: [guide hiện có](sprint7-load-evidence-guide.md), [official load plan](sprint7-load-plan.md). Worksheet không tự chạy tải, không sửa DB/index/pool, không hạ ngưỡng và không thay expected của Linh.

## #50 — dữ liệu quyết định rollout tách riêng

Vẫn **ROLLOUT_PENDING**. Nhờ owner chỉ định target environment/DB/schema/release; owner/runtime/operator mapping; backup location/retention và khả năng restore; RPO/RTO; maintenance window/người quyết định recovery; course/account/phạm vi ghi smoke và phê duyệt thực hiện. Credential chỉ qua private channel. Dùng [runbook/bàn giao đã review](sprint7-rollout-preparation.md), không tự chọn target, apply migration hoặc reset Neon để lấp ô còn thiếu.
