# Tiến độ phần việc Quân — candidate 01/12/2026

Refs #49 #47 #48 #46 #50 #51. Bản cập nhật sau snapshot implementation trong PR #176. Chưa kết luận Sprint 7/8 PASS.

## Đã thực hiện

| Việc | Kết quả | Gate tiếp theo |
| --- | --- | --- |
| Q01 — máy demo | Mac của Quân, Quân vận hành, không máy dự phòng; Docker Compose candidate riêng lên ở http://127.0.0.1:5173 | Chính sách backup/recovery còn chờ chốt; không ghi có máy dự phòng |
| Q02–Q04 — API 12.1 | Hai GET lesson/progress đã có trong PR #176 head `94b3f412...`, quyền/query/error/no-store và snapshot chỉ đọc | Tú peer code; Linh peer semantics; không tự Approve |
| Q05 — kiểm mã | Local Backend 433/433, coverage 95,76%; service/router mới 100%; 4 CI xanh ở merge checkout `4d38f314...` | Local Node24/macOS và CI Node22/Linux được dẫn riêng, không đổi provenance |
| Q06 — SRS/OpenAPI | Canonical hai GET đồng bộ, 15 response captures + 3 negative controls, 215 internal refs, đủ 13 operation 12.1 | Không nhận thành audit meta-schema toàn OpenAPI hoặc QA nghiệp vụ độc lập |
| Q07 — harness | 19 profile / 18 operation / 57 reports yêu cầu; owner chọn học viên enrolled thật; validators đúng subject/course | Chưa đủ campaign/coverage/resource peer để đóng #49 |
| Q08 — peer/tích hợp | Đăng CHANGES_REQUESTED #174 và #175 tại đúng head; #176 Ready và request Tú review; candidate Compose smoke 7/7 nhóm | Tài cập nhật mapping và pipeline implementation; Linh tách fixture khỏi oracle pin hash; peer/CI trước merge |
| Q09 — raw biên | Nguồn703faaf:40/40; delta mới dbf078e chốt IDs/OptionB/progress:44/44 assertions,6HTTP trên Node22/PG14; giữ16bảng risk GET không đổi | Linh peer transcription mới rồi mới accepted; giữ nguyên lịch sử và hai attempt lỗi setup |
| Q10 — NFR-01 | Bốn readprofile candidate đạt metrics; probe riêng500login có264timeout30s trên SUT2CPU; raw/monitoring giữ riêng | NFR-01 chưa đạt; peer tài nguyên/baseline, xử lý auth finding và đủ3replica×19profile trước nghiệm thu |
| Q11 — sửa theo số đo | SUTauthmedian~200%CPU tại hạn2CPU, DBmedian0,305%; EXPLAIN hậu kiểm dùngindex0,832ms. Giữ bcrypt12; nguyên nhân hashing/capacity cần profiling/peer, chưa sửa code suy đoán | Chốt envelope/SLA và hướng xử lý; giữ FAIL, không giảm bảo mật hoặc giấu timeout |
| Q12 — release cuối | Đã có candidate sạch, image/source binding và handoff cho peer | Chờ các gate bên dưới, không tự đóng issue hoặc tuyên bố full PASS |

## Nguồn và cách đọc

[Gói candidate QA](evidence/sprint8-quan-candidate-qa-20261201/README.md) giữ CI binding, Compose smoke và Q09 raw/expected/actual/transcription. Mã sản phẩm thực chạy là `94b3f4127e9e34a51236275013eb861c8b98e12f`, không phải commit chứa báo cáo này sau đó.

Các lượt accepted A/B/C/D 24/11, UI 25/11, Compose 11/11 delta cũ và CI #172 giữ nguyên SHA/clock/hash. Không chạy lại chỉ để cập nhật tài liệu; không coi chúng là lượt trên candidate mới. Lượt replay accepted của Tài chưa chạy giữ NOT_RUN nhưng optional, không là gate bắt buộc QA Sprint7 do Quân đảm nhiệm.

## Việc cần nhận từ nhóm

1. **Tú:** Approve hoặc finding cho #176; peer môi trường/baseline NFR-01 và tiếp tục qualification #46. Campaign #46 dùng candidate mới **sau merge và qualification lại**, SHA chính thức chưa freeze; lịch sử b521e7f không đổi nhãn. #50 thực thi backup/restore trên target Compose sau khi chốt chính sách.
2. **Linh:** sửa delta #175 (khôi phục bytes oracle pin hash, raw mới ở file riêng, sửa provenance/reasons còn sót); peer `q09/transcription.json` để chốt raw → fixture. Không cần làm lại 4 bộ accepted.
3. **Tài:** cập nhật mapping #174 theo review, bao gồm ZIP 25/11 và CI #172; đưa pipeline implementation và target execution #51 lên PR. Thiết kế được review không đồng nghĩa pipeline đã triển khai.
4. **An:** hoàn tất polish #16 và evidence phạm vi thay đổi; kiểm UI trên candidate cuối theo handoff, giữ nguồn cũ riêng.

Chỉ freeze release cuối sau các PR/code cần thiết được peer và CI đạt; qualification nguồn cuối; #46 sáu run hợp lệ; #49 đúng protocol và coverage; #50 restore/drill; #51 pipeline/target execution; mapping report và rehearsal. Các gate còn thiếu được ghi rõ, không cắt test, security hoặc yêu cầu chất lượng để kịp giờ.
