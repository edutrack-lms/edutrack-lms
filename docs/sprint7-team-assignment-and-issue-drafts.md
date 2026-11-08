# Nội dung Quân gửi nhóm và cập nhật issue — Sprint 7

Bản soạn sẵn ngày 08/11/2026; chưa đăng comment, thay body issue, đổi assignee hoặc gửi tin nhắn. Khi gửi nhóm, đính kèm [contract](sprint7-contract.md) và [kế hoạch](sprint7-execution-plan.md), hoặc dùng link PR/commit thật sau khi gói tài liệu được đưa lên GitHub. Không đưa link main tới file chưa có trên main.

## 1. Tin nhắn nhóm — Quân có thể gửi nguyên văn

Mọi người ơi, #148 đã merge tại main 1fa32e5, #13/#40 đã đóng. Mình chốt Sprint 6 hoàn tất; rollout DB vẫn theo #50/#51.

Để Sprint 7 làm song song và giảm thời gian chờ, mình chốt phương án trong contract/kế hoạch gửi kèm:

- Analytics giữ KPI và công thức Sprint 6; bổ sung module completion, phổ điểm 5 bins cố định, bảng video/quiz. Dùng Chart.js đang có.
- Drop-off dùng proxy theo phân bố vị trí xem tối đa, ghi rõ ảnh hưởng seek/phiên chưa kết thúc; không nhận là mốc thoát thực.
- At-risk theo luật >7 ngày không cập nhật tiến độ video và điểm best stored trung bình <50%; có HIGH/MODERATE/ON_TRACK, grace 7 ngày và xử lý thiếu điểm. Công thức/ca biên đã ghi rõ, các bạn không cần tự chọn lại.
- Test/fixture/load chỉ dùng môi trường riêng. Chưa áp thay đổi hoặc chạy tải trên Neon chung.

Phân công và thứ tự:

1. **Linh — #48:** nhận L0/L1 ngay: cập nhật AC/backlog/issue/Project theo contract, tính expected độc lập cho module/histogram/video/quiz/risk. Bộ đầu tiên bàn giao D1, risk D2. Sau đó đồng bộ tài liệu cũ và đối chiếu actual với expected. Nếu thấy mâu thuẫn thì gửi ví dụ cụ thể, không đổi công thức riêng.
2. **Mình — #43/#44 và điều phối #47:** chuẩn bị contract/OpenAPI, Backend overview → video/quiz → risk, tests và harness API/DB/CI. Mình tiếp nhận điều phối QA khi Tài chưa tiếp tục được.
3. **An — #14/#15:** nhận A0 ngay, dựng types/client/mock từ DTO; D1 module/histogram, D2 video/quiz, D3 risk, D4–5 tích hợp API thật và kiểm browser 1440/768/375. Mỗi panel có loading/empty/error/retry riêng; giữ source UI/Backend SHA khi gửi evidence.
4. **Tú — #45/#46:** nhận T0 và khung kiểm bảo mật/load ngay. Rà query/schema/index, tổng hợp SEC-01–08; chủ trì k6 baseline 100/tải 1000 trên DB test riêng, mình hỗ trợ flow và sửa Backend. Chuẩn bị target/backup/preflight #50 song song; chưa rollout khi target chưa được chỉ định.
5. **Tài:** hiện chưa giao việc chặn tiến độ; mình giữ nguyên phần matrix bạn đã bàn giao. Khi bạn tiếp tục được, nhóm sẽ bàn giao gói cụ thể theo trạng thái lúc đó.

D0–D6 là mốc tương đối từ khi nhóm bắt đầu: D0 contract/mock/harness; D1 expected + overview; D2 video/quiz; D3 risk; D4 tích hợp và đo; D5 sửa lỗi/review; D6 nghiệm thu. Linh, An, Tú có thể bắt đầu phần độc lập ngay, không chờ toàn bộ Backend hoặc rollout.

Quy ước PR: Quân sửa OpenAPI/router/CI chung; Linh sửa spec/expected; An sửa frontend; Tú giữ migration/index nếu có. Mỗi PR cần một bạn khác Approve chính thức. Dùng Refs cho phần chưa hoàn thành toàn issue, Closes khi đủ AC. Evidence ghi đúng người chạy, commit, môi trường và expected/actual.

Mọi người cập nhật theo taskID trong kế hoạch: đã có gì, còn thiếu gì, đang chờ ai và phần độc lập đang làm tiếp. Mình sẽ xử lý điểm vướng theo ví dụ cụ thể để nhóm không phải chờ chốt lại toàn bộ.

## 2. Body/comment triển khai #43 — Quân

Refs #14, #44, #45, #46, #47, #48.

**Owner:** Quân. **Review:** Tú (query/quyền), Linh (công thức/expected).
**Nhánh:** feature/BE-ANALYTICS-01-advanced-analytics.
**Đầu vào:** docs/sprint7-contract.md, L1 expected độc lập; baseline main sau #148.
**Thứ tự:** Q1 overview → Q2 video/quiz. An có thể làm mock từ contract trước khi API xong.

**Phạm vi:** ba GET /courses/{courseId}/analytics/overview, /analytics/videos, /analytics/quizzes. Giữ API Analytics cơ bản và KPI S6. Hoàn thiện OpenAPI theo contract; current-state, quyền owner/admin, phân trang video/quiz, không N+1 theo learner.

**Acceptance Criteria:**

- S7-MOD: module completion theo mọi bài required; module 0 required hoặc class 0 enrollment có completionRate=null; count/sort đúng contract.
- S7-HIST: 5 bins [0,20),[20,40),[40,60),[60,80),[80,100]; đơn vị best stored learner/quiz pair; sum count=sampleCount, không phụ thuộc student page.
- S7-VID: Watch Time đúng counter; position samples có điều kiện rõ, legacy/start0 loại khỏi denominator; video completion theo raw position90%;10 bins đầy đủ; proxy dưới90%, tie chọn sớm, không có mẫu→null.
- S7-QUIZ: attemptRate distinct started learners; average best stored; pass theo raw60%; success rate mọi submitted attempts, câu bỏ trống tính không đúng; hardest tie ổn định, không lộ đáp án.
- S7-SEC: JWT/role/ownership/UUID/query/featureoff đúng contract; aggregate chỉ đọc; lỗi chuẩn và không lộ SQL/secret.
- Expected độc lập khớp API/DB, có unit/integration cases biên và CI đạt; OpenAPI/README chạy DB riêng đầy đủ.

**Bằng chứng đóng:** source/commit/schema, expected/actual từng nhóm, CI/head và peer Approve. PR dùng Refs #43 trong gói chưa đủ; Closes #43 khi đủ toàn bộ API/tests/contract. Không cần chờ UI #14 để đóng API nếu evidence API/DB đầy đủ.

## 3. Body/comment triển khai #44 — Quân

Refs #15, #43, #45, #47, #48.

**Owner:** Quân. **Review:** Tú + Linh.
**Nhánh:** feature/BE-AI-01-risk-students.
**Đầu vào:** contract §6–7, L2 risk expected. **Đầu ra:** GET /courses/{courseId}/risk-students + OpenAPI/tests/toggle.

**Acceptance Criteria:**

- Chỉ active enrollment; lastActivityAt từ video lesson_progress.updated_at, fallback enrolledAt; so sánh timestamp UTC với cùng asOf.
- Chính xác >7 ngày, score aggregate<50%; grace <=7 ngày ưu tiên; average của best stored scores, null không thành0; không phục dựng raw bị làm tròn.
- HIGH/MODERATE/ON_TRACK và reasons đúng bảng contract; boundary 49.995 aggregate hiển thị50 vẫn có cờ; đúng 50 không low.
- riskLevel filter ALL/HIGH_RISK/MODERATE_RISK/ON_TRACK; summary toàn cohort độc lập filter/page; total sau filter/trước page; sort ổn định.
- CourseProgress tái dùng semantics hiện có; không trả email hoặc đáp án không cần cho UI.
- JWT/owner/admin/error/toggle đúng; chỉ đọc, không thêm side effect hay gọi risk trong transaction lõi.
- Expected độc lập và test quyền/biên thời gian/thiếu dữ liệu đạt, CI và peer Approve.

**Đóng:** Closes #44 chỉ khi implementation và tests đủ; việc gửi email/khóa học viên/mô hình học máy không nằm trong issue này.

## 4. Body/comment triển khai #14 — An

Refs #43, #45, #47, #48.

**Owner:** An. **Review:** Quân (DTO), Linh (nhãn/số liệu).
**Nhánh:** feature/FE-ANALYTICS-02-dashboard.
**Đầu vào:** contract API và mock; dùng API thật sau Q1/Q2.
**Màn hình:** UI-08 Analytics + UI-10 Responsive.

**Acceptance Criteria:**

- Giữ headline S6; module chart và histogram lấy series server, không tính từ learner page đang tải.
- Hiển thị bảng video/quiz, vị trí90%, sample counts và proxy đúng tên/tooltip; không đổi Watch Time thành vị trí.
- Không đánh đồng null/0; loading/empty/error/retry riêng từng panel; lỗi advanced không phá KPI cũ; đổi course không lẫn response stale.
- Phân trang rows khớp API; desktop 1440/tablet 768/mobile 375 không tràn toàn trang; chart có nhãn hoặc bảng thay thế đọc được.
- Có data-testid theo contract; browser/API thật đối chiếu S7-A/B/C, record UI/Backend SHA; mock evidence được tách riêng.
- Build/lint/tests phù hợp đạt và peer Approve.

**Đóng:** Closes #14 khi UI và integration evidence đủ. Không cần chờ risk UI #15 hoặc rollout Neon.

## 5. Body/comment triển khai #15 — An

Refs #44, #45, #47, #48.

**Owner:** An. **Review:** Quân + Linh.
**Nhánh:** feature/FE-AI-01-risk-students.
**Đầu vào:** DTO risk từ contract; Q3 API thật; L2 expected.

**Acceptance Criteria:**

- Bảng “Cảnh báo học viên” có HIGH/MODERATE/ON_TRACK, filter 4 giá trị, page, summary toàn cohort không đổi theo filter.
- Map reasons sang tiếng Việt; ON_TRACK hiển thị “Chưa có cảnh báo”; score null “Chưa có dữ liệu”, grace và missing quiz đúng; không nhận lastActivity là lần playback cuối.
- Loading/empty/error/retry/featureoff độc lập, thay course không lẫn dữ liệu; quyền owner/admin, không lộ học viên khóa khác.
- Browser/API thật khớp từng learner trong S7-D, có boundary 7d/50/49.995 aggregate/grace và responsive3 width.
- Không có gửi mail/đánh giá học vụ/tự chặn learner; build/tests/CI và Approve đạt.

**Đóng:** Closes #15 khi có integration evidence đủ; mock/UI screenshot đơn lẻ chưa là nghiệm thu đủ.

## 6. Body/comment triển khai #45 — Tú

Refs #43, #44, #14, #15, #47.

**Owner triển khai:** Tú; Quân hỗ trợ app/auth, An hỗ trợ client/CORS.
**Nhánh:** chore/SEC-ALL-01-sprint7-review.
**Đầu ra:** docs/sprint7-security-review.md + probes/report trên DB riêng.

**Acceptance Criteria:**

- Ma trận đủ SEC-01–08 với nguồn route/config/case/actual/evidence, trạng thái PASS/FAIL/NOT_APPLICABLE có giải thích; không checkbox toàn bộ bằng suy đoán.
- Kiểm guest/expired/student/owner/instructorkhác/admin, UUID/query injection/repeatedparams, response không lộ đáp án/SQL/token, cache/course isolation và featureoff.
- Kiểm read-only endpoints, giới hạn runtime/operator và migration/index nếu có; không cấp quyền sai để thử trên DB chung.
- SEC-08 giữ phạm vi audit hiện tại theo S6; phạm vi nhạy cảm mới nếu phát sinh phải được đánh giá thật, không tự tuyên bố route chưa có đã được bảo vệ.
- Finding có route/input/expected/actual/SHA và người xử lý. Critical/high blocker xử lý rồi kiểm lại trước đóng.
- Evidence đủ commit/DB/schema/môi trường; kiểm mới phù hợp head tích hợp; peer Quân/Linh review.

**Đóng:** Closes #45 khi review đủ và không còn blocker trong scope; không đóng chỉ vì đã viết checklist.

## 7. Body/comment triển khai #46 — Tú

Refs #43, #44, #45, #47, #49.

**Owner thực hiện:** Tú; Quân hỗ trợ flows/query, An đối chiếu traffic.
**Nhánh:** chore/QA-LOAD-01-sprint7-load.
**Phương án đã chốt:** k6 constant-vus; baseline 100 so1.000 VUs; workload/dataset/đo/threshold tại sprint7-execution-plan.md §7.

**Acceptance Criteria:**

- 1.000 identity duy nhất, mix90% student/10% instructor, flow có auth/ownership và dữ liệu thật trên DB test; không chỉ request/health.
- Ba cặp baseline/load cùng revision, fixture/tài nguyên/mix; warmup60 s, steady5 phút, cooldown30 s; chỉ steady vào số so sánh.
- Median P95_1000/P95_100 suy giảm<20% cho từng endpoint và toàn workload; mỗi run failures<1%, checks>=99%; báo raw của cả ba.
- Có CPU/RAM/connections/generator health; nếu generator thiếu tài nguyên thì INVALID, không nhận là productPASS.
- Report reproducible: dataset seed, command redacted, config/tool/hardware, timing, theo endpoint, error/invariants; không chứa token/password.
- Không nhận1.000 VUs có think-time là 500 request đồng thời/P95<500ms của #49; không chạy load/seed lên Neon chung.

**Đóng:** Closes #46 khi có run hợp lệ đạt target và peer review; nếu FAIL/thiếu target môi trường thì giữ issue mở và ghi finding/kế hoạch, không hạ AC.

## 8. Body/comment triển khai #47 — Quân điều phối, cả nhóm đối chứng

Refs #43, #44, #14, #15, #45, #46, #48, #51.

**Owner điều phối:** Quân. Linh expected độc lập; An browser/E2E; Tú DB/security/load. Tài hiện chưa tiếp tục được, không là đầu vào chặn.
**Nhánh:** chore/QA-AC-01-sprint7-evidence.
**Đầu ra:** matrix + harness/results/report, người thực hiện và SHA của từng nguồn.

**Acceptance Criteria:**

- Map đủ AC-01–11 và3 luồng E2E: enrollment/video/resume/progress; quiz/grade/progress/analytics; RBAC/owner/admin/risk/featureoff.
- Expected S7-A/B/C/D của Linh đối chiếu riêng API/DB/UI, không lấy implementation service tự tạo expected.
- Có null/0/bin/module0/video90/proxytie/risk7d/50/49.995 aggregate/không quiz/dropped/completed/filter/page/timezone/stale/error.
- Coverage>=60%, CI phù hợp trên exacthead; giữ regression và không mở lại các kết luận S5/6. Evidence cũ ghi đúng nguồn, không cộng số các lượt thành một.
- AC-11 chứng minh URLpublic hoặc docker-composeup một lệnh theo SRS; có thể dùng isolatedcompose, chưa cần Neon. Nếu chưa có điều kiện nào đạt, AC-11 giữ pending và #47 chưa đóng.
- Report nêu actual/fail/skip, knownlimits; không có secret, không ghi test lên DB chung; peer review kết quả.

**Đóng:** Closes #47 khi đủ 11 AC và3 E2E thật; phần kế hoạch chưa phải evidence.

## 9. Body/comment triển khai #48 — Linh

Refs #43, #44, #14, #15, #47.

**Owner:** Linh. **Review:** Quân (khả thi/contract), Tú (nguồn), An (ngôn ngữUI).
**Nhánh:** chore/PM-DROPOFF-01-sprint7-spec.
**Đầu vào:** sprint7-contract.md — phương án đã chốt, không cần đặt lại lựa chọn.

**Acceptance Criteria:**

- Viết đủ AC/công thức/cohort/bins/null/0 và glossary của module/histogram/video/quiz/risk theo contract; cập nhật backlog và spec liên quan nhất quán.
- Bàn giao 4 bộ S7-A/B/C/D với rawrows, alias→UUIDmapping, source thời gian và phép tính tay độc lập, expected rows/summary/bins có thể tái lập.
- Nêu max_position là proxy chịu seek/open session; không mô tả thành exit time hoặc playback thực. Risk dùng điểm best stored aggregate, raw pass60 là metric khác.
- So actual API/DB/UI trên implementationSHA thật với expected, gồm boundary/proxytie/risktime/null/filteredsummary; có discrepancy/resolution.
- SpecPR trước nghiệm thu dùng Refs #48; Closes #48 khi đã có cả tài liệu và nghiệm thu actual đúng scope.

## 10. Comment phối hợp #50/#51 — Tú và Quân

Refs #40, #139, #142, #148, #43, #44.

Sprint6 đã đóng sau #148, #13/#40 đã closed. #50 tiếp tục rollout/backuprestore do Tú phụ trách, Quân phối hợp app; #51 là kế hoạch deployment Sprint8 và cần phân công lại phần thực thi nếu Tài chưa thể tiếp tục.

Trong Sprint7, Tú chuẩn bị targetinfo/backup/preflight và ảnh hưởng index/schema; không áp migration/grants/seed/load lên Neon chung từ việc nhận task này. Thao tác rollout cần target/revision/dữ liệu smoke và người thực hiện được nhóm chỉ định trước. #50/#51 giữ mở tới khi đủ AC riêng; không tự đóng vì Sprint6 đã hoàn tất.

## 11. Quân làm gì trên GitHub sau khi gửi

1. Đưa contract/kế hoạch lên một PR tài liệu hoặc đính kèm file thật để các bạn truy cập; chỉ dùng link tồn tại. PR contract dùng Refs #14, #15, #43, #44, #45, #46, #47, #48.
2. Gửi tin nhắn nhóm mục1 kèmhai file; Linh cập nhật body/assignee/Project theo mục2–9. Nếu Linh chưa thao tác được thì Quân copy các mục tương ứng để cập nhật, không cần sáng tác AC lại.
3. Xin review contract từ Linh/Tú; An có thể bắt đầu mock, Tú/Linh làm phần độc lập ngay. Review/merge tuân CONTRIBUTING; không yêu cầu mọi người approve trước khi họ thực sự kiểm.
4. Theo dõi D0 outputs: Linh L0/L1, An A0, Tú T0/T1/T2, Quân Q0/Q1. Các gói sau theo executionplan.
