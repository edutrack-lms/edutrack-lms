# Tú — peer review QA, SEC Compose và qualification, 18/11/2026

Refs #45, #46, #47, #48. Codex hỗ trợ Phạm Văn Tú thực thi. PR #161 đã merge; main/release được Quân chọn là `530ae6e23e70eafa4f2706423790d6c890f0657d`. PR QA được review tại `d2f6c07044a028cfc45de6f34e372770212aed85` (#162); tài liệu expected của Linh tại `7ff15d18e57330a5bd243fad537845dd5027a583` (#163).

## Kết luận hiện tại

| Hạng mục | Kết luận |
| --- | --- |
| Review #162 | **Request changes đã gửi** cho binding raw bytes/object tại head `d2f6c07`, bằng tài khoản cá nhân `vantu242006-wq` |
| Mapping SEC-01–08 | **Xác nhận phạm vi Compose local riêng** theo target Quân chọn; không giữ production-domain pending làm gate cho target local |
| Qualification nhỏ | **HTTP/transport PASS**, nhưng **resource qualification BLOCKED_RESOURCE_ENVELOPE_MISMATCH** |
| Campaign 3 cặp 100/1.000 VU | **NOT_RUN**; chưa có envelope tài nguyên được xác nhận |
| Expected #163 | Đã nhận 4 bộ tính tay/5 JSON payload; raw adapter và mapping đầy đủ còn cần peer chốt |
| #50/#51 | **ROLLOUT_PENDING**, tách riêng khỏi target nghiệm thu Compose; không thao tác Neon |

Evidence và hashes: [verification](evidence/sprint7-tu-peer-qualification-20261118/verification.json). [Review chính thức5960443229](https://github.com/edutrack-lms/edutrack-lms/pull/162#pullrequestreview-5960443229), [inline finding](https://github.com/edutrack-lms/edutrack-lms/pull/162#discussion_r4617072481); gửi ngày18/11/2026 sau khi Tú duyệt riêng.

## 1. Review PR #162

Đã kiểm **77 hash** runtime/tooling/artifact của Quân, tất cả khớp Git tại head được review. Backend runtime, frontend source và migrations không đổi giữa `bffaef7` → `530ae6e` → `d2f6c07` trong các phạm vi đã ghi ở [source integrity](evidence/sprint7-tu-peer-qualification-20261118/qa-source-integrity.json).

Tú chạy lại **21/21 guard/comparator/input tests**, 0 fail/skip, và **10 kiểm soát runner integration**, đều đạt. Đây là oracle synthetic để kiểm hạ tầng; **zero official S7 expected passes**. CI đúng head có **4/4 job success**: [pipeline44306333538](https://github.com/edutrack-lms/edutrack-lms/actions/runs/44306333538), [Compose44306333445](https://github.com/edutrack-lms/edutrack-lms/actions/runs/44306333445). CI checkout merge `b90743e`; log test-and-build ghi Backend375/375 và Frontend76/76, 0 fail/skip. Đây là nguồn CI, không nhận thành regression375 local của Tú.

### [P2] Raw hash có thể không thuộc dữ liệu được nạp

Tại `scripts/sprint7-official-qa.cjs:29–30`, `readPrivate(cfg.rawFile)` parse JSON từ lần đọc đầu; `fs.readFileSync(cfg.rawFile)` đọc lại để hash. Nếu file đổi giữa hai lần đọc, loader dùng object A nhưng metadata/expected binding dùng hash B.

Đã tái hiện bằng **fault injection có kiểm soát**, chỉ thay một raw file mới private trong DB test mới; không sửa source Backend hoặc runner. A/B đều là fixture synthetic rỗng hợp lệ, khác `courses.title`. Expected trỏ hash B và kiểm 8 giá trị không đổi giữa hai nguồn. Runner exit0, `COMPARISON_PASS`, 8/8; DB thực nạp title A trong khi báo cáo ghi hash B. Đây là sai provenance dù các assertion đã cung cấp cùng giá trị; không nhận 8 ca synthetic này thành official S7 passes. [Proof](evidence/sprint7-tu-peer-qualification-20261118/qa-raw-binding-proof.json).

Đề nghị Quân đọc raw **một lần** qua guard private/no-follow/size/mode, parse và hash cùng bytes đã giữ trong memory. Expected cũng cần parse và ghi source hash từ cùng bytes, không đọc lại cuối lượt. Thêm negative control cho file đổi sau lần đọc: runner phải dùng nhất quán A/hashA hoặc từ chối, không được nạp A/hashB. Đây là finding của công cụ QA, không kết luận Backend lộ dữ liệu hay công thức sản phẩm sai. Sau fix cần head/CI mới và review delta trước Approve.

## 2. SEC-01–08 theo target Compose local

Target do Quân chọn: production frontend/Nginx + Backend runtime + PostgreSQL riêng, loopback gateway, AC-11 theo lựa chọn Compose của SRS. Lượt này **không build/up một stack Compose mới**; dùng CI gateway/audit mới của #162 và tái sử dụng evidence đã kiểm theo nguồn dưới đây. Không đổi nhãn những lượt cũ thành lượt chạy mới.

| SEC | Bằng chứng và nguồn | Kết luận cho target local |
| --- | --- | --- |
| 01 JWT | 126 probes + regression auth/token của Tú tại `bffaef7`; gateway JWT/24GET trong CI #162 | PASS phạm vi route/target đã kiểm; secret ngẫu nhiên, file private theo launcher đã review |
| 02 RBAC | Owner/admin, student/foreign, auth/ownership trước flag503; API-on/off Compose và CI mới | PASS; không lấy ẩn UI làm bằng chứng quyền |
| 03 object/body | Evidence Tú tại `bffaef7`: 32GET/1TCP, hai owner/cohort, 4 negative controls; source ứng dụng không đổi | PASS body/access isolation local; không suy thành kiểm CDN/cache mọi môi trường |
| 04 ownership | Foreign403; mutation denied/no-op; 16 bảng bất biến qua GET trong probe và gateway CI | PASS phạm vi route hiện hữu |
| 05 password/secrets | Bcrypt/auth/safeDTO suites; private files 0700/0600; source/secret boundaries Compose đã review | PASS phạm vi local; không nhận audit mọi log/history/production |
| 06 validation/SQL | 59 validation probes trong126, parser/guard/parameter binding regression; source ứng dụng không đổi | PASS tập input/source đã kiểm; finding raw-binding ở runner được ghi riêng |
| 07 CORS/CSRF | Browser12+1 của Tú tại `bffaef7`; gateway header smoke mới; frontend target dùng `/api` cùng origin | PASS policy local theo target đã chọn; không giả nhận browser rerun mới; cookie-session CSRF N/A với Bearer hiện tại |
| 08 audit | Gateway successful publish/unpublish/delete, denied/no-op; inspector owner READ ONLY mới; forced rollback lấy suite regression nguồn đã định danh | PASS ba action hiện hữu; Backend grants không được nới; role-change/grading-policy chưa có route vẫn N/A |

Mapping trên đủ để Tú/Quân chốt phạm vi local; production/domain/credential rollout ở #50/#51 là phạm vi riêng, không phải lý do giữ local target pending. Báo cáo này chưa tự đóng #45/#47 hoặc đăng review Approve; formal peer acceptance và hồ sơ nhóm vẫn được ghi riêng. Kết quả kỹ thuật trước tiếp tục xem [bàn giao17/11](sprint7-tu-handoff-20261117.md), [SEC peer của Quân](sprint7-quan-sec-review-20261113.md).

## 3. Qualification #46 đã chạy và resource blocker

Đã xác minh bảy source hashes trong campaign inputs của Quân; seed `s7-final-20261118`, `asOf=2026-11-18T00:00:00.000Z`, fingerprint `eb0ca86f2df9522b70384810150012db6df8bd234c46b391a78c2b7dec214834` khớp dataset offline và fixture mới thực nạp.

Release thực thi `530ae6e`, Node22.23.4/PG14.24/k6 1.4.0. SUT giữ launcher pool5, connection timeout5s, statement timeout30s, TCP/UTC/advanced=true theo hồ sơ Quân; khác default connection timeout20s của sản phẩm và không sửa default đó. [Entry point qualification](evidence/sprint7-tu-peer-qualification-20261118/qualification-entrypoint.js) riêng private import smoke component hiện có: constant10VU,30s,gracefulStop10s, thresholds transport 0 lỗi/100% checks. Official390s workload/comparator không đổi. Collector ghi component smoke; actual entrypoint/options/hash riêng được ghi rõ trong [transport envelope](evidence/sprint7-tu-peer-qualification-20261118/qualification-transport.json).

- **138 requests,118 checks đạt,0 checks fail,0% HTTP failures,20 iterations**. Không có steady300s/P95 degradation campaign.
- Monitor cửa sổ20s nằm trong lifetime generator: **8 mẫu**, VU thực **10 ở cả8 mẫu**, omissions `[]`. Khoảng bắt đầu mẫu lớn nhất3079ms dù interval khai báo2000ms, mỗi sample1063–1516ms do Docker one-shot; giữ timing thực, không gọi là lấy mẫu chính xác2s. [Monitoring](evidence/sprint7-tu-peer-qualification-20261118/qualification-monitor.json).
- Before seeded fields khớp, `baselineClean:null` giữ nguyên chờ review defaults/reset trace. After chỉ `lesson_progress`/`watch_sessions` đổi, ba invariant đều0. Fixture đã mutated được giữ, không tái dùng cho campaign. [Before](evidence/sprint7-tu-peer-qualification-20261118/qualification-before.json), [after](evidence/sprint7-tu-peer-qualification-20261118/qualification-after.json).

**Resource qualification chưa đạt.** Docker info trả `CgroupDriver=none`, warning chạy rootless không có cgroups. DB HostConfig khai báo1CPU/2GiB nhưng cả8 mẫu Docker stats báo memory limit8GiB của host; generator khai báo1CPU/512MiB nhưng PID cgroup cũng phản ánh2CPU/8GiB của host. HostConfig là declaration, không chứng minh limit thực hoặc số đo resource tách riêng theo role. Omissions rỗng chỉ chứng minh collector thu được giá trị, không tự chứng minh monitoring hợp lệ. Trong cửa sổ còn ghi8 throttle events/377032µs trên cgroup host, không quy cho một role hay sản phẩm. [Resource assessment](evidence/sprint7-tu-peer-qualification-20261118/qualification-resource-assessment.json).

Không đặt `monitoringValid=true`/`fixtureResetVerified=true`, không chạy campaign1.000VU, không kết luận NFR-05 đạt hoặc thiếu năng lực chỉ từ smoke. Finding này thuộc candidate Cloud hiện tại, **không suy thành nguyên nhân/validity của sáu run lịch sử**.

Đề nghị Quân/Tú chọn môi trường test có resource controls hiệu lực và xác minh lại, hoặc cùng duyệt envelope/topology cùng-host thực tế và cách đo theo role rồi qualification lại. Không tự restart/reconfigure daemon chung, mua máy, tăng pool hoặc thêm007. Raw cũ vẫn chưa tìm thấy trong nguồn đã kiểm nhưng theo quyết định Quân không chặn campaign mới nếu qualification/envelope mới đầy đủ; hiện gate chặn là resource envelope.

## 4. Tiếp nhận #163 và bước tiếp theo

Đã đọc 4 bộ A–D và parse **5 JSON payload** tại source #163; đối chiếu số học histogram10, Watch940s, position5/completion20%/drop share40%, quiz average50/pass33.33%/hardest25%, raw average49.995<50 và risk summary5. Đây là review tài liệu độc lập, **chưa phải actual API/DB/UI PASS**.

PR chỉ thêm Markdown; Quân nhận vai trò adapter theo phân công. Cần raw rows/requests theo intake, mapping đủ các row/FK/timestamp và peer xác nhận của Linh. Có23 alias rows,8 UUID được JSON tham chiếu chưa có trong bảng alias; S7-B nói Quiz3 nhưng cấu trúc module mới ghi Quiz1/Quiz2, cần xác nhận vị trí/required để giữ đúng mẫu số. A/B/C dùng clock14:00Z, D12:00Z: tách gói raw/expected theo clock hoặc chủ nguồn duyệt common clock; không tự sửa expected cho khớp app. [Intake audit](evidence/sprint7-tu-peer-qualification-20261118/expected-intake.json).

Thứ tự còn làm: Quân sửa binding runner #162 → Tú kiểm delta/head/CI và review lại; cùng Quân chốt resource envelope rồi qualification lại trước sáu full runs; Quân/Linh chốt raw adapter, An kiểm UI cùng hash/clock. #50/#51 giữ rollout gate riêng. Toàn bộ dữ liệu/fixture cũ được giữ; SUT/generator đã dừng, QA container được dừng và giữ volume cùng DB/schema mới. Gói evidence này chưa commit/push tại lúc cập nhật; review Request changes đã được gửi theo link ở trên.
