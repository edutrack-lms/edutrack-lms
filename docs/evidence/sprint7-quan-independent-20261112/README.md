# Quân — evidence phần độc lập Sprint 7

Lượt local bắt đầu 12/11 và hoàn tất 13/11/2026 giờ Việt Nam. Nền main `59a203cc1a3a6df8747b2493b6a577bf0540bd15`, cộng source deployment/tooling chưa commit lúc chạy. Không gán actual cho commit tương lai. [Bàn giao](../../sprint7-quan-independent-20261113.md) ghi phạm vi, lệnh tái hiện và các gate còn chờ.

| File | Nội dung |
| --- | --- |
| [verification.json](verification.json) | Metadata, kết luận giới hạn, hash source/evidence, kiểm bảo toàn workspace |
| [api-enabled.json](api-enabled.json) | 6 nhóm smoke trên DB riêng qua gateway: tạo/publish/enroll/progress/quiz/overview/RBAC |
| [api-disabled.json](api-disabled.json) | 3 nhóm smoke, trong đó 4 GET owner/admin 503, student/other 403, guest 401; basic Analytics còn 200 |
| [db-before.json](db-before.json), [db-after.json](db-after.json) | Count/hash 16 bảng, 9 privilege checks và progress/watch qua down/up cùng volume |
| [browser-checks.json](browser-checks.json) | 6 bước qua giao diện thật; không dùng fetch/evaluate để thay thao tác Player/quiz |
| [expected-pending.json](expected-pending.json) | Chưa có official input → PENDING_EXPECTED, 0 pass, exit 2 |
| [unit-summary.txt](unit-summary.txt) | Tóm tắt 76 offline tests đã chạy, không phải full Backend/coverage |
| [player-paused.jpg](player-paused.jpg) | Video thật đã phát rồi pause quanh 28 giây |
| [quiz-result.jpg](quiz-result.jpg) | Quiz nộp bằng UI đạt 100/PASSED, tiến độ 1/2 |
| [dashboard-feature-off.jpg](dashboard-feature-off.jpg) | Bốn panel báo feature-off, basic KPI vẫn hiện |
| [dashboard-enabled.jpg](dashboard-enabled.jpg) | Dashboard bật lại, Watch Time 28,27 giây khớp DB |

API progress POST là input tổng hợp để kiểm API; không cộng nó vào bằng chứng playback thực. Lượt browser dùng student demo và video local 120 giây: 1 session/28,27 giây; progress lastPosition=28/23,33%/chưa hoàn thành video. Quiz student này đạt 100 điểm và hoàn thành một trong hai bài bắt buộc.

Inventory restart được chụp sau khi dừng mọi thao tác student; giữa hai mốc không tạo activity nghiệp vụ. API on cuối chạy sau đối chiếu, có thêm course/student; inventory trước đó không được trình bày là trạng thái cuối DB. Role changes ở initialize không đổi public table inventory.

Ảnh và các bước browser đầu thực hiện trước điều chỉnh resolver proxy cuối; assets/mã nghiệp vụ Frontend/Backend không đổi. Sau điều chỉnh đã kiểm lại gateway on/off và reload Dashboard; manifest ghi source tooling cuối, không nhận hash cuối là attestation mọi bước trước đó. Local frontend build đầu chạy 76 tests/TS/Vite; các build sau dùng cache khi input không đổi.

Gói không chứa password/JWT/connection URL/raw rows. Private files ngoài repo, không upload trong CI. Đây không phải official expected S7-A/B/C/D, load 1.000 VU, CI GitHub mới hoặc nghiệm thu toàn bộ AC/SEC/E2E. Sprint 5/6 đã chấp nhận giữ nguyên; Neon và migrations 001–006 không bị thay đổi.
