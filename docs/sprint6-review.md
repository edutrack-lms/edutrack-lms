# Biên bản nghiệm thu Sprint 6 — EduTrack LMS

Ngày lập: **08/11/2026**, múi giờ Asia/Ho_Chi_Minh. Người chốt phạm vi/nghiệm thu: **Nguyễn Minh Quân**. Tài liệu tổng hợp từ PR, kết quả kiểm thử và bàn giao đã có; không ghi nhận một cuộc họp hoặc sự tham dự chưa được xác minh.

Refs #13, #40, #42, #138, #139, #141, #142, #143, #145, #146, #147, #50, #51.

## Kết luận và hiệu lực

**Nghiệm thu đạt code và QA trong phạm vi Sprint 6.** Chốt đóng #13 và #40 theo các AC đã hoàn thành; #42 đã đóng qua #146. Rollout Neon/môi trường chung chuyển sang #50 do Tú phụ trách, Quân phối hợp Backend/kiểm ứng dụng, nối kế hoạch deployment #51. Rollout chưa thực hiện, không phải phần chức năng còn thiếu của Sprint 6.

Quyết định trên được Quân chốt ngày 08/11 khi giao hoàn thiện hồ sơ. Hoàn tất thủ tục đóng sprint khi PR hồ sơ này được peer review và merge; #13/#40 được đóng qua PR. Trạng thái issue thực tế xem GitHub, không nhận là đã đóng trước khi thao tác merge xảy ra.

## Mục tiêu và phạm vi đạt

Sprint 6 bổ sung nền tảng Analytics cơ bản, Dashboard/khung biểu đồ, pipeline Watch Time tối thiểu, AnalyticsSnapshot và Audit Log. Baseline đầu sprint là main `1fadaa9cd446b41acee59742d223c5aaf0d03db6`; Sprint 5 đã đóng và được giữ nguyên kết luận.

| Deliverable | Bằng chứng | Kết luận |
|---|---|---|
| #13 — Dashboard | #143, #147; KPI và từng học viên khớp ba expected qua API thật; null/0, loading/empty/error, lọc tên/phân trang, khung phổ điểm/module | Đạt phạm vi Sprint 6; đóng theo PR hồ sơ |
| #40 — DB/Snapshot/Audit | #142 và #139; duy nhất migration 006 nâng cấp ba bảng từ 001; constraints/FK; capture current-state sáu metric frozen/atomic/concurrent; audit ba action cùng transaction, rollback khi lỗi; runtime/operator riêng | Đạt AC code/schema/quyền; đóng theo PR hồ sơ, rollout theo #50 |
| #42 — Metrics/expected | #146 head `85dba68`; công thức Completion/Average/Pass/Watch Time và ba bộ tính tay; issue đã đóng | Đạt |
| BE-SNAPSHOT-01 — Quân | #139 head `8c7119f`, đã merge; contract/OpenAPI, nguồn metrics, POST/PUT Watch Session, CLI capture, Audit | Đạt |
| QA-ANALYTICS-01 — Quân tiếp nhận từ Tài | Matrix #141/#145; bộ official QA trong #139; independent expected của Linh, phép tính QA riêng từ DB; CI và native evidence #147 | Đạt; giữ tên người thực hiện và nguồn từng lượt |

Completion đọc mọi bài required hiện tại trên tập enrollment active/completed. Quiz Analytics dùng best stored score và raw pass >=60; My Courses dùng latest. Watch Time dùng max counter mỗi session, không suy từ vị trí tua/Progress. Snapshot là trạng thái lúc chạy theo nhãn ngày Việt Nam, không dựng lại lịch sử.

## Phiên bản sản phẩm và CI

- [#139 đã merge](https://github.com/edutrack-lms/edutrack-lms/pull/139) tại main **`1b1dcaea31e6f5065267ca713277edc59dfc81e2`**.
- Head implementation: `8c7119f9ea38338372fe392938b8e354ebb42241`.
- [CI 42386152826](https://github.com/edutrack-lms/edutrack-lms/actions/runs/42386152826) checkout merge ref `ad4628eb98cb1cf72d78ac627e655e374ff07fa4` với base `672903b157700e500c93538ee4ca0f848691a703`; cả hai job success.
- Main sau merge và merge ref đã test có cùng Git tree **`7a24d0b1b676c96be96785f0e8ae483129f3128f`**. Hai commit khác SHA nhưng toàn bộ nội dung giống nhau; không nhận đây là một lượt CI push-main mới.

| Validation của implementation | Kết quả |
|---|---|
| Backend | 255 passed, 0 fail/cancelled/skip |
| Frontend component/unit | 54 passed, 0 fail/cancelled/skip |
| Playwright regression | 115 passed |
| Official Chromium/API/DB/Snapshot/UI | 6 passed: trước/sau activity của ba dataset |
| Coverage CI | dòng/statements 93,75%; branches 90,94%; functions 97,24% |
| Migrations, constraints, lint/build | Đạt; lint 10 warnings/0 errors, còn cảnh báo bundle >500KB đã có |

Artifact CI `sprint6-official-qa-ad4628eb98cb1cf72d78ac627e655e374ff07fa4` chứa actual JSON và sáu ảnh. Artifact ID `13580101136`, hạn lưu GitHub 21/11/2026. Bản actual/ảnh local được lưu trong repository tại [evidence của Quân](evidence/sprint6-quan-official-qa-20261107/README.md). [Manifest chốt nguồn](evidence/sprint6-closeout-20261108/verification.json) và [ma trận](sprint6-test-matrix.md) phân biệt rõ các lượt.

## Kết quả expected và frozen

| Bộ chính thức #146 | Học viên | Cặp submitted | Điểm TB | Pass % | Completion % | Watch giây |
|---|---:|---:|---:|---:|---:|---:|
| Cold-start | 0 | 0 | null | null | null | null |
| In-progress | 3 | 2 | 62.50 | 50 | 0 | 1250 |
| Benchmark | 4 | 7 | 70 | 71.43 | 50 | 4750 |

API, phép tính riêng từ DB, Snapshot và Dashboard khớp expected, gồm từng học viên và headline độc lập page. Quiz create/publish/start/submit qua HTTP thật. Đã kiểm 11999/20000 (59.995%, lưu 60 nhưng trượt) so với 12000/20000 (đạt), best/latest, sticky và dropped.

Sau enroll/submit/watch mới, live thay đổi đúng; Snapshot cũ giữ id/value/created_at, nhãn kỳ test tiếp theo nhận current-state mới. Ba runner đồng thời chỉ một creator; CLI retry giữ nguyên batch. Audit lỗi rollback mutation; partial Snapshot trả conflict và không sửa đè.

## Nguồn evidence và giới hạn giữ nguyên

- **Quân:** tiếp nhận QA từ Tài ngày 07/11; local source `3cc4dd4`, CI head `8c7119f`. Local 255 Backend/54 FE/6 Chromium; line coverage 93,75%. Không nhận là lượt do Tài thực hiện hoặc một người khác peer review.
- **An:** native Player #147 head `cc62366`, product `01a3c63`, local 9/9. Giữ nguồn cũ cho playing/pause/buffer/seek/rate/retry/đổi bài; không gán số đó cho CI official mới. [Evidence](evidence/sprint6-an-integration-20261102/README.md).
- **Tú:** DB review tại product `01a3c63`, evidence ref `84f9f39172d38bf346cbe110e21408d7d148080f`: local Backend 245/245 và 40/40 role probes. Đã Approve delta đến `8c7119f` ngày 07/11, xác nhận code sản phẩm/schema/quyền không đổi; không nhận đã chạy lại 245/40 trên head mới. [Review trong #139](https://github.com/edutrack-lms/edutrack-lms/pull/139).
- Counter Watch Time và video Progress trong ba bộ expected là fixture kiểm công thức. Hai phiên +1 giây qua HTTP kiểm API instrumentation/retry; không nhận thành playback browser. Native playback có nguồn riêng của An.
- Chưa áp migration/grants/seed lên Neon chung trong đợt nghiệm thu này. Auto test chỉ ghi trên DB riêng. Policy operator `FOR SHARE` + `UPDATE(id)` giữ nguyên; đây là quyền sửa ID thật của operator tin cậy, không đưa connection operator vào API/browser.

Hai biểu đồ phổ điểm/module chỉ là khung chờ series/bins; Analytics nâng cao, Drop-off/At-risk và load 1000 users theo Sprint 7. Scheduler thực tế, API đọc Snapshot và deployment tự động chưa thuộc phần code Sprint 6.

## Bàn giao sau sprint

Tú tiếp nhận rollout DB tại #50 theo [bàn giao vận hành](sprint6-rollout-handoff.md), Quân phối hợp cấu hình Backend và smoke test ứng dụng. Linh review hồ sơ/nguồn evidence; An tiếp tục phần Frontend Sprint 7 và xử lý finding UI nếu phát sinh. Tài giữ nguồn ma trận đã bàn giao; không còn là đầu vào chặn thực thi QA Sprint 6. [Retrospective](sprint6-retrospective.md) ghi nhận bài học và hành động chuyển tiếp.
