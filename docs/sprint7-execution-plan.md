# Kế hoạch thực hiện Sprint 7 — phân công và nghiệm thu

Quân chốt kế hoạch ngày 08/11/2026 để nhóm triển khai. Baseline: main 1fa32e5480174afbb6274cf430481dc2e242990b sau #148. Sprint 5/6 giữ đóng. Refs #14, #15, #43, #44, #45, #46, #47, #48, #50, #51.

**Nguồn duy nhất về phương án/DTO:** [sprint7-contract.md](sprint7-contract.md). Tài liệu này thay checklist còn bỏ ngỏ trong bản kickoff. Đây là gói tài liệu trên nhánh chore/sprint7-contract, chưa cập nhật metadata issue, chưa có API mới hoặc evidence Sprint 7.

## 1. Quyết định điều phối

1. Linh không phải tự chọn lại bins/risk/drop-off: dùng contract đã chốt để hoàn thiện AC, giải nghĩa và tính expected độc lập. Nếu phát hiện mâu thuẫn, báo bằng ví dụ cụ thể; không đổi contract riêng trong một PR.
2. Quân code #43/#44 và điều phối #47. An tự làm browser/UI verification; Tú chủ trì #45 và #46. Như vậy Quân không phải viết Backend, làm mọi QA và vận hành load một mình.
3. Tài hiện không thể tiếp tục; không có đầu vào bắt buộc nào giao Tài. Giữ đóng góp matrix Sprint 6 đúng nguồn. Nếu Tài quay lại, Quân bàn giao một gói xác định, không đổi người thực hiện evidence đã có.
4. #50 của Tú chuẩn bị target/backup/preflight song song, chưa phải điều kiện để bắt đầu code Sprint 7. #51 giữ thuộc kế hoạch triển khai Sprint 8; chưa giao cho Tài khi chưa xác nhận có thể thực hiện.
5. Dùng nhánh feature/..., bugfix/... hoặc chore/... theo CONTRIBUTING. Mọi PR cần ít nhất một thành viên khác Approve chính thức; comment “đã review” không tự được ghi thành Approve.
6. Chỉ mở PR theo gói hoàn thành được, không gom cả sprint thành một PR lớn. Các PR thành phần dùng Refs; Closes chỉ khi đủ toàn bộ AC của issue.
7. Mốc D0–D6 là ngày tương đối kể từ lúc nhóm nhận kế hoạch, không phải cam kết ngày lịch chưa hỏi lịch rảnh. Ước lượng là effort làm việc tập trung, không gồm thời gian chờ.

## 2. Trình tự và các cổng bàn giao

| Mốc | Quân | Linh | An | Tú | Điều kiện chuyển bước |
|---|---|---|---|---|---|
| D0 | Q0: nhánh/contract/DTO; chuẩn bị task và skeleton test | L0: cập nhật backlog/issue theo contract; L1: bắt đầu expected | A0: tách client/types/components + mock DTO | T0: rà SQL/schema; T1: script/ma trận SEC; chuẩn bị DB/load | G0: contract peer review xong; DTO không còn placeholder |
| D1 | Q1: overview, aggregate module/histogram | L1: bàn giao expected module/histogram/video và case biên | A1: module/histogram UI từ mock | T0: EXPLAIN, đề xuất index nếu cần; chuẩn bị account/data tải | G1: expected độc lập có nguồn raw; Q1 unit/integration đạt |
| D2 | Q2: video/quiz APIs và tests | L2: risk expected, review semantics proxy | A2: bảng video/quiz/position chart | T1: probes SEC trên API đã có; T2: smoke load script | G2: #43 endpoint đầy đủ và An có API thật để nối |
| D3 | Q3: risk endpoint/tests; sửa finding Q1/Q2 | L2: đối chứng risk, cập nhật spec cũ | A3: At-risk UI, filters/null/empty/error | T1: ma trận risk/RBAC; load setup và redaction | G3: #44 có API thật + bảng risk dùng được |
| D4 | Q4: harness official và đối chiếu API/DB | L3: review actual so expected, report discrepancy | A4: browser trên head tích hợp, responsive | T2: baseline 100 và tải 1000 trên cùng revision/tài nguyên | G4: freeze revision để lấy evidence; finding được ghi cụ thể |
| D5 | Q4: fix lỗi Backend/CI; tổng hợp #47 | L3: chốt report metrics/#48 | A4: fix lỗi UI, rerun phạm vi ảnh hưởng | T1/T2: fix/probe lại; report #45/#46 | G5: peer Approve, CI phù hợp và không còn blocker chức năng/bảo mật |
| D6 | Q5: Sprint Review/retro/trạng thái issue | Review hồ sơ và phạm vi carryover thật | Bàn giao UI/DTO/player evidence | Bàn giao DB/security/load/rollout status | G6: nghiệm thu theo evidence; phần không đạt được giữ mở/chuyển tiếp minh bạch |

Có thể merge gói Backend trước khi xong UI nếu đủ AC của gói và dùng Refs. Có thể làm mock/UI/load harness ngay D0; không chờ mọi tài liệu của Linh hoặc mọi API mới xong.

Nếu một mốc trượt: người thực hiện ghi “đã có / còn thiếu / cần ai / bước độc lập tiếp theo” trong issue. Ưu tiên hoàn thiện metrics API + UI, risk API + UI, rồi QA/NFR; không tự cắt bỏ #45–#48 hoặc hạ target để ghi PASS.

## 3. Quân — công việc và điều kiện hoàn thành

Effort dự kiến 24–30 giờ, chia nhỏ để giảm chờ; không coi đây là thời gian đã thực hiện.

| ID | Công việc cụ thể | Đầu vào | Đầu ra/điều kiện xong | Người review |
|---|---|---|---|---|
| Q0 | Chuẩn bị baseline/nhánh; chốt contract, DTO, PR/task breakdown | Main sau #148; source S6; tài liệu gói này | Nhánh đúng; untracked giữ nguyên; quyết định/DTO đầy đủ; PR docs dùng Refs | Linh review nghiệp vụ, Tú review nguồn |
| Q1 | Overview: module completion/histogram; tổng hợp set-based | Contract §2–3; L1 | GET overview + tests rỗng/biên/module0; count bins đúng; không phụ thuộc learner page | Tú SQL/quyền, Linh expected |
| Q2 | Bảng video/quiz; proxy có disclaimer; attempt/question metrics | Contract §4–5; T0; L1 | Hai GET phân trang; samples/legacy/tie90%/raw pass; không lộ answer | Tú + Linh |
| Q3 | Risk active cohort, activity/grace/mean/các mức/filter | Contract §6–7; L2 | GET risk-students, summary trước filter/page; time boundary xác định; feature toggle; không ghi DB | Tú code/quyền, Linh rule |
| Q4 | Tests nghiệp vụ/API; harness official + CI + phối hợp #47 | Expected Linh; implementation/API | Đối chiếu expected độc lập qua DB/API; reuse regression; current head evidence; CI artifact gắn SHA, không chứa credential | Linh/An/Tú theo phạm vi |
| Q5 | Tích hợp main, review PR các bạn, hồ sơ nghiệm thu | G4/G5 | Danh sách issue đạt/chưa đạt; test report; Review/retro; rollout state tách riêng | Linh + người có evidence |

File dự kiến phụ trách: docs/openapi-spec.yaml; backend/services/advanced-analytics.service.js; backend/services/risk-students.service.js; backend/routes/advanced-analytics.routes.js; backend test files tương ứng; tests/sprint7/official/ và workflow nếu cần. Đây là đường dẫn dự kiến, chưa phải file đã tạo.

Tái dùng authorization/error conventions; không sửa logic chấm quiz hoặc Watch Time chỉ để đơn giản aggregate. Nguồn “best stored average” khác “raw pass” phải có test riêng. Chỉ thêm index sau khi Tú có EXPLAIN và migration rõ ràng.

## 4. Linh — công việc và điều kiện hoàn thành

Effort dự kiến 12–16 giờ. Đầu ra phải cho người khác kiểm bằng phép tính, không chỉ là danh sách số không có nguồn.

- **L0 / D0:** cập nhật docs/backlog.md và body/assignee/dependency của #14/#15/#43–#48 theo gói này. Dùng UI-08 + UI-10 Responsive đúng SRS. Quân nhận #43/#44/#47; An #14/#15; Tú #45/#46; Linh #48. Cập nhật Project đúng trạng thái thật, không tự Done.
- **L1 / D1:** docs/sprint7-ground-truth.md và dữ liệu JSON/CSV có UUID alias mapping, nguồn raw, công thức và expected. Quân/An dùng để test, nhưng Linh không import service Backend để tính expected.
- Bộ **S7-A empty**: không enroll/submission/session; module có/không required. Count0, ratesnull; arrays bins đủ.
- Bộ **S7-B boundaries**: scores0/19.99/20/39.99/40/59.99/60/79.99/80/100 và learner/quiz có nhiều attempts; modules0/partial/full; có dropped/completed. Tổng histogram phải bằng pair count.
- Bộ **S7-C video/quiz**: instrumented counters0/positive, legacynull, max_position ở0/10/89.99/90/100% hoặc duration đủ để phân biệt; session open/ended; seek; đồng hạng proxy; nhiều attempts và câu bỏ trống. Ghi rõ mỗi mẫu nằm bin nào, denominator và raw pass.
- Bộ **S7-D risk**: asOf UTC cố định; đúng 7d, >7d 1s, grace đúng 7d, active/completed/dropped, không progress/không quiz, 49.995 aggregate từ49.99 và50.00, 50.00, điểm best khác latest, timestamp tương lai. Expected riskLevel/reasons/summary/filter/page cho từng learner.
- **L2 / D2–3:** đồng bộ at-risk-rules.md/analytics-events.md/analytics-metrics-spec.md theo contract; bỏ câu khẳng định max_position là thời điểm thoát thật; ghi stored vs raw đúng metric. Không sửa lịch sử acceptance hoặc evidence cũ.
- **L3 / D4–6:** so expected với actual của Quân/An, ghi discrepancy có expected/actual/input/SHA và kết luận. Hoàn thiện glossary + demo explanation #48; review PR Quân về contract và số liệu.
- Nhánh: chore/PM-DROPOFF-01-sprint7-spec hoặc theo quy tắc nhóm; có thể PR1 docs/fixtures trước, PR2 nghiệm thu sau. PR1 Refs #48; chỉ Closes #48 khi có cả giải nghĩa và đối chiếu implementation đạt.

## 5. An — công việc và điều kiện hoàn thành

Effort dự kiến 18–24 giờ.

- **A0 / D0:** client/types cho bốn GET; mock dựa đúng contract; xác định data-testid. Mock ghi rõ source; không gọi đây là kết quả API thật.
- **A1 / D1:** #14 module chart và histogram. Giữ headline S6; aggregate server độc lập page/search của learner table. Có null/0, no submission, module0, loading/error/retry riêng.
- **A2 / D2:** bảng video/quiz, position bins, proxy label/tooltip đúng giới hạn seek/open sessions; số sample và đơn vị; page row ổn định.
- **A3 / D3:** #15 bảng “Cảnh báo học viên”, 4 filter ALL/HIGH_RISK/MODERATE_RISK/ON_TRACK; summary không đổi khi filter/page; reasons tiếng Việt map code; thiếu quiz không hiện0 hay “an toàn”; route/moduleoff503 có thông báo.
- **A4 / D4–5:** chạy browser với API thật trên DB riêng. Ba widths1440/768/375; đổi khóa nhanh không lẫn dữ liệu; failure một panel không phá KPI; quyền teacher khác/student không thấy dữ liệu; bộ S7-B/C/D khớp DTO. Video playback cũ giữ provenance S6; chỉ chạy lại phần ảnh hưởng nếu product thay đổi.
- Đầu ra: ảnh/trace/log có UI SHA, Backend SHA, migration revision, fixture source và số ca pass/fail/skip; redacted. Nguồn mock khác nguồn API thật.
- Nhánh: feature/FE-ANALYTICS-02-dashboard và feature/FE-AI-01-risk-students. #14/#15 có thể hai PR hoặc hai gói tuần tự; chỉ Closes khi đủ UI + integration evidence.
- Review: Quân kiểm DTO/error integration; Linh kiểm nhãn/ý nghĩa/expected. An vẫn tự thực hiện browser phần mình để giảm tải Quân.

## 6. Tú — công việc và điều kiện hoàn thành

Effort dự kiến 18–24 giờ; #50 chỉ chuẩn bị kế hoạch trong Sprint 7, rollout thực tế theo target riêng.

- **T0 / D0–1:** rà joins/cohort/timestamp/NUMERIC với Quân; EXPLAIN ANALYZE trên fixture lớn DB test; đề xuất index có số liệu, không tự thêm bảng. Nếu cần007: Tú viết duy nhất007, preflight/upgrade/downgrade policy và grants ảnh hưởng; Quân review.
- **T1 / #45 / D0–5:** lập docs/sprint7-security-review.md map SEC-01–08 → route/setting/probe/evidence. Trọng tâm mới: instructor chéo khóa, student, JWT hết hạn, UUID/query injection, trùng query, không lộ answer/SQL/secret, cache isolation, read-only endpoints, toggle; kiểm lại boundary runtime/operator khi schema/quyền có thay đổi.
- SEC-08 đánh giá ba course actions đang có và giới hạn audit của S6. Không tự nhận đổi vai trò/chính sách chấm điểm đã được hỗ trợ. Nếu route mới thuộc nhóm nhạy cảm phát sinh, Quân xử lý transaction/audit trong PR riêng; không “PASS đủ8” bằng cách bỏ qua route hiện có.
- Có thể tái dùng evidence cũ theo SHA khi thành phần không đổi; phần ảnh hưởng mới phải có actual. Quân xử lý finding auth/app, An xử lý client/CORS integration; Tú tổng hợp và peer review.
- **T2 / #46 / D1–5:** thực hiện kế hoạch load ở §7; Quân hỗ trợ account/flow và fix query, An cung cấp thứ tự request UI. Tú là người chạy/report, không ghi thành Tài thực hiện.
- **T3 / #50 / song song:** chốt danh sách target thông tin cần có, backup/restore và preflight plan. Ghi rollout pending cho tới khi nhóm chỉ định target và thao tác; không migration/grants/seed/load lên Neon chung trong gói này.
- Nhánh: chore/SEC-ALL-01-sprint7-review và chore/QA-LOAD-01-sprint7-load. Review: Quân kiểm script/flow; Linh kiểm tiêu chí, kết quả; An đối chiếu request thực tế.

## 7. Kế hoạch tải đã chốt cho #46

### Công cụ và môi trường

Chọn k6 HTTP với constant-vus, không dùng 1.000 browser. Mỗi VU là một người dùng logic giữ vòng tương tác; không gọi 1.000 VUs là 1.000 request đồng thời. Tài liệu chính thức: [Constant VUs](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-vus/), [metrics](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/), [thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/).

SUT/DB test cô lập, không dùng Neon; cùng commit, cấu hình pool, DB/index, CPU/RAM và dataset giữa baseline/load. Dùng PostgreSQL Docker local hoặc máy test riêng được nhóm chỉ định; ghi phần cứng/thông số và phiên bản tool thật. Không mua/cấp dịch vụ mới trong kế hoạch.

### Dataset/workload cố định

- Dataset lớn tái tạo được, seed cố định: 1.000 accounts duy nhất (900 student/100 instructor), 100 course published; mỗi student enroll 5 course, 4 video, 2 quiz/course. Dữ liệu progress/submission/session phân bố xác định, không tất cả rỗng.
- Baseline100 VUs dùng90 student/10 instructor; load 1000 dùng900/100. Mỗi VU giữ cùng identity, chỉ thao tác tài nguyên của mình. Thiết lập JWT qua login/setup trước từng run, không log token/password; không tính login setup vào response timings mục tiêu.
- Student loop: đọc My Courses, đọc progress một lesson đã enroll, ghi progress/watch hợp lệ theo flow hiện có; rotate courses; think-time3 s giữa request. Counter chỉ tăng theo thời gian playing mô phỏng, giữ MAX/retry, không giả counter vượt elapsed.
- Instructor loop: đọc Analytics cơ bản, overview, videos, quizzes, risk-students của khóa sở hữu; xoay vòng, think-time3s. Có kiểm body/schema và HTTP success, không chỉ bắn /health.
- Giữ mix và thứ tự vòng giữa hai tải; fixture reset chỉ trên DB test riêng, cùng seed/snapshot xuất phát mỗi run. Video binary/CDN throughput không nằm trong metric HTTP này.
- Auth token còn hiệu lực toàn run; refresh/login ngoài cửa sổ đo nếu cần, không tạo 401 giả do token hết hạn.

### Phép đo và kết luận

- Mỗi run: warmup60 s, steady5 phút, cooldown30 s. Chỉ steady được dùng để so sánh; tag riêng từng endpoint và scenario.
- Chạy3 cặp baseline 100/load 1000 trên cùng revision/tài nguyên, giữ raw kết quả cả ba; báo median P95 của mỗi endpoint và toàn workload.
- Chỉ số suy giảm = (P95_1000 / P95_100 - 1)*100%. Mục tiêu NFR-05: <20% cho toàn workload và từng endpoint mục tiêu; request failures<1%, response checks>=99% ở mỗi run. Không gộp endpoint nhanh để che endpoint chậm.
- Theo dõi CPU/RAM/DB connections/error/throughput, đặc biệt máy phát tải. Run generator thiếu tài nguyên hoặc không duy trì được số VU thì INVALID, không dùng làm bằng chứng sản phẩm pass/fail; ghi nguyên nhân và điều chỉnh bố trí máy, giữ target.
- NFR-01: P95<500ms ở 500 request đồng thời là phép kiểm riêng của #49/Sprint8; không nhận test1.000 VUs có think-time là đã chứng minh NFR-01.
- Report gồm commit/config/dataset seed, hardware, thời điểm, command redacted, raw summary JSON, metrics theo endpoint, các invariant trước/sau và kết luận PASS/FAIL/INVALID.
- Nếu không đạt: ghi finding (endpoint/EXPLAIN/tài nguyên/actual/target), Quân/Tú fix nguyên nhân trong scope rồi đo lại trên head mới. Nếu chưa xử lý được thì #46 còn mở; carryover phải nêu rõ khi nghiệm thu, không hạ ngưỡng hoặc bịa PASS.

Full load chạy có chủ đích ngoài CI mỗi PR; CI chỉ smoke script trên DB riêng ở tải nhỏ và không tuyên bố thay cho run1000.

## 8. Gói QA #47 và tiêu chí đóng

Quân điều phối #47; Linh phụ trách expected độc lập, An browser/E2E, Tú DB/security/load. Ghi đúng người chạy và SHA.

- Chuẩn bị docs/sprint7-test-matrix.md: S7-MOD, S7-HIST, S7-VID, S7-QUIZ, S7-RISK, S7-SEC, S7-LOAD, S7-E2E; mỗi case có source/expected/actual/status/evidence.
- Ba kịch bản hệ thống: (1) instructor tạo/publish → student enroll/video/resume/progress; (2) quiz start/submit/result → course progress/Analytics; (3) hai instructor khác ownership + admin + risk/Analytics đúng expected, toggle không phá core.
- Map AC-01–11 tới evidence thật. AC-11 chấp nhận một trong hai lựa chọn SRS: URL public hoạt động hoặc docker-compose up một lệnh chạy được flow. Có thể nghiệm thu compose trên DB riêng, không cần chờ Neon; nếu compose chưa chạy được thì giữ AC-11 pending, không nhận CI unit/build thay deployment.
- Regression đang có được chạy trên head tích hợp; không mở lại kết luận Sprint5/6. Test mới kiểm đổi dữ liệu sau load/activity, null/0, tính độc lập pagination, RBAC, featureoff và failure isolation.
- Coverage business logic>=60%, CI build/test đạt, không lỗi lint nghiêm trọng. Không cố định số test255/54 vì Sprint7 sẽ thêm cases.
- Issue #47 chỉ đóng khi map đủ 11 AC và 3 E2E có evidence; phần chưa đạt vẫn ghi pending, không đóng bằng câu “chuyển #51” khi chưa đủ AC.
- DoD Sprint7: #14/#15/#43/#44/#45/#46/#47/#48 đạt AC, review/Approve, CI phù hợp và evidence; phần carryover còn thật phải được Quân quyết định ghi rõ, không tuyên bố toàn bộ Sprint7 đã đạt khi thiếuNFR/AC bắt buộc.

## 9. PR, review và tránh đụng file

| Gói | Nhánh gợi ý | Người chính | Reviewer chính | Từ khóa |
|---|---|---|---|---|
| Contract/plan | chore/sprint7-contract | Quân | Linh + Tú | Refs các issue; không Closes implementation |
| Spec/expected | chore/PM-DROPOFF-01-sprint7-spec | Linh | Quân + Tú | Refs #48 trước khi nghiệm thu |
| DB index nếu cần | chore/DB-sprint7-indexes | Tú | Quân | Refs #43/#44/#46 |
| Aggregate APIs | feature/BE-ANALYTICS-01-advanced-analytics | Quân | Tú + Linh | Closes #43 khi đủAPI/tests |
| Dashboard | feature/FE-ANALYTICS-02-dashboard | An | Quân + Linh | Closes #14 khi đủUI/integration |
| Risk API | feature/BE-AI-01-risk-students | Quân | Tú + Linh | Closes #44 khi đủ |
| Risk UI | feature/FE-AI-01-risk-students | An | Quân + Linh | Closes #15 khi đủ |
| Security/load | hai nhánh T1/T2 | Tú | Quân + Linh | Closes #45/#46 theo report tương ứng |
| QA toàn hệ thống | chore/QA-AC-01-sprint7-evidence | Quân | Linh + An/Tú | Closes #47 khi đủ 11 AC |
| Metrics nghiệm thu | nhánh follow-up của Linh | Linh | Quân + An | Closes #48 sau đối chiếu |

Quân là người sửa OpenAPI/router/CI chung; Linh sửa spec/glossary/expected; Tú sở hữu migration mới; An sở hữu frontend. Khi cần thay file người khác, báo issue trước để tránh hai PR cùng thay contract hoặc migration số007. Không cùng push một nhánh nếu chưa thống nhất người quản lý.

Ghi evidence theo đường dẫn docs/evidence/sprint7-<người>-<ngày>/, gồm README nguồn SHA và môi trường; không commit credentials/token/account password. Có thể dùng alias/UUID synthetic và JSON actual đã redacted.

## 10. Cập nhật tiến độ và hành động ngay

Mỗi bạn chỉ cần cập nhật khi có đầu ra hoặc blocker, theo mẫu:

- TaskID/issue và head:
- Đã có:
- Expected/actual và evidence:
- Còn thiếu/đang chờ ai:
- Phần độc lập đang tiếp tục:
- PR/CI và reviewer cần tiếp nhận:

Bước ngay sau khi Quân gửi phân công: Linh nhận L0/L1; An nhận A0; Tú nhận T0 và khung T1/T2; Quân review/phát hành Q0 và bắt đầu skeleton Q1. Không ai chờ Tài hoặc chờ rollout để bắt đầu các phần này.

## 11. Phần Quân đã chuẩn bị local

- Đã fetch main sau #148 và tạo nhánh chore/sprint7-contract từ 1fa32e5. Trạng thái commit/push/PR xem GitHub thực tế; tài liệu này ghi phạm vi chuẩn bị, không phải trạng thái live của PR.
- Đã viết contract, bốn API/schema planned trong OpenAPI, [bốn DTO mẫu synthetic](examples/sprint7-responses.json), [matrix NOT_RUN](sprint7-test-matrix.md), kế hoạch này và [tin nhắn + body/comment cho từng issue](sprint7-team-assignment-and-issue-drafts.md).
- Đã cập nhật backlog và chú thích chuyển tiếp ở các spec cũ, giữ nội dung nghiệm thu Sprint 5/6. Có [mô tả PR soạn sẵn](sprint7-contract-pr-body.md) để mở PR tài liệu; phần mô tả PR và handoff là draft local, không cần đưa vào commit sản phẩm.
- Đã kiểm YAML/JSON, ref nội bộ, bảo toàn cấu trúc API cũ, shape/constraints cơ bản và count invariants của DTO mẫu, liên kết tương đối và git diff --check. Không nhận đây là full OpenAPI linter hoặc kết quả test sản phẩm Sprint 7.
- Manifest trước chuyển nhánh gồm 155 file untracked; chỉ hai file kickoff/handoff local được cập nhật có chủ đích, các báo cáo còn lại giữ nguyên hash. Không stage hàng loạt.
- Quân xác nhận đã gửi tin nhắn nhóm cùng contract và kế hoạch. Bước tiếp theo của Q0 là phát hành PR tài liệu để peer review; Q1 có thể bắt đầu trên nhánh implementation riêng trong lúc Linh/An/Tú làm phần độc lập.
- Gói này chưa triển khai API, chạy QA/load hoặc rollout DB; không chứng minh metadata issue/Project đã được cập nhật. Các đầu ra đó cần thực hiện theo task/mốc ở trên.
