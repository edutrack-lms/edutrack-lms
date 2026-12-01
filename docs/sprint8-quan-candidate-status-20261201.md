# Tiến độ phần việc Quân — candidate 01/12/2026

Refs #49 #47 #48 #46 #50 #51. Bản cập nhật sau snapshot implementation trong PR #176. Chưa kết luận Sprint 7/8 PASS.

## Đã thực hiện

| Việc | Kết quả | Gate tiếp theo |
| --- | --- | --- |
| Q01 — máy demo | Mac Quân vận hành, không máy dự phòng; backup chỉ trên Mac, RPO đúng frozen dataset/RTO mục tiêu15phút đã chốt; candidate ở http://127.0.0.1:5173 | Warm recovery đã kiểm19,4giây; cần Tú/Tài peer và freeze backup theo release cuối |
| Q02–Q04 — API 12.1 | Hai GET lesson/progress đã có trong PR #176 head `94b3f412...`, quyền/query/error/no-store và snapshot chỉ đọc | Tú peer code; Linh peer semantics; không tự Approve |
| Q05 — kiểm mã | Local Backend 433/433, coverage 95,76%; service/router mới 100%; 4 CI xanh ở merge checkout `4d38f314...` | Local Node24/macOS và CI Node22/Linux được dẫn riêng, không đổi provenance |
| Q06 — SRS/OpenAPI | Canonical hai GET đồng bộ, 15 response captures + 3 negative controls, 215 internal refs, đủ 13 operation 12.1 | Không nhận thành audit meta-schema toàn OpenAPI hoặc QA nghiệp vụ độc lập |
| Q07 — harness | 19 profile / 18 operation / 57 reports yêu cầu; owner chọn học viên enrolled thật; validators đúng subject/course | Chưa đủ campaign/coverage/resource peer để đóng #49 |
| Q08 — peer/tích hợp | #174 cònCHANGES_REQUESTED; #175 đãApprove tại8a417d1 sau khi sửa đủ; #176 Ready/chờTú; candidate Compose smoke7/7nhóm | Tài cập nhật mapping/pipeline; #176 cần thành viên khácApprove vàCI trước tích hợp/freeze |
| Q09 — raw biên | Nguồn703faaf:40/40; delta mới dbf078e chốt IDs/OptionB/progress:44/44 assertions,6HTTP trên Node22/PG14; giữ16bảng risk GET không đổi | Linh peer transcription mới rồi mới accepted; giữ nguyên lịch sử và hai attempt lỗi setup |
| Q10 — NFR-01 | Bốn readprofile đạt metrics; 500login một wave2CPU có264timeout,4CPU có22timeout/P95~29,77giây; giữ raw/monitoring | User chốt giữ nguyên tiêu chí; NFR-01 chưa đạt; cần peer/xử lý và đủ3replica×19profile |
| Q11 — sửa theo số đo | Đã thử chỉ tăngSUT2→4CPU, giữcode/bcrypt12/pool/threadpool; throughput cải thiện nhưng0/500dưới500ms ởcảhai lượt | CùngTú xử lý hashing/capacity bằng profiling; không đổiSLA/bỏlogin hoặcgiấu timeout |
| Q12 — release cuối | Đã có candidate sạch, image/source binding và handoff cho peer | Chờ các gate bên dưới, không tự đóng issue hoặc tuyên bố full PASS |

## Nguồn và cách đọc

[Gói candidate QA](evidence/sprint8-quan-candidate-qa-20261201/README.md) giữ CI binding, Compose smoke và Q09 raw/expected/actual/transcription. Mã sản phẩm thực chạy là `94b3f4127e9e34a51236275013eb861c8b98e12f`, không phải commit chứa báo cáo này sau đó.

Các lượt accepted A/B/C/D 24/11, UI 25/11, Compose 11/11 delta cũ và CI #172 giữ nguyên SHA/clock/hash. Không chạy lại chỉ để cập nhật tài liệu; không coi chúng là lượt trên candidate mới. Lượt replay accepted của Tài chưa chạy giữ NOT_RUN nhưng optional, không là gate bắt buộc QA Sprint7 do Quân đảm nhiệm.

## Việc cần nhận từ nhóm

1. **Tú:** Approve hoặc finding cho #176; peer NFR-01/capacity2→4CPU và tiếp tục qualification #46. Campaign #46 dùng candidate mới **sau merge và qualification lại**, SHA cuối chưa freeze; b521e7f giữ nguồn. Peer backup Mac-only/warm drill19,4giây và hoàn thiện các gate #50; không cần làm lại drill cũ để đổi ngày.
2. **Linh:** #175 đã được Approve tại8a417d1. Review#177 có nội dung xác nhận40/44 nhưng commit binding8aaddea chưa chứa folder44; nhờ xác nhận scope/binding mới, giữ progress90/90/50 và IDs theo supplementary0c93. Không yêu cầu replay hoặc làm lại4bộ accepted.
3. **Tài:** cập nhật mapping #174 (ZIP25/11,CI172,optional replay), thêm [quyết định target](sprint8-quan-target-decisions-20261201.md), pipeline/target execution và source-free recovery runbook#51. Thiết kế được review không đồng nghĩa pipeline đã triển khai.
4. **An:** hoàn tất polish #16 và evidence phạm vi thay đổi; kiểm UI trên candidate cuối theo handoff, giữ nguồn cũ riêng.

Chỉ freeze release cuối sau các PR/code cần thiết được peer và CI đạt; qualification nguồn cuối; #46 sáu run hợp lệ; #49 đúng protocol và coverage; #50 restore/drill; #51 pipeline/target execution; mapping report và rehearsal. Các gate còn thiếu được ghi rõ, không cắt test, security hoặc yêu cầu chất lượng để kịp giờ.
