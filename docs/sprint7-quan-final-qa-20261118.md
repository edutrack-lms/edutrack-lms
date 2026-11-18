# Quân — bàn giao QA và các gate đóng Sprint 7

Refs #43, #44, #45, #46, #47, #48, #14, #15. Ngày 18/11/2026, Asia/Ho_Chi_Minh. **Sprint 7 còn mở**; đây là phần độc lập đã thực hiện, không phải biên bản nghiệm thu đầy đủ.

## Kết quả thực hiện

Main nền `530ae6e23e70eafa4f2706423790d6c890f0657d` đã có #152, #160, #161. GitHub tại lúc kiểm không còn PR mở; #48 chưa có bàn giao official expected trong timeline. Nhánh công việc mới: `chore/QA-AC-01-sprint7-final-qa`.

- Hoàn tất loader raw/expected, fixed-clock API collector, role chỉ đọc và view UI cùng fixture. Thiếu oracle không mở DB, không sinh PASS. Hướng dẫn và định dạng ở [intake](sprint7-official-intake.md).
- Thêm kiểm gateway JWT/ownership, inventory 16 bảng qua GET và ba audit action trên course synthetic mới; đưa vào workflow Compose. Inspector audit chạy owner trong transaction chỉ đọc qua initialize; Backend vẫn chỉ INSERT audit, không giữ owner secret.
- Chạy Backend regression, kiểm runner trên PG14 riêng và Compose production/gateway riêng. Không đổi mã nghiệp vụ, DTO, migrations 001–006 hoặc UI. Không thêm 007 và không thao tác Neon.
- Chuẩn bị quyết định target, campaign inputs, ma trận AC và trình tự bàn giao bên dưới. Quân nhận phần QA #47 thay Tài; không để task phụ thuộc Tài.

| Lượt mới | Actual | Giới hạn |
| --- | --- | --- |
| Backend regression | **375/375**, 0 fail/skip; line **94,53%**; concurrency 1 | PG14 riêng; host Node 24.19, không gán thành CI Node22 hoặc official S7 |
| Guards/comparator/input | **21/21** | Bao gồm 7 tests mới; là subset của regression, không cộng thành 396 |
| Runner integration | **10 kiểm soát đạt** | Oracle synthetic để kiểm hạ tầng; **zero official S7 passes** |
| Compose API bật | **6 nhóm đạt** | Core/API/analytics/media smoke, không thay oracle độc lập |
| Gateway security/audit | **3 nhóm đạt**; 24 GET quyền; inventory 16 bảng bất biến | CORS là header smoke; browser/forced rollback dùng evidence riêng |
| Feature-off | **3 nhóm đạt** | Core/basic KPI còn chạy, auth/ownership trước 503 |
| Restart | **16 bảng** và **6 private credential files** giữ nguyên | Volume dự án test mới được giữ; chỉ dừng stack vừa tạo |

[Evidence và manifest](evidence/sprint7-quan-final-20261118/README.md) ghi checkout/source hashes thực thi. Tooling mới chưa commit tại lúc chạy, không gắn kết quả vào commit được tạo sau đó. Kết quả phát triển thất bại ban đầu của inspector dùng runtime SELECT được giữ private: runtime từ chối đúng policy; đã đổi inspector vận hành sang owner READ ONLY và lượt cuối đạt, không nới grants ứng dụng.

## Quyết định triển khai và SEC

Chọn **Compose local cô lập** làm target nghiệm thu Sprint 7 theo lựa chọn AC-11 trong SRS. Không cần public URL/Neon để hoàn tất AC-11. Target gồm production frontend/Nginx, Backend runtime và PostgreSQL riêng; loopback gateway, không publish DB ra host. #50/#51 tiếp tục theo rollout gate riêng, không gọi rollout chung đã hoàn thành.

SEC-01–08 sử dụng [báo cáo Tú #161](sprint7-tu-handoff-20261117.md), [SEC peer review đã có](sprint7-quan-sec-review-20261113.md) và gateway audit/role smoke mới. SEC03 body isolation và SEC07 browser local đã được bổ sung trong evidence của Tú; không yêu cầu làm lại toàn bộ 126 probes. Target local đã được chọn nên các mục domain/credential/audit target được đánh giá theo Compose, không theo môi trường production chưa triển khai. CORS header smoke mới không nhận là lượt browser mới; giữ source browser 12+1 của Tú. Forced audit rollback lấy đúng suite trong regression375, không suy từ ba successful mutations.

Đề nghị Tú peer xác nhận mapping tám SEC và phạm vi local, loại bỏ cách ghi “chờ target” khi target này đã đáp ứng, giữ production rollout là giới hạn ngoài target. #45 ở mức **READY_FOR_PEER_ACCEPTANCE_LOCAL**, chưa tự đóng hoặc tự tạo Approve bằng báo cáo này. Role-change/grading-policy chưa có route vẫn N/A, không mở rộng Audit.

## AC-01–11 và ba E2E

Nguồn AC: [SRS §Acceptance Criteria](SRS_Topic_16.md). `TECHNICAL_VERIFIED` là bằng chứng hiện có cho peer review, không tự nhận tất cả AC đã được nghiệm thu. Các acceptance Sprint 5/6 giữ nguyên, chỉ tái dùng regression để kiểm không hỏng.

| AC | Evidence hiện có | Phần còn cần trước #47 |
| --- | --- | --- |
| 01 Authentication | Auth/password regression375; An Compose E2E login; gateway JWT mới | Peer kiểm mapping; không chạy lại acceptance cũ |
| 02 Course | Compose smoke tạo/publish; An E2E draft404/published/enroll | Tái dùng evidence đúng nguồn, không đổi nhãn thành lượt mới |
| 03 Enrollment | API smoke và An E2E truy cập sau enroll | Peer kiểm mapping |
| 04 Video/resume | [An Compose3/3](evidence/sprint7-an-compose-20261113/README.md); media range/hash smoke mới | Giữ playback thật riêng với progress POST synthetic |
| 05 Quiz/attempt lock | Regression quiz/submit/lock; An E2E | Peer kiểm nguồn suite và flow |
| 06 Grading | Regression chấm điểm/raw pass; An flow quiz60/100 | Expected analytics S7 chưa thay bởi điểm demo này |
| 07 Progress | Regression required/best/latest; smoke/core E2E | Đối chiếu module completion official S7-B khi có raw |
| 08 Analytics | APIs/UI đã tích hợp; technical tests và UI states có evidence | **PENDING:** independent S7-A/B/C/D + API/DB/UI actual, numeric discrepancies được xử lý |
| 09 RBAC | 126 probes của Tú, SEC03 body isolation; 24 gateway GET mới | Tú peer chốt SEC scope local |
| 10 Testing | Local375/375/coverage94,53%; các CI/E2E lịch sử trong #159/#160/#161 | CI đúng PR QA mới + formal peer Approve trước merge; không nhận local là CI |
| 11 Deployment | Compose fresh up/build/health/API/persistence mới; An3/3 flows qua Nginx | READY_FOR_PEER theo target Compose, không chờ #50 |

Ba E2E của An được dùng đúng nguồn `9181cff`, UI/Backend lúc đó khớp product đã kiểm; **không ghi là chạy lại tại530ae6e**. Backend/migrations và frontend product không đổi giữa hai nguồn; manifest byte comparison của lượt này xác nhận phạm vi tái sử dụng. An chỉ cần kiểm phần official số liệu trên fixture/clock mới, hoặc rerun flow bị ảnh hưởng nếu phát hiện và sửa sản phẩm.

## Chốt đầu vào NFR-05 / #46

1. Chọn release ứng dụng `530ae6e23e70eafa4f2706423790d6c890f0657d`; workload/harness ấn định theo file hashes ở [campaign-inputs](evidence/sprint7-quan-final-20261118/campaign-inputs.json). PR QA hiện tại không đổi runtime/load scripts. Nếu fix sản phẩm sau đó, chọn SHA mới và campaign sáu run cùng revision, không trộn trước/sau fix.
2. Chọn synthetic load seed **`s7-final-20261118`**, `asOf` **`2026-11-18T00:00:00.000Z`**, fingerprint **`eb0ca86f2df9522b70384810150012db6df8bd234c46b391a78c2b7dec214834`**. Đây là tính offline, chưa seed/chưa chạy tải. Sáu schema mới, cùng passwordHash private và logic dữ liệu; không reuse fixture đã thêm admin/smoke. Snapshot/default fields/reset trace phải được review, không tự điền baselineClean=true.
3. Giữ runner SUT hiện có `tests/sprint7/load/start-local.cjs`: pool5, connection timeout5s, statement timeout30s, TCP, UTC, fixed clock và advanced=true. Đây là cấu hình harness đo đã công khai, **khác default app pool connection timeout20s**; không đổi default sản phẩm hay ngầm gọi chúng giống nhau. Ghi đủ Node/k6/PG, dependency/image/index/PG settings hashes và pool sample source cho từng run.
4. Chọn máy QA hiện có của Tú làm **candidate cho qualification nhỏ trước**: generator/SUT/DB cùng host 2CPU/8GiB, DB limit1CPU/2GiB theo snapshot17/11. Chưa chấp nhận đây là năng lực 1.000VU. Tú xác minh máy/limits thực, liên kết PID/container, thu monitoring generator/SUT/DB/VU/pool quanh smoke. Không phát sinh mua tài nguyên hoặc dùng môi trường chung. Nếu candidate không đủ hoặc samples thiếu/stale/gaps/OOM/throttling làm mất giá trị phép đo, dừng campaign và báo cấu hình thiếu cho Quân; không hạ target để ghi PASS.
5. Raw sáu lượt cũ **chưa xác định được vị trí trong nguồn đã rà**; không tuyên bố đã mất và không tái tính finding từ số tổng hợp. Ghi lịch sử riêng, có thể tiếp nhận bổ sung sau; việc tìm raw cũ không chặn qualification/campaign mới đã có trace đầy đủ. Finding NFR trước vẫn mở tới khi có đối chiếu hợp lệ; không mặc định tăng pool hay thêm index007.
6. Sau qualification đạt và Tú/Quân xác nhận envelope, chạy3 cặp100/1.000VU: warmup60s +steady300s +cooldown30s, think3s, gracefulStop30s. Mỗi run errors<1%, checks≥99%, có mẫu từng endpoint và sustained VU/monitoring/reset hợp lệ. So median3P95 ở100/1.000: degradation **strictly<20%** từng endpoint và overall. INVALID khác FAIL sản phẩm. Không dùng setup/warmup metrics hoặc gộp endpoint để che finding. NFR-01/#49 là phép đo Sprint8 riêng.

Chi tiết collector/run sequence: [worksheet của Tú](sprint7-tu-campaign-readiness-20261117.md), [evidence guide](sprint7-load-evidence-guide.md). **Chưa có sáu full runs mới, chưa kết luận NFR-05 đạt.**

## Đóng hồ sơ theo thứ tự

1. Tú/An review PR QA này; CI và Approve chính thức đúng head, rồi Quân mới merge. PR dùng `Refs`, không đóng các issue chức năng khi chưa đủ expected.
2. Linh bàn giao A/B rồi C/D; Quân chạy loader/API/DB; An đối chiếu UI cùng raw hash/clock; Linh peer review sai khác. Chỉ rerun phần ảnh hưởng nếu phải fix.
3. Tú hoàn tất peer SEC và campaign; Quân xử lý finding Backend theo bằng chứng, đo lại phạm vi cần thiết. #46 chưa có PASS thì không ghi Sprint7 fully done.
4. Quân tổng hợp từng case chính thức, AC và ba E2E, source SHA/evidence, finding còn mở; peer nghiệm thu #47/#48 và các issue #43/#44/#14/#15 theo AC. Chỉ dùng `Closes` ở PR hồ sơ khi thực sự đủ điều kiện.
5. Sprint Review/retro chốt sau các gate: kết quả đạt, điểm chưa đạt, nguyên nhân, người xử lý và cải tiến (raw provenance ngay mỗi run; official oracle bàn giao sớm; review target trước đo). Hiện đây là agenda chuẩn bị, **chưa tổ chức review/retro hoặc đóng sprint**. Rollout #50/#51 vẫn có thể giữ mở theo kế hoạch môi trường riêng, ghi rõ carryover thay vì gọi đã triển khai.

179 file untracked có trước công việc được giữ nguyên byte; [manifest](evidence/sprint7-quan-final-20261118/verification.json) ghi kết quả đối chiếu, không chép credential hay danh sách private. Tin nhắn để Quân tự gửi: [phân công](sprint7-final-team-message-20261118.md).
