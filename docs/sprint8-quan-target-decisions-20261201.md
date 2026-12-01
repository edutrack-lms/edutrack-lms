# Quyết định target và gate NFR-01 — Quân, 01/12/2026

Refs #49 #50 #51. Nguồn quyết định: câu trả lời trực tiếp của Quân trong phiên làm việc ngày01/12. Không phải chứng nhận toàn Sprint7/8PASS.

## Đầu vào đã chốt

| Mục | Quyết định |
| --- | --- |
| Target demo | Docker Compose trên Mac hiện tại của Quân; Quân vận hành; không máy dự phòng |
| Lưu backup | **Chỉ trên Mac; chưa cóUSB/ổngoài**, không có bản off-device |
| Dữ liệu | Dataset demo giả lập được freeze tại checkpoint; candidate94b3f412, chưa phải release cuối |
| RPO mục tiêu | Khôi phục đúng dataset đã freeze. Không gọi logicaldump là PITR hoặc bảo đảm không mất giao dịch phát sinh sau snapshot |
| RTO mục tiêu | **≤15phút**, chỉ ghi actual sau drill đến khi app/preflight/smoke sẵn sàng |
| Retention | Chưa chốt chu kỳ; giữ checkpoint/volume, không tự prune hoặc tạo lịch |
| NFR-01 | **Giữ tiêu chí hiện tại**, ghi chưa đạt và cùng Tú xử lý hiệu năng/tài nguyên |
| Phạm vi/threshold NFR-01 | Không bỏ login hoặc đổi19profile/3replicas; giữ500HTTPrequests chồng lấp, P95strict<500ms vàzero unexpectederrors |
| Bảo mật/so sánh | Giữ bcrypt12, các phép đo trước và raw timeout; không đổi dataset/pool/threshold giữa lượt để ghiPASS |

## Backup và recovery đã kiểm trên Mac

Checkpoint private alias **20261201-94b3f41-8cdae2d0**, lưu dưới thư mục backup riêng của EduTrack trong home của Quân, ngoài Git và ngoài `/tmp`. Dump mã hóaAES256GCM; key/config cùng Mac, thư mục0700/file0600. Có image bundle, clean source archive, global roleSQL không password hashPostgreSQL, manifest và baseline catalog/data. Dump có app password hashes nên không gửi gói private vào nhóm/PR.

[Hồ sơ drill](evidence/sprint8-quan-candidate-qa-20261201/mac-recovery/README.md): restore vào cluster/volume mới, giữ owner/ACL, khớp16bảng và catalog, preflight và3probe quyền42501 đạt, gateway7/7nhóm/15HTTP đạt. Từ declare recovery qua decrypt/checksum/loadimages/restore/roles/catalog/preflight đến app smoke: **19,4015giây**. RTO đạt mục tiêu **trong warm same-Mac drill này**; chưa kiểm coldMac rebuild hoặc mất thiết bị. Frontend nguồn đã đưa lại cổng5173 và healthy, DB nguồn không đổi.

Một attempt setup dừng trước backup vì inspector chưa mount migrations. Lượt sau verification đạt nhưng lệnh operator exit1 ở bước ghi global pointer sau cleanup; sửa riêng bookkeeping, không replay DB. Bản executed/fixed và giới hạn được giữ trong evidence. Đây chưa là automation/pipeline#51 đã nghiệm thu.

## Kết quả capacity bổ sung cho Tú

Giữ application94b3f412, bcrypt12/defaultpool/defaultthreadpool, generator2CPU, DB2CPU; chỉ SUT đổi2→4CPU trên fixture mới. Hai lượt là **single-wave diagnostics**, không cộng vào4/57campaign reports và không thay #46.

| SUT | HTTP200 | Timeout30s | P95 quan sát | Dưới500ms |
| --- | ---: | ---: | ---: | ---: |
| 2CPU | 236/500 | 264/500 | 30.037,33ms, tail bị chặn deadline | 0/500 |
| 4CPU | 478/500 | 22/500 | 29.771,67ms; tail timeout vẫn giữ | 0/500 |

Tăng CPU cải thiện throughput/timeout, **chưa đạtNFR-01**. Metadata xác nhận quota4CPU, cùng runtime/tooling/dataset binding; không nới tiêu chí hoặc giảm work factor mật khẩu. Fixture mới sinh password/salt/hash private mới theo loader, cùng bcrypt cost12 và độ dài password; logical fingerprint không có nghĩa mọi byte DB giữa hai schema giống nhau. Cần Tú peer bottleneck/hashing/capacity và hướng xử lý. Bốn readprofile đạt không bù finding login. Không thêm index/pool hoặc cache xác thực theo phỏng đoán.

## Gate tiếp theo

- Tú peer gói backup/quyền/RPO/RTO và hoàn thiện các phép smoke mutation watch/audit/snapshot theo #50; user chọn Mac-only không tự đóng #50.
- Tài cập nhật input/mapping #174, triển khai pipeline/target execution/source-free recovery runbook #51 theo checkpoint và release cuối. Lệnh drill dùng live source để đối chiếu không phải công cụ disaster restore chung.
- Quân/Tú xử lý finding NFR-01, tiếp tục qualification và campaign nguồn cuối; không đổi SLA/coverage. #46 giữ qualification và6runs riêng.
- PR#175 được Quân Approve tại8a417d1 sau khi sửa đủ facts/provenance, raw hash không đổi; chưa có fullSprintPASS. #176 vẫn cần một thành viên khác review/Approve. #177 cần cập nhật binding peer cho raw44/44 và delta mới; không yêu cầu chạy lại các bộ accepted.
