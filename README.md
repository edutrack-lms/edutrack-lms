# EduTrack LMS

**Hệ thống quản lý học tập và phân tích khóa học video — Topic 16, môn Công nghệ Phần mềm 502045, Trường Đại học Tôn Đức Thắng.**

EduTrack giúp học viên ghi danh, học video, làm quiz và theo dõi tiến độ. Giảng viên xem kết quả lớp học, phân tích video/quiz và cảnh báo theo các luật có thể giải thích. React hiển thị dữ liệu API thật; Backend kiểm quyền, chấm điểm và bảo toàn dữ liệu bằng PostgreSQL transaction.

- **Mã nguồn public:** [github.com/edutrack-lms/edutrack-lms](https://github.com/edutrack-lms/edutrack-lms).
- **Mốc mã nguồn giao diện trong hồ sơ:** main [9f128755](https://github.com/edutrack-lms/edutrack-lms/commit/9f128755eaec70a33567bca63ed34df0ced382b5), sau [PR #195](https://github.com/edutrack-lms/edutrack-lms/pull/195), ngày 03/12/2026. Commit tài liệu sau đó được theo dõi riêng.
- **Kết luận chất lượng:** chức năng và vận hành có bằng chứng theo từng phạm vi; **NFR-01 login còn FAIL, NFR-05 còn NOT_EVALUATED**. Chưa kết luận toàn bộ yêu cầu đạt 100% hoặc sẵn sàng production.

## 1. Hướng dẫn đọc hồ sơ nộp

| Nội dung | Tài liệu |
|---|---|
| Khởi động và tài khoản | Mục 3–4 của README |
| Yêu cầu, luật nghiệp vụ, AC | [SRS](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/SRS_Topic_16.md) |
| Method/path, request, response | [OpenAPI 3.1](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/openapi-spec.yaml) |
| Use Case, Class, Sequence, truy vết source | [Bộ UML](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/diagrams/README.md) |
| KPI, best/latest score, giới hạn cảnh báo | [Analytics glossary](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/analytics-glossary.md) |
| Giao diện mới, QA và giới hạn | [Hồ sơ giao diện](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/interface-redesign-20261203.md) |
| Ảnh mới dùng trong báo cáo | [Bộ ảnh khóa Học Chủ động cùng EduTrack](https://github.com/edutrack-lms/edutrack-lms/tree/bf7a8a3a2627a7d9670ec51ccc3369d3cd415a51/docs/evidence/report-interface-20261203) |
| Release Mac trước đổi UI | [Trạng thái phát hành](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/sprint8-final-status-20261203.md) |
| Protocol tải và điều kiện chấp nhận | [Collector campaign](https://github.com/edutrack-lms/edutrack-lms/blob/main/scripts/process-monitor/CAMPAIGN.md), [NFR-01](https://github.com/edutrack-lms/edutrack-lms/blob/main/tests/sprint8/nfr01/README.md) |

Báo cáo Word, slide và kịch bản thuyết trình/demo được nộp riêng. README này vừa là tệp hướng dẫn nộp bài, vừa là trang chính của repository. Kết quả lịch sử giữ SHA, thời điểm và phạm vi gốc; cập nhật tài liệu không được tính thành lượt test mới.

## 2. Chức năng và ảnh giao diện

| Vai trò | Khả năng đã có | Phạm vi |
|---|---|---|
| Guest | Trang chủ, danh mục, lọc lĩnh vực/phân trang, mô tả/outline published, đăng nhập/đăng ký | Tìm tên trong trang hiện tại; nội dung học cần quyền |
| Student | Ghi danh, My Courses, video/resume, tiến độ, quiz single/multiple, lịch sử/kết quả | Own data, maxAttempts và reveal policy |
| Instructor | Khóa published thuộc quyền; KPI, module/phổ điểm, video/quiz, cảnh báo; API authoring | Một số nút thêm module/bài/upload trên UI còn chưa hoàn chỉnh và bị vô hiệu hóa |
| Admin | Dashboard Analytics và quyền API quản trị đã đặc tả | Chưa có UI quản trị người dùng toàn diện |

Ảnh chụp giao diện của main 9f128755 tại preview local 5182, gọi API thật của release Mac 14248550 tại 5174. Đây **không** phải bằng chứng deploy artifact giao diện mới hoặc benchmark mới. Khóa minh họa: **Học Chủ động cùng EduTrack**, ID 1ad2af83-de44-5cd8-a5f0-63ec34066177. Dữ liệu học viên là synthetic.

![Trang chủ mới](https://raw.githubusercontent.com/edutrack-lms/edutrack-lms/bf7a8a3a2627a7d9670ec51ccc3369d3cd415a51/docs/evidence/report-interface-20261203/01-home.jpg)

![Chi tiết khóa minh họa](https://raw.githubusercontent.com/edutrack-lms/edutrack-lms/bf7a8a3a2627a7d9670ec51ccc3369d3cd415a51/docs/evidence/report-interface-20261203/03-course-guest.jpg)

![Dashboard giảng viên của khóa minh họa](https://raw.githubusercontent.com/edutrack-lms/edutrack-lms/bf7a8a3a2627a7d9670ec51ccc3369d3cd415a51/docs/evidence/report-interface-20261203/05-instructor-overview.jpg)

![Video giáo dục trên player mới](https://raw.githubusercontent.com/edutrack-lms/edutrack-lms/bf7a8a3a2627a7d9670ec51ccc3369d3cd415a51/docs/evidence/report-interface-20261203/11-video-player.jpg)

## 3. Chạy trên máy mới bằng Docker Compose

Cần Git, Node.js 22, Docker Engine/Docker Desktop đang chạy Linux containers và Docker Compose có hỗ trợ --wait. Lần build đầu cần Internet để tải image/dependency.

~~~sh
git clone https://github.com/edutrack-lms/edutrack-lms.git
cd edutrack-lms
node scripts/sprint7-local.cjs up "$HOME/edutrack-local-private"
~~~

Đường dẫn cuối phải là **thư mục tuyệt đối ngoài repo**, mới hoặc rỗng ở lần đầu. Launcher sinh credential ngẫu nhiên, tạo project/network/volume riêng, build source hiện tại, khởi tạo PostgreSQL 14, migrations 001–006 và seed kỹ thuật rồi chờ healthcheck. Mở trường **origin** in cuối lệnh. Mặc định thử cổng 5173 rồi chọn cổng trống; có thể thêm --port=5178 khi chuẩn bị lần đầu.

Chạy lại với đúng thư mục private cũ để giữ dữ liệu. Volume cũ không tự reset activity; schema thiếu sẽ dừng thay vì âm thầm sửa DB. DB/Backend không publish cổng host; Frontend bind 127.0.0.1 và proxy /api/v1 cùng origin.

~~~sh
node scripts/sprint7-local.cjs status "$HOME/edutrack-local-private"
node scripts/sprint7-local.cjs down "$HOME/edutrack-local-private"
~~~

Lệnh down giữ volume. Giữ thư mục private đi cùng volume; không đưa env, demo_password, key hoặc dump vào Git. Chi tiết tại [Local Compose](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/sprint7-local-compose.md). [Neon local](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/neon-local-setup.md) là phương án phát triển khác có cấu hình riêng, không bắt buộc để chấm bản Compose.

### Phát triển và preview giao diện

~~~sh
cd frontend
npm ci
npm run dev
~~~

Cấu hình API theo frontend/.env.example và frontend/vite.config.ts. Để mở preview thiết kế 5182 từ thư mục gốc, khi Compose API đã hoạt động:

~~~sh
EDUTRACK_PREVIEW_API_TARGET=http://127.0.0.1:5178 bash scripts/run-interface-preview.sh
~~~

Thay 5178 bằng origin thật. Nếu không truyền biến, script dùng 5174 của máy demo Quân; không coi đó là cổng cố định trên mọi máy. Preview gọi API thật nên ghi danh/nộp bài có tác dụng thật.

## 4. Tài khoản và dữ liệu demo

Mật khẩu chung được launcher sinh trong file **demo_password** tại thư mục private. Người vận hành xem trực tiếp trên máy; README không chứa mật khẩu.

| Vai trò/trạng thái | Email seed local |
|---|---|
| Instructor owner | s5.demo.instructor@example.test |
| Instructor khác để kiểm ownership | s7.local.other-instructor@example.test |
| Admin | s5.demo.admin@example.test |
| Student mới | s5.demo.new@example.test |
| Student đang học | s5.demo.active@example.test |

Dataset thuyết trình trên Mac có thêm tài khoản/khóa tạo bằng API; một DB local mới chỉ có seed launcher, **không tự có toàn bộ dữ liệu đã thao tác trên máy Quân**. Dữ liệu mẫu bổ sung được mô tả trong scripts/fixtures/course-library-vi.json và các script liên quan; đọc cách dùng, chỉ chạy trên DB test riêng.

Sáu khóa trong dataset báo cáo: Học Chủ động cùng EduTrack; Lập trình Web với HTML, CSS và JavaScript; React từ Cơ bản đến Ứng dụng Thực tế; Python cho Phân tích Dữ liệu; Thiết kế Giao diện UI/UX với Figma; Cơ sở Dữ liệu PostgreSQL và SQL. Năm khóa bổ sung có quiz 5 câu; **Học Chủ động cùng EduTrack giữ quiz lịch sử 2 câu** và bài nộp cũ.

Demo gợi ý: Guest đọc khóa → Student ghi danh phù hợp → video/dừng/resume → quiz/kết quả/lịch sử → My Courses → Instructor chọn đúng khóa → KPI/video/quiz/cảnh báo → Admin/kiểm quyền. Không reset dữ liệu chỉ để số liệu trở về ảnh chụp.

## 5. Kiến trúc và cấu trúc mã nguồn

~~~text
React SPA → Nginx /api/v1 → Express routes → JWT/RBAC/ownership → services
                │                                                │
                └─ static assets/media                   PostgreSQL transaction
                                                         migrations 001–006
~~~

| Thành phần | Công nghệ và trách nhiệm |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind 3, Router, Zustand, Axios, React Query, React Hook Form/Zod, Chart.js |
| Backend | Node 22, Express 5, bcrypt 12, JWT HS256; validation, domain errors, parameterized SQL và transactions |
| Database | PostgreSQL 14, pg 8; 16 bảng với PK/FK/UNIQUE/CHECK/index, runtime/operator riêng |
| Vận hành | Compose, Nginx, manifest/hash, OCI identity, Gate50, deploy/rollback và source-free recovery |
| QA | Node tests/c8, Playwright, isolated CI Compose, k6, Python collector và trusted Go helper |

~~~text
frontend/src/             Routes, layouts, pages, player, quiz, Analytics
frontend/public/          Ảnh/font local, giấy phép và fallback
backend/routes/           Method/path, middleware, response
backend/services/         Auth, grading, progress, Analytics, snapshot/audit
backend/middleware/       Xác thực và kiểm quyền
migrations/               Sáu migration SQL và ràng buộc dữ liệu
tests/                    API/E2E, NFR-01, load và release controls
scripts/local/            Launcher, DB và seed utilities
scripts/release/          Build, promote, deploy, smoke, rollback
scripts/recovery/         Restore và đối chiếu frozen baseline
scripts/process-monitor/  Preflight, qualification, capture/campaign
docs/                     SRS, OpenAPI, UML, runbook, evidence
.github/workflows/        CI và release workflow
~~~

## 6. Các quyết định kỹ thuật chính

1. **Server quyết định quyền:** kiểm JWT claims/hạn dùng và tài khoản DB hiện hành. Frontend guard hỗ trợ điều hướng. Bcrypt cost 12 giữ nguyên. Access token 15 phút, refresh token 7 ngày được cấp; chưa có luồng API tự refresh/thu hồi server hoàn chỉnh.
2. **Chấm trước làm tròn:** multiple choice so tập, all-or-nothing; passed dùng tỷ lệ thô ≥60%, UI đọc boolean API. 59,995% hiển thị 60,00 vẫn có thể chưa đạt.
3. **Transaction và retry:** submit lưu đáp án/điểm/tiến độ cùng transaction; partial unique index giữ một attempt in_progress. Cùng tập đáp án trả kết quả đã lưu, sửa bài submitted trả 409 SUBMISSION_LOCKED.
4. **Completion sticky:** video đạt ngưỡng thô 90% giữ hoàn thành khi xem lại; lastPosition vẫn phục vụ resume. Tiến độ toàn khóa chỉ đếm bài bắt buộc.
5. **Watch Time khác Progress:** cumulative counter/max position merge đơn điệu; Watch Session không tự ghi completion. Telemetry client không chứng minh điểm danh/sự chú ý.
6. **Analytics đọc nhất quán:** READ ONLY REPEATABLE READ; auth/ownership trước advanced feature flag. Không có mẫu thì giữ null theo contract. Drop-off là proxy, không phải retention curve.
7. **Nguồn phát hành tách biệt:** application/tooling SHA, manifest/checkpoint, config digest/OCI digest/loaded-store ID có binding riêng. Promote không rebuild; deploy/rollback giữ DB theo policy.
8. **Recovery có điều kiện đo:** restore source-free vào DB/network/volume mới, đối chiếu 16 bảng/catalog/owner/ACL và mutation ledger. Same-Mac/cache ấm không chứng minh mất Mac/PITR.

## 7. API và chính sách lỗi

Prefix nghiệp vụ: **/api/v1**; health ở **/health**. [OpenAPI](https://github.com/edutrack-lms/edutrack-lms/blob/main/docs/openapi-spec.yaml) và router mô tả đầy đủ trường request/response.

| Nhóm | Operation tiêu biểu | Quyền |
|---|---|---|
| Auth | POST /auth/register; POST /auth/login; GET /auth/me | Register/login public; me cần access JWT |
| Course | GET/POST /courses; GET/PATCH/DELETE /courses/{id} | Metadata published public; write instructor owner/admin |
| Nội dung | POST /courses/{id}/modules; POST /courses/modules/{id}/lessons; GET /lessons/{id} | Authoring theo owner; đọc theo enrollment/role |
| Enrollment | POST /courses/{id}/enroll; GET /me/courses; GET /courses/{id}/progress | Student/own data hoặc quyền đọc đã đặc tả |
| Video | POST /lessons/{id}/progress; POST /lessons/{id}/watch-sessions; PUT /lessons/{id}/watch-sessions/{sessionId} | Student đã enroll, video ready |
| Quiz | POST/GET /quizzes/{id}/attempts; POST /submissions/{id}/submit; GET /submissions/{id} | Own attempt, quota và reveal policy |
| Analytics | GET /courses/{id}/analytics; /analytics/overview; /analytics/videos; /analytics/quizzes; /risk-students | Instructor owner/admin; advanced flag cho 4 API nâng cao |

Lỗi có code, message, requestId: 400 input/JSON; 401 token; 403 quyền/quota; 404 tài nguyên; 409 xung đột; 413 payload; 503 ADVANCED_ANALYTICS_DISABLED. Lỗi máy chủ ngoài dự kiến được chuẩn hóa, không lộ driver/stack/secret. GET lesson/progress là đọc, không tạo mutation ẩn.

## 8. Kiểm thử và bằng chứng

~~~sh
npm --prefix backend ci
npm --prefix backend test
npm --prefix backend run coverage
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix frontend run lint
~~~

Frontend build có prebuild chạy tests rồi TypeScript/Vite. API/E2E/Compose cần DB riêng và biến môi trường đúng workflow: đọc [README_TEST](https://github.com/edutrack-lms/edutrack-lms/blob/main/README_TEST.md), tests/playwright.config.js và .github/workflows trước khi chạy. Không dùng DB demo/DB chung làm target reset/load.

| Nguồn | Kết quả và giới hạn |
|---|---|
| UI head 1ea40996 / PR #195 | 89/89 frontend tests, production build; lint exit 0 còn 11 warnings. 4/4 PR checks xanh: [CI 47085481011](https://github.com/edutrack-lms/edutrack-lms/actions/runs/47085481011), [local Compose 47085481112](https://github.com/edutrack-lms/edutrack-lms/actions/runs/47085481112) |
| Browser UI mới | 42 quan sát bố cục lõi trên 7 độ rộng, bổ sung role/form/quiz theo hồ sơ. Ảnh báo cáo dùng API thật và lịch sử sẵn có, không tạo bài nộp mới để chụp |
| Release Mac 14248550, trước đổi UI | 433 Backend, coverage lines/statements 95,76%; 85 Frontend, 115 API, 6 player E2E theo [CI 46938928954](https://github.com/edutrack-lms/edutrack-lms/actions/runs/46938928954). Không gắn số 85 vào lượt UI mới 89 |
| Official accepted 24/11 | 298 API+DB, 28 SQL, 41 UI giữ raw/hash/clock lịch sử, không gọi là replay mới trên main |
| Vận hành Mac lịch sử | Final → rollback V2 → final, 5/5 smoke mỗi bước. Recovery 16 bảng/catalog/ACL; verification-ready 13,6990765 giây, operator 14,6662025 giây; same-Mac/cache ấm |

**Gate chưa đạt:**

- **NFR-01 / #49 — FAIL:** 500 login đồng thời, P95 <500 ms, bcrypt 12. Diagnostic nguồn 94b3f412: 8 CPU đạt 500/500 HTTP 200, 0 timeout nhưng P95 **20.303,416 ms**. Không phải benchmark mới của UI main.
- **NFR-05 / #46 — NOT_EVALUATED:** ba cặp 100/1.000 VU, mỗi run 390 giây và monitoring/reset/resource hợp lệ. Hai attempt 100 VU đã chạy workload nhưng chưa được chấp nhận monitoring; **0/6 run chính thức được chấp nhận**. Qualification/smoke không thay campaign.
- Hai phép đo tách riêng. Không giảm bcrypt, bỏ auth hoặc nới ngưỡng để đổi kết luận.

**Cảnh báo dependency:** snapshot GitHub Dependabot ngày 03/12/2026 còn 26 alert mở: 1 critical, 14 high, 10 medium, 1 low; 20 thuộc frontend/package-lock.json, 6 thuộc backend/package-lock.json. Alert critical liên quan cross-spawn và [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), mô tả command injection khi spawn batch file trên Windows. [Snapshot đối chiếu](https://github.com/edutrack-lms/edutrack-lms/blob/57890f43dc052967f68faddf27ac7016d1a34b00/docs/evidence/report-interface-20261203/dependency-alert-snapshot.json) giữ danh sách nguồn. Chưa đánh giá đầy đủ exploitability theo OS/runtime/transitive dependency, chưa khắc phục trong lượt tài liệu này. CI xanh hoặc SEC probes lịch sử không chứng nhận dependency không có lỗ hổng.

## 9. Phạm vi vận hành và giới hạn

Máy demo là một Mac ARM64 do Quân vận hành, không máy dự phòng. Release trước đổi UI ở 5174, media 5180, preview UI mới 5182. Compose build mới từ main có UI mới; lượt chụp không chứng minh native release artifact mới.

Backup Mac-only, giữ đến khi Quân yêu cầu xóa; RPO frozen dataset, RTO mục tiêu ≤15 phút trong điều kiện đã đo. Chưa cold restore/mất Mac/PITR/cloud production/TLS/CDN. UI thêm module/bài/upload, reset mật khẩu, profile, dark toggle, export PDF/CSV và luồng refresh/thu hồi token chưa hoàn chỉnh; HLS/DASH và AI recommendation là hướng phát triển.

Drop-off dựa trên max position có thể bị ảnh hưởng bởi tua/phiên mở. At-risk hỗ trợ quan sát, không tự quyết định học vụ; ON_TRACK hiển thị “Chưa có cảnh báo”, không bảo đảm an toàn tuyệt đối.

## 10. Nhóm thực hiện và tài nguyên

| Thành viên | Vai trò chính |
|---|---|
| Lê Nguyễn Vạn An | Frontend, UI/UX, kiểm giao diện |
| Nguyễn Minh Quân | Backend API, Quiz/Progress/Analytics, tích hợp và demo Mac |
| Phạm Văn Tú | Database, Auth/Security, load/collector, recovery |
| Nguyễn Hữu Tài | QA, CI, release pipeline, tích hợp |
| Trần Nguyễn Nhật Linh | PO/BA, yêu cầu, ground truth, Analytics nghiệp vụ, báo cáo |

Người hướng dẫn: **TS. Võ Thị Kim Anh**. Review lịch sử ghi đúng người/head. Lượt tiếp quản cuối có quyền tự merge và ngoại lệ peer do chủ dự án cho phép; owner self-review không được coi là peer độc lập.

Ảnh local có tác giả/nguồn và giấy phép tại [SOURCES.md](https://github.com/edutrack-lms/edutrack-lms/blob/main/frontend/public/images/learning/SOURCES.md); không nhận người trong ảnh là học viên/người chứng thực EduTrack. Inter có [OFL](https://github.com/edutrack-lms/edutrack-lms/blob/main/frontend/public/fonts/OFL.txt). Repository chưa có LICENSE chung; không suy giấy phép thành phần thành giấy phép toàn dự án.

**Cập nhật hồ sơ: 03/12/2026.** Khi tái tạo, ghi git rev-parse HEAD, origin, môi trường và kết quả thực chạy; giữ riêng các nguồn lịch sử ở trên.
