# EduTrack — trạng thái phát hành trên Mac ngày 03/12/2026

Refs #14 #15 #16 #43 #44 #45 #46 #47 #49 #50 #51 #52. Người tổng hợp/vận hành: Quân, với Codex theo yêu cầu tiếp quản của chủ dự án. Giờ trình bày: **13:00 ngày 03/12/2026**.

**Bản demo đã phát hành và kiểm tra tại http://127.0.0.1:5174. Chưa nghiệm thu toàn bộ dự án/Sprint: NFR-01 FAIL; NFR-05 NOT_EVALUATED.** Tài liệu này cập nhật trạng thái hiện hành; không đổi nguồn hoặc kết quả của các báo cáo lịch sử.

## Nguồn đang chạy

| Thành phần | Định danh thực tế |
| --- | --- |
| Application / actual Actions checkout | `142485503ce31f8e262ff4b3761b860944af5445` |
| Manifest promoted trên chính Mac | `fb676f6a77cc5ff9e60d70002413ba4fa7385d67aeace0c43a5a6440490f7939` |
| CI sản phẩm | Run [46938928954](https://github.com/edutrack-lms/edutrack-lms/actions/runs/46938928954), attempt 1, 2/2 success; job `143667898336` và `143667899050` |
| Build release | Run [46938928963](https://github.com/edutrack-lms/edutrack-lms/actions/runs/46938928963), attempt 1, build job `143667922448` success |
| Artifact / ZIP SHA-256 | `15638052334`; `df2762e1818fdef0c57bb45e5ab224da0b587f437da080368b8e047f1c45baff` (113,770,713 bytes) |
| Backend tree | `af789cbff821d2c3aac89a1abd6f3ef63ce8d202` |
| Frontend tree | `e341b33628c75f46de24b1faecabb2fc1912a1a0` |
| Migrations tree | `671e473c3b2ee7f15845897581a8d0eddb0bae42` |
| Checkpoint baseline dữ liệu hiện hành | `a33fd9a14739629dfbeaa648894ebcd2548b1dcc9a16f1d81464b508d6f70728` |
| Checkpoint manifest | `5a0deacec5a49187887a4203a4552b8311a79916ece609677d5b0dc23de280ea` |
| Recovery kit manifest | `2776a2186d45b637c9df607f8b975caa285112bdde6d0feb93b52d255caf7bfa` |

Digest config, OCI manifest, loaded-store ID và tar của từng image được giữ riêng trong [native-proof.json](evidence/sprint8-quan-final-release-20261203/native-proof.json). Backend/migrations/lockfiles không đổi so với V2; frontend bổ sung bìa khóa học. Tooling/biên bản sau release có commit riêng, không đổi application SHA đang chạy hoặc yêu cầu rebuild để đổi nhãn.

CI thật tại đúng checkout release: **433/433 Backend**, coverage lines/statements **95.76%**, **85/85 Frontend**, Playwright API **115 passed**, player E2E **6 passed**. Các controls riêng 4/7/2/10 giữ riêng từng suite. [Binding log và excerpt](evidence/sprint8-quan-final-release-20261203/final-ci-proof.json). Hai job release-unit-tests/release-compose-e2e của build workflow bị skipped đúng trigger dispatch, không ghi thành test mới; chuỗi Mac thật nằm ở mục sau.

## Gate50, triển khai và recovery thật

Chủ dự án đã cho phép rõ ngoại lệ peer cho **lượt final này**, duyệt Gate50 và chạy chuỗi tại câu trả lời `call_2b81cbec0cd64bb9a619191c7dae1c18`. Receipt private được ký sau kiểm mới bindings target/env/manifest/checkpoint và 16 bảng/catalog/ACL. Không nhận đây là review độc lập của Tú hoặc thay approval lịch sử.

Chuỗi canonical CLI thực tế **final → rollback V2 (`b8898364`) → deploy lại final: PASS**. Mỗi bước đạt 5/5 smoke; active image/state/lock đúng artifact; DB container/volume/start giữ nguyên và đủ 16 bảng/catalog/ACL khớp baseline `a33fd9a1…`. `dbAction=NONE_NO_RESTORE_OR_DROP`; không migrate, không rebuild trong cutover. Báo cáo từng bước và kiểm trước/sau nằm trong [gói execution](evidence/sprint8-quan-final-release-20261203/payload-manifest.json).

Recovery source-free từ kit final vào DB/network/volume mới riêng đã PASS: **verification-ready 13.6990765 giây**, **toàn operator 14.6662025 giây**. Kiểm đủ 16 bảng/catalog/owner/ACL/preflight và mutation ledger Snapshot+6 / Audit+2 / Watch+1, 13 bảng khác giữ nguyên. Live DB demo không được join/mutate trong drill. Media được bật lại và kiểm hash. [Report](evidence/sprint8-quan-final-release-20261203/final-recovery/new-data-recovery/report.json), [wrapper](evidence/sprint8-quan-final-release-20261203/final-recovery/new-data-recovery-wrapper.json).

RPO là đúng frozen dataset; RTO mục tiêu ≤900 giây. Actual trên là **same-Mac/cache ấm**, không chứng minh cold recovery, PITR hoặc khả năng phục hồi khi mất Mac. Backup/checkpoint/source/image/key/config chỉ giữ private trên Mac, **đến khi Quân yêu cầu xóa; không prune**. Có một máy demo, không có máy dự phòng. Các receipt/report PENDING/false lúc chụp được giữ nguyên; approval mới là file riêng.

## Nghiệm thu tính năng và 11 AC

Quân tổng hợp theo nguồn execution dưới đây, dùng CI/regression và kiểm delta để đánh giá thay đổi. Không replay accepted AB/C/D chỉ để đổi ngày/SHA; không gán kết quả từ source cũ sang source mới. Đây là kết luận cho **các AC chức năng/Compose trong phạm vi đã mô tả**, không chấp nhận NFR-01/NFR-05.

| AC | Bằng chứng và kết luận chức năng |
| --- | --- |
| AC-01 Auth | Login/me với role thật ở Mac; final CI auth/incorrect-password/token suites đạt. PASS chức năng; latency login FAIL riêng. |
| AC-02 Course | Năm course mới tạo/publish qua API thật; draft/ownership/publish regression final CI đạt. PASS phạm vi API authoring; không nhận đã chạy mọi màn instructor authoring UI. |
| AC-03 Enrollment | Guest return, student chưa enroll, một POST và ≤3 click tại 360/375/768/1440/1920 trên Mac. PASS. |
| AC-04 Video/resume | Mac phát/pause/save/reload/resume và phát đủ video 120 giây; Range/hash đúng, Quân xác nhận nghe rõ. PASS. |
| AC-05 Attempt lock | Final CI immutable-submit/changed-answer-retry/concurrency suites; Mac submit/reveal/retake đúng. PASS phạm vi đã kiểm. |
| AC-06 Grading | Accepted C aggregate giữ nguồn riêng; ca biên COV-04 chấm thật Q09 44/44, 6 HTTP đã được Linh peer ở #177; năm quiz mới 3/5 = 60% PASS. Final regression đạt. PASS. |
| AC-07 Progress | Accepted AB/D và UI giữ hash/clock nguồn; Mac video/quiz/course completion và failed-retake sticky đạt; final regression required/optional/zero denominator đạt. PASS. |
| AC-08 Analytics | Accepted official 298/298 API+DB +28 SQL; An 41/41 UI; Q09 COV-04/11/12; Mac owner/admin/foreign/student scope và responsive đạt. Chỉ thay frontend cover sau V2, core Analytics không đổi; final CI đạt. PASS supplied oracle/flow; không suy mọi dữ liệu ngoài oracle. |
| AC-09 RBAC | Final CI authorization/subject lookup và Mac owner/admin/foreign/student negative; runtime/operator/snapshot ACL/preflight target đạt. PASS phạm vi routes được kiểm. |
| AC-10 Tests/CI | Final checkout `14248550`: 433 Backend, 95.76% lines, 85 Frontend, 115 API và 6 player E2E; 2 job CI success. PASS. |
| AC-11 Deployment | Lựa chọn Compose trên Mac được chủ dự án chấp thuận; native ARM64, health/smoke, deploy/rollback/redeploy và source-free recovery thật đạt. Không chờ URL public. PASS. |

Nguồn chi tiết: [mapping lịch sử 23 dòng](sprint8-test-report-mapping-20261128.md), [Mac browser và thư viện](sprint8-course-library-and-mac-qa-20261203.md), [Q09](evidence/sprint8-quan-candidate-qa-20261201/q09-dbf078e/), [official](evidence/sprint7-an-official-ui-20261125/), [SEC peer](sprint7-quan-sec-review-20261113.md), [final CI](evidence/sprint8-quan-final-release-20261203/final-ci-proof.json).

Ba luồng E2E giữ nguồn: student enroll/video/resume và quiz/progress/Analytics có Mac delta; ownership/admin/flag-off có Compose nguồn An `9181cff` cùng final regression. **Không nhận cả ba là một lượt chạy mới trên final**. Mac trước final có 36 case riêng biệt tại V2, hai lỗi runner được giữ lại; final cùng Backend/migrations, delta ảnh bìa đã được kiểm thật bằng Chrome cổng 5174, thấy đủ sáu title và sáu cover. [Quan sát final](evidence/sprint8-quan-final-release-20261203/final-browser-cover-observation.json).

Tám SEC giữ mapping/126 probes và peer lịch sử, bổ sung final auth/RBAC/transaction tests, target ACL và mutation recovery. Không cộng các controls vào 126 hoặc tuyên bố đã kiểm mọi topology/route ngoài phạm vi.

## Năm khóa học bổ sung

Cả năm khóa có tên tiếng Việt, ảnh bìa dùng chung catalog/detail, quiz published **5 câu** (4 lựa chọn/câu, 1 điểm/câu). Đã kiểm API thực trước/sau enroll, không lộ đáp án và 60% PASS. Khóa cũ “Học Chủ động cùng EduTrack” giữ quiz/bài nộp lịch sử, không sửa điểm cũ. Bìa có fallback offline; không cần dịch vụ ảnh ngoài mạng.

## #46 — qualification mới, chưa phải campaign

Trên Docker Linux VM của Mac, source sạch `14248550`, DB/volume/network riêng, không có port host và không dùng DB demo: **10 VU / một iteration**, 59/59 checks, 69 HTTP request, 0 lỗi HTTP. Collector ghi **22 mẫu / 28 giây**, không omission, đủ PID/start/NSpid/container/cgroup/PSS role, VU/pool fresh. Before seeded-fields match, inventory16, index fingerprint; after 3 bounds/enrollment invariants đều0. [Assessment](evidence/sprint8-quan-final-release-20261203/qualification/assessment.json).

Engine 8 CPU / 8,217,600,000 bytes là **upper bound**, không phải tài nguyên còn dư/được dành riêng. Background PSS còn partial và được ghi rõ; không lấy phần thiếu bằng0 hoặc trừ RAM host để gán DB. Probe được build bằng Go1.27.4 Linux ARM64 từ archive official đã kiểm hash; image collector cùng source/hash rõ ràng. Ba lỗi actual của launcher/Desktop đã sửa, các failure giữ riêng. Scheduling/teardown của smoke chỉ giữ instance để quan sát; `workload.js` chính thức không đổi.

Profile `per-role-cgroup-v1` vẫn chặn campaign, chỉ qualification ≤30 giây. Chưa có campaign profile được nhận và **0/6 lượt 100/1.000 VU**; NFR-05 **NOT_EVALUATED**. Không đổi qualification này thành 1.000 VU PASS. Việc còn lại của #46: review qualification/resource envelope/reset/monitoring, triển khai phạm vi capture campaign được kiểm, sau đó 3 cặp đúng workload/ngưỡng đã chốt.

## #49 — NFR-01 vẫn FAIL

Tiêu chí giữ nguyên: **500 request đồng thời, P95 <500 ms, bcrypt cost12**, deadline30 giây. Diagnostic nguồn `94b3f412` cho 2 CPU236 HTTP200/264 timeout; 4 CPU478/22; lượt 8 CPU/8 libuv workers xác nhận500/500 HTTP200,0timeout nhưng **P95=20,303.42 ms**. Đây là single-wave diagnostics, không phải campaign20waves/3replica hoặc phép đo mới trên final. Backend/password/lockfiles final không đổi so với V2; không relabel số đo lên final.

16 control tuần tự mean≈228.92ms CPU/password, thread ticks chủ yếu ở workers. Arithmetic tại cost đó: 475×0.22892≈108.737 CPU-seconds; chia0.5s≈217.47 core-equivalents lý tưởng, **không phải dự báo mua máy hoặc chứng minh scale tuyến tính**. Điều này chưa cho một thay đổi code hợp lệ trên Mac8CPU đáp ứng gate. Không hạ bcrypt, cache kết quả password, bỏ auth, trả202 thay200 hoặc nới SLA. API12.1/OpenAPI và hai GET đã được sửa qua #172/#176; phần NFR khiến #49 tiếp tục mở, còn đầy đủ profile/replica theo protocol.

## Trạng thái issue và bàn giao

Phạm vi code/tính năng #14/#15/#16/#43/#44, SEC local #45, QA chức năng #47 và backup/release/Test Report #50/#51 có đủ bằng chứng nêu trên để Quân chốt đúng phạm vi, không suy toàn Sprint PASS. #46 và #49 tiếp tục mở. #52 là report/slide/trình bày/đánh giá chéo, không tự nhận hoàn thành từ source code hoặc tạo phiếu đánh giá thay thành viên.

Trước thuyết trình chỉ smoke release/health/media/account hiện hành và thiết bị trình chiếu; outsider vẫn dành cho demo, không replay/reset để thay ngày. Không nâng candidate hoặc dọn backup khi không có thay đổi cần thiết.
