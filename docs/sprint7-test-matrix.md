# Test Matrix Sprint 7 — thiết kế và nguồn kiểm chứng

Ngày lập: 08/11/2026. Refs #14, #15, #43, #44, #45, #46, #47, #48. Nguồn quyết định: [contract](sprint7-contract.md). **Các case chính thức ở §1 vẫn NOT_RUN theo expected độc lập**; kết quả kỹ thuật được ghi riêng ở §3–4, không thay evidence Sprint 6. Quân điều phối; Linh cung cấp expected độc lập; người chạy ghi actual/head/môi trường/link evidence sau khi thực thi.

## 1. Các case bắt buộc

| ID | Input/điều kiện | Expected chính | Người thực hiện | Nguồn chính thức |
|---|---|---|---|---|
| S7-MOD-01 | 3 eligible learners, 2 bài required, 1 learner đủ 2 | completedStudents=1; completionRate=33.33; optional không vào mẫu | Quân API/DB; An UI | L1 / S7-B |
| S7-MOD-02 | module không required; class rỗng | Module 0 required luôn rate=null; class0 rate=null; count0 | Quân/An | L1 / S7-A |
| S7-MOD-03 | đổi page student/search; dropped và completed | module series toàn eligible không đổi theo page/search; loại dropped | Quân/An | L1 / S7-B |
| S7-HIST-01 | 10 best scores0,19.99,20,39.99,40,59.99,60,79.99,80,100 | counts=[2,2,2,2,2], sampleCount=10 | Quân/An | L1 / S7-B |
| S7-HIST-02 | nhiều attempts một cặp; learner chưa nộp; dropped | chỉ1 best/cặp; không thêm0 cho chưa nộp; dropped loại | Quân | L1 / S7-B |
| S7-HIST-03 | không submission | 5 bins count0; sampleCount0; UI chưa có bài nộp | Quân/An | L1 / S7-A |
| S7-VID-01 | counter10→20→30, nhiều sessions, counter 0 và null | totalWatch theo MAX/session, SUM giữa sessions; null khác0 | Quân | L1 / S7-C |
| S7-VID-02 | duration20000, maxpos17999 và18000 | raw dưới90%/đúng90% phân loại chính xác trước làm tròn | Quân/An | L1 / S7-C |
| S7-VID-03 | legacy thiếu tracking/counter; startcounter 0; openpositive | legacy/start0 excludedPosition; openpositive được sample; denominator đúng | Quân | L1 / S7-C |
| S7-VID-04 | bins dưới90% đồng hạng; bin90–100; không mẫu dưới90 | tie chọn sớm; terminal không là dropOffProxy; null nếu không có ứng viên | Quân/An | L1 / S7-C |
| S7-VID-05 | seek làm maxpos tăng; pause/rewind | proxy mô tả vị trí tối đa; không nói exit thực; WatchTime không đổi semantics | An + Linh | L1 / S7-C + UI |
| S7-QUIZ-01 | started/in_progress/submitted/retry và learner chưa bắt đầu | attempted distinct; submitted distinct; attempts đếm từng lượt; rate eligible | Quân | L1 / S7-C |
| S7-QUIZ-02 | raw 59.995% lưu60.00; raw60%; best khác latest | average theo best stored; raw 59.995 không pass;60 pass; MyCourseslatest giữ nguyên | Quân | L1 / S7-C |
| S7-QUIZ-03 | câu bỏ trống; nhiều attempts; hardest tie | denominator mọi submitted; missing không đúng; tie order/id; không lộ answer | Quân/Linh | L1 / S7-C |
| S7-RISK-01 | enrolled>7d, lastActivity đúng 7d, score 40 | MODERATE_RISK vì low score; không có cờ inactive | Quân/An | L2 / S7-D |
| S7-RISK-02 | enrolled>7d, lastActivity7d 1s, score 40 | HIGH_RISK và đủ 2 reasons | Quân/An | L2 / S7-D |
| S7-RISK-03 | enrolled đúng 7d, score 40; learner mới chưaquiz | grace ON_TRACK; reasons grace + missing nếu có; không thêmviolation | Quân/An | L2 / S7-D |
| S7-RISK-04 | best stored49.99 và50.00; inactive8d | aggregate49.995: HIGH, JSON score 50.00; quyết định không dựa JSON làm tròn | Quân/Linh | L2 / S7-D |
| S7-RISK-05 | score 50.00; inactive8d; raw attempt49.995 đã lưu50 | chỉMODERATE doinactive; stored source không phục dựngraw | Quân | L2 / S7-D |
| S7-RISK-06 | không progress/không quiz; futuretimestamp | fallbackenrolledAt; null không 0; futuredaysInactive0 | Quân/An | L2 / S7-D |
| S7-RISK-07 | active/completed/dropped; lọcHIGH vàpage2 | cohortactive; summary trước filter/page; total sau filter; sort ổn định | Quân/An | L2 / S7-D |
| S7-SEC-01 | guest/expired/student/teacherowner/teacherother/admin | 401/403/200 theo quyền, không đọc dữ liệu chéo khóa | Tú + Quân | Securitymatrix |
| S7-SEC-02 | invalidUUID/page/limit/repeatedquery/injection | 400 đúngcode; parameterized; không SQL/stack/secret | Tú | Securitymatrix |
| S7-SEC-03 | feature false; API lõi; DB read-only | API mới 503 đúngcode; corevẫnhoạtđộng; aggregate không ghiDB | Tú + Quân | Securitymatrix |
| S7-SEC-04 | rows/errors/logs/cachedcourse/context | không answer/token; khônglẫncourse/user; SEC-01–08 map đủ | Tú + An | Securitymatrix |
| S7-UI-01 | null/0/empty/loading/error/retry mỗi panel | trạng thái độc lập; error khôngempty; KPI cũ cònhoạtđộng | An | Browser |
| S7-UI-02 | đổi course nhanh;375/768/1440px | stale response bỏqua; không trànngang toàntrang; testids/nhãn đọcđược | An | Browser |
| S7-LOAD-01 | baseline 100 vàload 1000,3 cặp đúng config | per endpoint/overall median P95 degradation<20%; errors<1%,checks>=99% từngrun | Tú | Loadreport |
| S7-LOAD-02 | generator tài nguyên thiếu hoặc data/head khác | INVALID; không kết luận sản phẩmPASS; reportnguyênnhân | Tú | Loadreport |
| S7-E2E-01 | create/publish→enroll→video/resume/progress | flow core đúng, status/database/UI khớp | An/Quân | AC01–04,07 |
| S7-E2E-02 | quiz→grade→progress→Analytics | raw pass/best/latest/DTO đúng, count không double | An/Quân | AC05–08 |
| S7-E2E-03 | owner/other/admin→risk/Analytics/toggle | quyền/summary/feature isolation đúng; contract khớpAPI/DB/UI | An/Tú/Quân | AC08–09 |
| S7-REG-01 | CIhead tích hợp, suiteshiệnhữu+S7 | test/buildpass; coverage>=60%; fail/skip ghiđúngnguồn | Quân | AC10 |
| S7-DEPLOY-01 | isolated docker-composeup hoặcURLpublic | flow cốt lõi chạyđược theoAC11; không nhậnCIbuildthaydeployment | Quân + Tú | AC11 |

## 2. Nguồn expected và report

Linh bàn giao bốn bộ chính thức S7-A/B/C/D theo execution-plan; mock/demo contract không thay expected này. Các con số ví dụ trong matrix chỉ diễn giải rule, chưa là actual của implementation.

Mỗi lượt thực thi thêm: head Backend, head UI nếu có, schema/migration, DB target không nhạy cảm, fixed asOf/fixture seed, runner, actual, status PASS/FAIL/SKIP và lý do/evidence. Không thay source cũ bằng SHA mới.

Chốt #47 cần đủ AC-01–11 và3 E2E; #46 có report riêng. Phần pending thật phải được giữ lại trong report/issue, không được đổi NOT_RUN thành PASS theo suy luận đọc code.

## 3. Backend technical verification — 09/11/2026

Đã có [bàn giao Backend](sprint7-backend-handoff.md) và [kết quả local291/291,0fail/skip](evidence/sprint7-quan-backend-20261109/verification.json), product0304f48. Bao gồm các ca kỹ thuật cho module/histogram/video/quiz/risk/RBAC/read-only/concurrent snapshot; **không thay trạng thái kiểm chứng chính thức theo expected S7-A/B/C/D còn chờ Linh**, UI/SEC/load/AC11 và ba E2E còn cần người phụ trách bàn giao. Regression S6 trong lượt cuối đã chạy, không mở lại acceptance Sprint5/6.

Thêm ca dữ liệu bất thường cần vào gói expected/QA: **S7-DQ-01** — submitted/scoreNULL trong cohort đọc; overview/quizzes/risk phải500 INTERNAL_ERROR, không ép0, không dùng NO_QUIZ_SUBMISSION và không ghi sửa nguồn; video không phụ thuộc điểm. Nguồn: contract§2 được Quân đính chính. Chưa nhận đây là dữ liệu lỗi đã có trên target thật.

## 4. Quân — kiểm phần độc lập, 12–13/11/2026

Nguồn ứng dụng: main `59a203cc1a3a6df8747b2493b6a577bf0540bd15`; cộng tooling Compose/comparator chưa commit lúc chạy, có hash nguồn trong [hồ sơ](sprint7-quan-independent-20261113.md). Không đổi mã nghiệp vụ Backend/Frontend hoặc migrations 001–006.

| Phạm vi | Actual | Kết luận trong lượt này |
| --- | --- | --- |
| S7-DEPLOY-01 / AC-11 | Frontend production, proxy, Backend runtime role và PostgreSQL riêng healthy; phát video local qua HTTP range | LOCAL_TECHNICAL_PASS; chờ peer/CI của PR mới |
| Thành phần S7-E2E-01 | API tạo/publish/enroll/progress; UI phát/pause, reload resume 28 giây; DB Watch Time 28,27 giây | Đạt smoke kỹ thuật; không nhận là đủ toàn bộ E2E chính thức |
| Thành phần S7-E2E-02 | UI nộp quiz 100 điểm, tiến độ 1/2; API course riêng hoàn thành 100%, overview cập nhật | Đạt fixture kỹ thuật; đối chiếu expected S7 chính thức còn PENDING |
| Thành phần S7-E2E-03 / SEC | 4 GET: owner/admin hợp lệ, student/instructor khác/guest bị chặn; flag-off trả 503 đúng quyền, basic KPI còn hoạt động | Đạt kiểm on/off; không thay toàn bộ SEC-01–08 hoặc UI acceptance |
| Persistence | Count/hash 16 bảng, quyền và playback giữ nguyên qua down/up cùng volume | PASS local |
| Comparator expected | 8 unit tests; chưa có official expected → exit 2, PENDING_EXPECTED, 0 pass | Harness sẵn sàng; loader/actual adapter chờ gói dữ liệu thật |
| S7-REG-01 / AC-10 | 76 offline guard/harness tests; frontend image build gồm 76 tests và TS/Vite đạt | Không chạy lại full Backend/coverage; GitHub CI mới PENDING |

Không đổi trạng thái các case chính thức ở §1 thành PASS dựa trên smoke này. #45/#46/#47 và nghiệm thu cuối #43/#44/#14/#15/#48 vẫn giữ gate trong execution-plan. Chưa có căn cứ đóng Sprint 7.

## 5. Quân — phần độc lập trên main sau #152/#160/#161, 18/11/2026

Nguồn checkout `530ae6e23e70eafa4f2706423790d6c890f0657d` cộng tooling QA chưa commit tại lúc chạy. [Hồ sơ AC/target/campaign](sprint7-quan-final-qa-20261118.md), [evidence](evidence/sprint7-quan-final-20261118/README.md), [intake official](sprint7-official-intake.md).

| Nhóm | Actual mới | Trạng thái đúng phạm vi |
| --- | --- | --- |
| S7-REG-01 | Backend375/375,0fail/skip,line94,53%; guards21/21 là subset | LOCAL_PASS; CI/peer PR QA mới còn chờ |
| S7-DEPLOY-01 | Fresh Compose production/gateway/PG riêng chạy; APIon6nhóm,off3nhóm;restart16bảng/6credentialfiles giữ nguyên | TECHNICAL_VERIFIED; chọn targetlocal cho peerAC11, không chờ Neon |
| S7-SEC-01/03, SEC08 |24gatewayGET quyền;16bảng bất biến quaGET;3actionauditactorJWT,denied/no-op không thêm | SmokePASS; reuseSEC03/browser/forcedrollback theo nguồn riêng |
| Official harness |10kiểmsoát infrastructure đạt;loader schema mới,clock,readonlyview,rollback,negativeoracle | READY;0officialS7passes,UIassertions giữpending |
| S7-MOD/HIST/VID/QUIZ/RISK/DQ và UI numeric |Chưa nhận raw/expected độc lập Linh | **PENDING_EXPECTED / NOT_RUN** chính thức; không đổi theo regression |
| S7-E2E-01–03 |ReuseAn3/3nguồn9181cff,productbytes đã đối chiếu;không phải lượt browser mới | Technicalflowđãcó;officialnumericcòn chờ |
| S7-LOAD-01/02 |Đãchốt release/seed/asOf/harnessinputs;chưaqualification/sáufullrun | PREPARED;NFR05chưađạt |

Sửa lỗi gõ ID `S7-MOD-To02` thành `S7-MOD-02`; nội dung AC giữ nguyên, chưa có lượt official nào bị đổi nhãn. #47 tiếp tục mở tới khi đủ hồ sơ/peer; không mở lại nghiệm thu Sprint5/6.

## 6. Quân — đối chiếu nguồn #163 đã merge, 22/11/2026

Checkout `b3173bb`; [report có hash nguồn/tooling](evidence/sprint7-quan-source-comparison-20261122/report.json), [bàn giao peer và việc còn chờ](evidence/sprint7-quan-source-comparison-20261122/handoff.json). Không sửa mã sản phẩm hoặc migrations 001–006.

| Phạm vi | Actual | Trạng thái |
| --- | --- | --- |
| A/B/C/D API và DB | 298/298 supplied assertions khớp; 28 SQL checks đạt; 5 GET, 3 schema mới, 16 bảng/schema bất biến | SOURCE_COMPARISON_PASS; peer chuyển đổi và UI còn Pending, officialPass=0 |
| Progress D | 10 hàng thực, hai absence giữ đúng; đủ 20 trường API courseProgress | Không còn bỏ qua progress trong lượt mới; An/Tài kiểm UI/peer cùng hash |
| C Watch/position/Quiz | Theo 7 tracking timestamps nguồn merged; whole-payload strict | Khớp aggregate; không nhận là kiểm grading engine options |
| Regression Backend / AC-10 | 378/378, 0 fail/skip; line coverage 94,53%, Node24.19.0/PG14 test riêng | LOCAL_PASS mới; không gán thành CI hoặc rerun browser |
| COV-04 / S7-QUIZ-02 | `quiz-threshold.integration.test.js` tạo questions/options và thực submit 11999/20000 so với12000/20000; suite đạt | Có kiểm thực thi kỹ thuật; independent raw bổ sung của Linh vẫn Pending |
| COV-11/12 / S7-RISK-01/02/06 | `risk-students.integration.test.js`: exact7d,7d+1s,7d+1µs, grace/future; suite đạt | Có kiểm thực thi kỹ thuật; chưa đổi thành pass theo raw độc lập mới |
| COV-13 / S7-RISK-07 | Filter/page, summary toàn cohort, best/latest và active-only trong suite Risk đạt | LOCAL_PASS theo nguồn test, không bịa nguồn S7-D độc lập |
| #167 | Review delta head186becb, Python15/15; GitHub4/4 checks xanh, không conflict | Công cụ có thể Approve/merge; chưa đăng review, chưa qualification/campaign mới |

Các con số API/DB/SQL/adapter là nhóm kiểm khác nhau, không cộng thành một tổng test chung. Ba E2E/Compose cũ giữ đúng provenance; không chạy lại phần sản phẩm không đổi. Quân đã chuẩn bị đầu vào và actual để Linh/An/Tài peer, không cần chờ Tú chạy tải mới bắt đầu đối chiếu chức năng. #46 vẫn cần qualification và sáu full runs hợp lệ. #47 tiếp tục mở tới khi đủ toàn bộ matrix/peer.
