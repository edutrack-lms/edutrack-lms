# Sprint 6 — FE-ANALYTICS-01 / issue #13

## Phạm vi review

Đối chiếu **31/10/2026 (UTC+7)**: issue [#13](https://github.com/edutrack-lms/edutrack-lms/issues/13) còn mở, đã có AC và 0 comment. Main mới nhất `c0ceeae5590dc1b57936f8906897006023438e74` đã merge backlog #138. PR #143 tiếp tục nhánh hiện có và đã merge main trước khi sửa. Review Quân tại head `791e556` là đầu vào lượt cập nhật; không còn dùng nhận định cũ “issue body trống” để xác định phạm vi.

**Có sẵn từ Sprint 5:** API analytics, công thức best score/raw pass, bốn headline metrics, bảng học viên/phân trang, lọc tên trong trang, phân bố tiến độ CSS; hai route instructor/admin dùng chung Dashboard. Giữ nguyên nghiệm thu Sprint 5, không chạy lại seed/evidence trên Neon.

**Mới Sprint 6 trong #143:** Chart.js tải riêng và bảng HTML tương đương; nhãn toàn khóa/trang và đơn vị; khoảng tiến độ có số thập phân, nhóm riêng khi thiếu progress; null khác 0; loading skeleton/empty/error/retry cho course/analytics; abort và bỏ qua response cũ; reset lọc khi đổi trang/khóa; responsive cơ bản. Lượt sửa review bổ sung Completion Rate, Watch Time từ DTO #139, hai khung phổ điểm/module chờ series và selector QA.

**Phụ thuộc đã đặc tả, chưa tích hợp main:** [#139](https://github.com/edutrack-lms/edutrack-lms/pull/139) head `f09ac197f65baf22d2a8364ae4c596b260e23e37` vẫn Draft, đã chốt `completionRate` và `totalWatchTime`. Frontend đọc trực tiếp hai field; type tạm optional để API main cũ thiếu field vẫn hiện “Chưa có dữ liệu”. Không đưa Backend/migration của thành viên khác vào PR FE. Sau Backend rollout, số liệu có sẵn sẽ hiển thị tự động.

Runtime chỉ gọi API, không có mock/fallback giả số liệu. `/courses` hiện chỉ trả khóa **đã xuất bản**; instructor chọn khóa sở hữu, admin chọn mọi khóa đã xuất bản. Backend vẫn kiểm quyền owner/admin.

## Nguồn dữ liệu và câu hỏi nghiệp vụ

Analytics từ `GET /api/v1/courses/{courseId}/analytics?page=&limit=`. Contract cũ: `docs/openapi-spec.yaml`; bổ sung: `docs/sprint6-backend-contract.md` và OpenAPI ở #139. Nguồn mới: `backend/services/analytics-source.service.js` ở #139; nguồn cũ: `course-summary.service.js`; quy tắc đạt: `quiz-grading.service.js`. Frontend không tính lại headline từ `items`.

| Thành phần | Câu hỏi nghiệp vụ | Nguồn / công thức | Phạm vi | Thiếu dữ liệu |
| --- | --- | --- | --- | --- |
| Chọn khóa | Có thể xem thống kê khóa đã xuất bản nào? | `/courses?page=&limit=100`; đọc đủ trang, lọc `instructorId` | Catalog | Skeleton; lỗi có retry; chưa có khóa |
| Tổng học viên | Bao nhiêu học viên còn ghi danh? | `totalStudents`; enrollment active/completed | Toàn khóa | 0, kèm empty state khi chưa có học viên |
| Cặp học viên/quiz đã nộp | Bao nhiêu cặp có kết quả? | `submittedStudentQuizPairs`; mỗi cặp một lần dù nộp lại | Toàn khóa | 0 |
| Điểm trung bình / 100 | Kết quả tốt nhất các cặp đã nộp ra sao? | `averageScore`; trung bình best stored score mỗi cặp, backend làm tròn 2 chữ số | Toàn khóa | null → “Chưa có dữ liệu”; 0 → `0 / 100` |
| Tỷ lệ đạt quiz | Bao nhiêu % cặp đã nộp đạt? | `passRate`; cặp có lượt đạt / cặp đã nộp × 100; ngưỡng thô 60% trước làm tròn | Toàn khóa | null → “Chưa có dữ liệu”; 0 → `0%` |
| Tỷ lệ hoàn thành toàn khóa | Bao nhiêu % học viên xong mọi bài bắt buộc hiện tại? | `completionRate` (#139); học viên xong mọi bài required / totalStudents × 100; lesson completion sticky, không chỉ enrollment status | Toàn khóa | null/vắng → “Chưa có dữ liệu”; 0 → `0%`. Không có học viên: null; có học viên nhưng không có bài required: 0 theo contract |
| Thời gian xem đã ghi nhận | Tổng thời gian playing đã thu thập được là bao nhiêu? | `totalWatchTime` (#139), **giây**; SUM counter tích lũy lớn nhất từng phiên instrumented của học viên active/completed; loại counter legacy null | Toàn khóa | null/vắng → “Chưa có dữ liệu”; counter 0 → `0 giây`. Nhãn nói rõ chưa bao gồm lịch sử chưa ghi nhận |
| Phân bố tiến độ + bảng số liệu | Học viên trong trang ở khoảng tiến độ nào? | Đếm `items[].courseProgress.percent` theo `0`, `(0,25]`, `(25,50]`, `(50,75]`, `(75,100]` | Trang API hiện tại, không đổi theo lọc tên; **không đại diện toàn lớp** | Trang trống không vẽ chart; percent thiếu/sai có nhóm riêng, không gộp 0 |
| Bảng học viên | Từng người trong trang tiến triển và làm quiz ra sao? | `items[]`, `page`, `limit`, `total`; lọc tên client trong trang | Từng học viên trong trang | Tách chưa ghi danh / trang trống / không khớp tên; null/thiếu progress hiện rõ |
| Khung phổ điểm quiz | Kết quả quiz toàn khóa phân bố thế nào? | Chờ Linh/Quân chốt bins và DTO series; #139 chưa cung cấp | Dự kiến toàn khóa, chờ series | Khung trống + “Chưa có dữ liệu”, nhãn chờ cấu hình; không tự tạo bins từ items |
| Khung tiến độ module | Module nào cần hỗ trợ thêm? | Chờ DTO series tổng hợp theo module; #139 chưa cung cấp | Chờ series/phạm vi được chốt | Khung trống + “Chưa có dữ liệu”, nhãn chờ cấu hình |

`passRate` là tỷ lệ cặp đạt, không phải điểm. UI không dùng `passRate >= 60` để gắn nhãn đạt/rớt cho học viên hoặc suy số cặp đạt từ tỷ lệ đã làm tròn. Không suy Watch Time từ lastPosition, maxPosition, pause hay một trang học viên.

**Drop-off chuyên sâu, At-risk và FE-ANALYTICS-02 thuộc Sprint 7.** Không gộp drop-off vào KPI Watch Time. Số trên wireframe UI-08 chỉ tham khảo bố cục, không đưa vào runtime. Hai khung chờ series là đầu ra #13/#138, không phải biểu đồ toàn khóa đã có số liệu.

## Thư viện và khả năng truy cập

Dùng **Chart.js 4.6.1**, chỉ đăng ký BarController/BarElement/CategoryScale/LinearScale/Tooltip; không thêm React wrapper. Giữ lựa chọn từ PR hiện có vì bar ngang phù hợp nhãn dài trên màn hình nhỏ và được lazy-load. Không thêm Recharts cho hai khung chưa có series. Trục đếm bắt đầu từ 0, bước nguyên; cột 0 không có chiều dài tối thiểu giả tạo.

Canvas aria-hidden, luôn có bảng HTML hiển thị cùng dữ liệu, caption và scope cho bàn phím/trình đọc màn hình. Chart/chunk lỗi có fallback bảng. Bảng học viên cuộn ngang trong vùng focus được; toàn trang không tràn ở 375/768/1440 px. Skeleton có status text, hình trang trí ẩn với assistive technology, chỉ animate nếu không yêu cầu reduced motion.

Bundle gzip lượt cuối: main **172.36–172.37 kB** (API URL tương đối/mặc định), chart tải riêng **52.57 kB**; mốc trước #143 là main 170.63 kB. Còn cảnh báo main chunk >500 kB.

## Selector bàn giao QA

| Thành phần / ca UI | Selector |
| --- | --- |
| Tổng quan / ANA-UI-01 | `data-testid="instructor-analytics-metrics"` |
| Từng KPI (data-testid) | `analytics-total-students`, `analytics-submitted-pairs`, `analytics-average-score`, `analytics-pass-rate`, `analytics-completion-rate`, `analytics-total-watch-time` |
| Tiến độ trang | `data-testid="analytics-page-progress"`; bảng caption “Số học viên theo tiến độ (trang hiện tại)” |
| Phổ điểm / module chờ (data-testid) | `analytics-score-distribution-pending`, `analytics-module-progress-pending` |
| Loading / ANA-UI-02 | `data-testid="analytics-loading"`, status text, `aria-busy="true"` |
| Khóa chưa có học viên | `data-testid="analytics-course-empty"` |
| Lỗi course / analytics | role alert + nội dung lỗi tương ứng; button “Thử lại” |
| Khóa / lọc / phân trang | label “Khóa học đã xuất bản”, “Lọc tên trong trang hiện tại”; button “Trang trước”, “Trang sau” |

## Kiểm chứng thực chạy

- `cd frontend && npm run lint && npm run build`: đạt, prebuild chạy frontend tests; TypeScript/Vite đạt. **10 cảnh báo lint, 0 lỗi**, gồm hai effect Dashboard và các cảnh báo sẵn có; chưa đo coverage.
- `node --test --test-isolation=none --test-reporter=spec src/tests/*.test.js`: **51/51** toàn frontend. Riêng Analytics **21/21**, tăng 6 ca so với head review: field vắng/null/0/dương, khung chờ, đổi khóa. Có kiểm tra headline độc lập với lọc/trang/trang trống, race/abort, retry và chart lifecycle/fallback.
- `cd tests && npx playwright test --config=sprint6/playwright.config.js`: **9/9 Firefox**, production build; viewport 375/768/1440, chart thật, filter/pagination, skeleton/empty/error/admin. **API intercept bằng fixture**, không backend/DB; ảnh banner vàng.
- `cd tests && npx playwright test --config=sprint6/live/playwright.config.js`: **2/2 Firefox**. API #139 `f09ac19` thật + migration/technical fixture #142 `c55d9f8`, PostgreSQL **14** local riêng (Docker). Không intercept API. Đối chiếu 6 KPI với 3 bộ synthetic expected của Tú; gọi API trang 1/2/99, limit=1; kiểm UI/đổi khóa/lọc tên; đổi counter test riêng về 0, xác nhận UI/API giữ 0. Ảnh banner xanh và JSON đối chiếu riêng.

Lượt live là kiểm chứng FE/DTO trên DB test, **không phải** ba bộ expected chính thức #42 của Linh, nghiệm thu QA độc lập, kiểm thử Player/video thực, CI tích hợp toàn bộ #139/#142 hoặc kiểm quyền DB production. Watch counters được seed, chưa xác nhận tracking video. Không truy cập/seed/reset/ghi Neon chung.

Ảnh, log, nguồn SHA và cách tái tạo: [evidence/sprint6-analytics/README.md](evidence/sprint6-analytics/README.md).

## Tin nháp để An tự gửi

> Quân/Linh/Tài, mình đã cập nhật PR #143 theo review: đọc completionRate và totalWatchTime từ DTO #139, giữ null/vắng khác 0; có hai khung phổ điểm/module chờ series và loading skeleton. Bảng nguồn dữ liệu và selector QA ở docs/sprint6-analytics.md. Local API #139 + migration/technical fixture #142 trên PostgreSQL test riêng đã khớp UI với expected kỹ thuật; chưa thay bộ expected chính thức #42 hoặc kiểm thử tracking video thực. Khi chốt bins/DTO series và có expected chính thức, nhờ các bạn bàn giao để mình nối tiếp và Tài đối chiếu trên SHA tích hợp. Drop-off vẫn giữ Sprint 7.

Chỉ là tin nháp để An tự gửi; không tự liên hệ nhóm.
