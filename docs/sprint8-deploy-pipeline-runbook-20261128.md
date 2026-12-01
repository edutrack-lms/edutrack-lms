# Thiết kế Pipeline & Runbook triển khai Sprint 8 — #51

Refs #51; phối hợp #50, #47 và #49. Người phụ trách: Nguyễn Hữu Tài — QA/DevOps. Ngày soạn: 28/11/2026.

**Trạng thái: DRAFT_DESIGN / PENDING_REVIEW.** Đây là tài liệu thiết kế để review trước khi có target. Chưa triển khai deployment workflow, chưa tạo dịch vụ, chưa build/publish artifact phát hành, chưa kết nối DB hoặc thực hiện deploy/restore/load trong bước soạn tài liệu này. #51 chưa đủ điều kiện đóng.

Nguồn đối chiếu là checkout `main` tại `7d67f35ebb909b28de36bac568e6e3e094ba7158` và [phiếu review #51 của Quân tại c9d06d4](https://github.com/edutrack-lms/edutrack-lms/blob/c9d06d466d2f7a569009d37618cf91ccd2fe7800/docs/sprint8-peer-intake-20261127.md). Sáu mục bên dưới map lần lượt 1–1 với sáu tiêu chí của phiếu. Đây là nguồn thiết kế, **chưa phải release SHA được chọn cho target**. Phạm vi kiểm kê giới hạn trong checkout, refs hiện có của clone và nội dung bàn giao đã nhận; không khẳng định đã kiểm trạng thái mới nhất trên GitHub.

> Cập nhật T01 (01/12/2026): đã cập nhật theo **3 yêu cầu trong review PR #174 của Quân** (replay accepted optional cho Sprint 7; dẫn ZIP 25/11 giữ riêng nguồn; bổ sung CI #172 theo xác nhận của Quân với Runs [45637323337](https://github.com/edutrack-lms/edutrack-lms/actions/runs/45637323337) & [45637323674](https://github.com/edutrack-lms/edutrack-lms/actions/runs/45637323674), actual checkout `3348bca` trên `pull/172/merge`), đồng bộ với PR #175 đã merge, [báo cáo thực hiện 94b3f412](https://github.com/edutrack-lms/edutrack-lms/blob/94b3f4127e9e34a51236275013eb861c8b98e12f/docs/sprint8-quan-execution-20261201.md), [trạng thái candidate 90099d16](https://github.com/edutrack-lms/edutrack-lms/blob/90099d164388474ffc24ff7072dfcf96d15e4266/docs/sprint8-quan-candidate-status-20261201.md), gói ngoài repo `sprint7-quan-closeout-20261125.zip` (Zalo từ Quân, SHA-256 `f71fa93bc4200f0df2d39b97b87c24e62c26d86230ac8c47c05d8ed108f75f0c`) và [PR #177](https://github.com/edutrack-lms/edutrack-lms/pull/177) (head `8dfeb11946d314f7b4dde11b5dc9db76237dd191`). Chờ Quân re-review vì full 40-char checkout SHA của `3348bca` và attempt/job IDs chưa trích trực tiếp từ log Actions nên **chưa coi binding chi tiết CI #172 đã hoàn chỉnh**. Theo xác nhận của Quân, không chờ cloud và không cần chạy lại accepted 24/11 chỉ để cập nhật tài liệu.

## 1. Trigger, branch, environment và nguồn artifact — tiêu chí 1

### 1.1. CI hiện hữu

| Nguồn trong repo | Hành vi đã đọc được | Giới hạn kết luận |
| --- | --- | --- |
| [ci.yml](../.github/workflows/ci.yml) | Trigger `pull_request` vào `main`/`develop`; PostgreSQL test, migrations, Backend coverage, controls, Frontend lint/build | Không có trigger `push` hoặc `workflow_dispatch` trong file này; không có bước deploy môi trường chung |
| Job `sprint4-api-tests` trong `ci.yml` | Có điều kiện `vars.SPRINT4_API_TESTS`; chạy Progress/Video/Player/Quiz E2E hiện hữu và official QA Sprint 6 | Phải dẫn run/job thực tế để biết có chạy hay bị skip. Không gọi đây là full E2E Sprint 7/8 |
| [sprint7-local.yml](../.github/workflows/sprint7-local.yml) | PR vào `main` với path filters; dựng Compose test riêng, kiểm technical API/security, feature flag, quyền và persistence | Path filter có thể không kích hoạt trên PR chỉ đổi tài liệu. Compose local không phải rollout target chung |

Các kết quả trong bảng là đối chiếu cấu hình, không phải CI run mới. Coverage và thời gian hoàn tất CI phải lấy từ run thực; không suy PASS hoặc đạt NFR-09 từ nội dung YAML.

### 1.2. Chính sách pipeline phát hành đề xuất

Luồng dự kiến: **chọn exact release SHA → kiểm review/CI → build/test artifact → lưu artifact và digest → gate target/#50 → deploy chính artifact đó → health/smoke → kết luận hoặc rollback/recovery**.

| Phần | Đề xuất cần review trước khi hiện thực |
| --- | --- |
| Trigger | Workflow phát hành riêng, khởi chạy có chủ đích bằng `workflow_dispatch`. Không deploy từ PR hoặc từ code chưa review |
| Branch/source | Lấy commit đã merge vào `main`, freeze full SHA cho lượt phát hành; xác minh commit thuộc lịch sử `main`. Không checkout tên branch trôi nổi trong lúc build/deploy |
| Review/CI | Ít nhất một thành viên khác Approve theo [CONTRIBUTING](../CONTRIBUTING.md). Xác minh nguồn commit của các job, suites bắt buộc, fail/skip và thay đổi giữa head được kiểm với release; không tự gán kết quả PR cho merge commit |
| Environment | Chỉ deploy vào environment/target đã được nhóm chốt, có người được chỉ định quyết định phát hành. Tên environment, branch restrictions, reviewer và cơ chế bảo vệ: PENDING; chưa có cấu hình nào được tạo bởi tài liệu này |
| Artifact | Build từ source đã freeze với lockfiles; ghi full SHA, source/config hashes không nhạy cảm, phiên bản công cụ và base image digests. Lưu checksum cho bundle hoặc manifest nhiều file; ghi digest riêng từng image Frontend/Backend |
| Publish | Registry/kho artifact và quyền publish PENDING. Chỉ publish khi kho và quyền đã được xác nhận; không tự tạo dịch vụ hoặc tài khoản |
| Deploy | Chọn artifact đã kiểm bằng checksum/digest, xác minh source binding; không rebuild trong bước deploy hoặc dùng tag mutable làm định danh duy nhất |
| Điều phối | Thiết kế khóa một lượt thay đổi cho mỗi target, phối hợp cửa sổ migration của #50. Không để hai lượt deploy/rollback chồng nhau hoặc tự hủy giữa lúc DB đang thay đổi |

Manifest phát hành dự kiến ghi: release SHA, CI run/job references và SHA thực được kiểm, checksum/digests, runtime/build versions, lockfile hashes, cấu hình công khai cần thiết, target alias, thời điểm và quyết định phát hành. Format/tool lưu manifest sẽ chốt khi hiện thực pipeline; không có artifact phát hành mới trong PR tài liệu này.

## 2. Cấu hình, secrets và danh tính vận hành — tiêu chí 2

### 2.1. Tên biến ứng dụng đang có

Chỉ kê tên và mục đích; không ghi giá trị cấu hình target, connection URL, mật khẩu hoặc token. Nguồn: [Backend entrypoint](../backend/index.js), [env example](../backend/.env.example), [pool factory](../backend/config/create-pool.js), [feature flag](../backend/services/analytics-read.service.js) và [Frontend API client](../frontend/src/lib/api.ts).

| Tên biến | Phạm vi | Điều phải xác nhận khi có target |
| --- | --- | --- |
| `NODE_ENV` | Biến quy ước runtime/Express; `backend/index.js` không đọc trực tiếp | Được đặt trong [Compose local](../docker-compose.yml) và được [guard seed demo](../scripts/seed-sprint5-demo.js) đọc; xác nhận chế độ phát hành, không sao chép chế độ test local |
| `PORT` | Runtime Backend | Phù hợp cổng ứng dụng và health routing của nền tảng |
| `DATABASE_URL` | Runtime Backend, secret | Connection của runtime role đúng DB/schema; không dùng credential migration/operator |
| `DATABASE_TRANSPORT` | Runtime Backend | Tương thích DB target và transport/TLS đã được Quân/Tú review |
| `JWT_ACCESS_SECRET` | Runtime Backend, secret | Cấp phát riêng, bảo vệ theo cơ chế của target; kế hoạch rotation và ảnh hưởng phiên đăng nhập cần review |
| `JWT_REFRESH_SECRET` | Runtime Backend, secret | Tách với access secret, đáp ứng validation hiện có; không đưa vào Frontend |
| `ADVANCED_ANALYTICS_ENABLED` | Runtime Backend | Trạng thái feature flag được chọn và ghi trong release metadata không nhạy cảm |
| `VITE_API_URL` | Build Frontend, cấu hình công khai | Build-time API routing đúng origin/topology; không chứa secret. Đổi cấu hình build phải tạo artifact mới và digest mới |

Không tự thêm tên biến CORS vào danh sách hỗ trợ: hiện origin nằm trong code Backend. Nếu target cần thay đổi thì ghi dependency cho Quân. Credential DB operator, migration, backup và quyền publish/deploy nằm trong cấu hình private riêng; tên secret references của pipeline còn PENDING theo target, không tự coi là biến ứng dụng đã hỗ trợ.

### 2.2. Phân tách quyền

| Danh tính | Trách nhiệm/quyền theo bàn giao | Ranh giới |
| --- | --- | --- |
| Runtime | Chạy Backend với quyền nghiệp vụ được #50 xác minh; quyền Audit theo policy đã chốt | Không owner/superuser; không mount credential migration, backup hoặc snapshot operator |
| Migration/owner | Người vận hành được chỉ định áp đúng migration và grants đã review, qua connection riêng | Không dùng làm connection thường trực của API; không để runtime tự nâng cấp schema khi khởi động |
| Snapshot operator | Operator nội bộ theo policy #50: đọc nguồn cần thiết, SELECT/INSERT Snapshot và UPDATE(id) courses cho cơ chế khóa hiện có | UPDATE(id) là quyền ghi ID thật; không mô tả là read-only, không cấp UPDATE toàn bảng và không dùng cho API/browser |
| Backup operator | Backup/restore theo phạm vi, quyền và nơi lưu được Tú/owner chốt | Tách khỏi ứng dụng; dump/credential chỉ ở kho private đã được chọn |

Secret chỉ bàn giao qua kênh private và cơ chế inject được target hỗ trợ. Không commit `.env` thật, private config, dump, token, credential hoặc access files; không in secret trong log, diff hay artifact công khai. Secret dùng cho registry/deploy cũng phải tách khỏi credential DB. Tài liệu không áp GRANT/REVOKE hoặc thay đổi secret hiện có.

## 3. Đầu vào PENDING và ràng buộc theo target — tiêu chí 3

**Không tạo dịch vụ, không kết nối môi trường chung hay deploy thật chỉ từ template khi target còn PENDING.** Nhóm phải chỉ định target, người thực hiện và phạm vi thao tác trước khi chuyển sang vận hành; không tự chọn Neon/host hoặc nhận môi trường Compose local làm rollout chung đã hoàn tất.

### 3.1. Phiếu đầu vào cần chốt

| Đầu vào không nhạy cảm | Trạng thái | Đầu mối phối hợp |
| --- | --- | --- |
| Nền tảng/host alias, environment và topology | Đã chốt Q01: **Mac chính của Quân, Docker Compose, không có máy dự phòng** (Docker Desktop 4.60.1 / Engine 29.2.0 `Linux/arm64`). Yêu cầu cách ly tài nguyên hoặc xếp slot tuần tự khi vận hành (không chạy demo/deploy song song benchmark), phân biệt rõ host Linux riêng cho campaign #46 (Tú) với lượt đo NFR-01 candidate đã chạy trong Docker trên chính Mac của Quân. Topology/cấu hình phát hành cụ thể giữ PENDING review | Quân vận hành máy chính; nhóm/Tú phối hợp |
| Domain, same-origin hay cross-origin, TLS và routing | PENDING (hiện Compose local dùng `http://127.0.0.1:5173`; domain/TLS công khai hoặc reverse proxy target chưa chốt) | Quân, An, Tài và owner target |
| Registry/kho artifact, retention và quyền publish/deploy | PENDING (cần chốt kênh phân phối artifact/image `linux/arm64` và chính sách lưu) | Tài và owner target |
| Exact release SHA, bộ artifact/digests và CI references | PENDING (candidate hiện tại từ PR #176 `94b3f412...` đang chờ Tú peer/merge; chưa freeze release cuối) | Tài, Quân và reviewer |
| Phiên bản Node/PostgreSQL/Nginx hoặc dịch vụ tương ứng; base image digests | PENDING (Engine máy chính `Linux/arm64`; base image digests phát hành phải khóa theo `linux/arm64`, bản amd64 trên CI không thay kiểm chạy trên Mac) | Quân/Tú/Tài |
| Target DB/schema, migration inventory và effective grants | PENDING (chính sách DB/roles theo target Compose chờ Tú chốt tại U04) | Tú/DB owner |
| Runtime, migration, snapshot và backup identities | PENDING (policy đã có ở #50; target mapping và roles Compose chờ Tú ở U04) | Tú/DB owner, Quân |
| Persistence/volume/storage và chính sách dữ liệu khi thay phiên bản | PENDING | Tú và owner target |
| Secret provisioning, quyền truy cập và rotation | PENDING | Owner target, Tú/Quân theo loại secret |
| Backup scope/location, retention và bằng chứng restore phù hợp target | Cập nhật theo [PR #177](https://github.com/edutrack-lms/edutrack-lms/pull/177) (`8dfeb119...`): backup hiện **chỉ lưu trên Mac Quân** (chưa có USB/ổ ngoài hoặc máy dự phòng); **retention chưa chốt** (giữ checkpoint, không tự xóa hoặc lập lịch). Warm recovery cùng Mac đo được **`19,4015 giây`** (phục hồi khi mất Mac hoặc dựng lại máy từ đầu là **giới hạn phạm vi chưa được chứng minh** theo lựa chọn Mac-only của Quân, không đặt làm gate ngoài quyết định này); operator có lỗi metadata hậu kỳ và bản sửa chưa chạy lại end-to-end. #50/#51 chưa nghiệm thu (chờ peer, operator rerun e2e và kiểm tra retention/grants đúng target Compose) | Tú/backup owner; Quân |
| RPO/RTO, SLA và cửa sổ bảo trì | Cập nhật theo [PR #177](https://github.com/edutrack-lms/edutrack-lms/pull/177): **RPO = khôi phục đúng dataset demo đã đóng băng** (không gọi là PITR hay RPO 0); **RTO mục tiêu dưới 15 phút**. Cửa sổ bảo trì và SLA chi tiết: PENDING | Nhóm/người quyết định, Tú |
| Người quyết định release/recovery và người vận hành từng bước | **Quân vận hành máy demo chính (Q01)**; người quyết định release/recovery cuối và lịch sử cố: PENDING | Nhóm chỉ định (Q12 / #50) |
| Tài khoản/dữ liệu smoke, phép ghi được phép và xử lý dữ liệu sau kiểm | PENDING | Tài, Quân, Tú và owner target |

Không điền connection URL hoặc secret vào phiếu công khai. Các tiêu chí định lượng chưa được nhóm chốt giữ PENDING; không tự lấy thông số drill local làm SLA target.

### 3.2. Các ràng buộc phải xác nhận/tách theo target

| Hiện trạng source | Điều phải xử lý trong thiết kế target | Đầu mối |
| --- | --- | --- |
| [backend/index.js](../backend/index.js) cấu hình CORS origin local cố định | Nếu cross-origin: Quân review cách cấu hình origin và Tài/An kiểm browser theo SEC-07. Nếu same-origin: xác minh routing thực, không coi CORS local là blocker mặc định | Quân; Tài/An kiểm |
| [Frontend Dockerfile local](../deploy/local/frontend.Dockerfile) đóng gói video fixture; [Nginx local](../deploy/local/nginx.conf) có `/fixtures/` | Đề xuất bộ image/config phát hành riêng, không mang fixture test/seed demo sang target chung. Nguồn media và quyền phục vụ video phải được chọn, kiểm đúng lifecycle hiện có | Tài phối hợp Quân/An; review trước hiện thực |
| Nginx local dùng Docker DNS và upstream service của Compose | Đối chiếu DNS/service discovery, port, TLS và reverse proxy theo topology. Cấu hình hiện tại phù hợp Docker local tương ứng, chưa chứng minh phù hợp target khác | Tài/owner target; Quân phối hợp |
| [Backend Dockerfile local](../deploy/local/backend.Dockerfile) copy tooling/seed và chạy [start-backend.cjs](../scripts/local/start-backend.cjs) | Entrypoint này ép connection local, transport và đọc secret theo format của local. Thiết kế phát hành phải tách cấu hình/entrypoint khỏi luồng test; `backend/index.js` là entrypoint ứng dụng hiện có để Quân/Tài review khả năng tái dùng, chưa phải cấu hình deploy đã kiểm | Tài thiết kế đóng gói; Quân review runtime |
| [docker-compose.yml](../docker-compose.yml) dùng chế độ test, initialize role/demo và DB test cố định | Không chạy initializer/seed local trên DB chung. Không đổi Compose local hiện hữu trong PR tài liệu. Persistence và kết nối target có thiết kế riêng | Tài; Tú xác minh DB |
| Image DB local áp migrations khi volume rỗng; volume cũ không tự nâng cấp | DB target phải kiểm version/schema và đi qua #50. Không tái dùng entrypoint tạo DB rỗng làm cơ chế upgrade target; không tự reset volume | Tú/DB owner |
| Default pool và migrations đã có trong source | Giữ nguyên khi thiết kế; không tự tăng pool, thêm migration007/index hoặc tối ưu dựa trên smoke. Thay đổi cần finding, owner và bằng chứng riêng | Quân/Tú |
| Máy demo Q01 của Quân chạy `Linux/arm64` | Artifact phát hành phải hỗ trợ đúng platform `linux/arm64`; lượt kiểm Docker trên runner kiến trúc khác (`amd64`) không tự chứng minh chạy được trên máy Mac arm64 của Quân | Tài; Quân xác minh khi chạy Q01/T07 |
| [backend/index.js](../backend/index.js) đọc `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` (và `PORT`); [backend/config/create-pool.js](../backend/config/create-pool.js) đọc `DATABASE_URL` và `DATABASE_TRANSPORT` trực tiếp từ biến môi trường | Mount secret thành file chưa tự tạo biến môi trường (Backend không hỗ trợ `_FILE`); thiết kế cấp cấu hình phát hành phải tương thích mà không sửa Backend core hoặc tự giả định `_FILE` | Tài thiết kế đóng gói; Quân review runtime |

Đây là ràng buộc theo lựa chọn target, không phải danh sách lỗi sản phẩm đã được xác nhận. Chưa có thay đổi Dockerfile, Nginx, Compose, Backend, Frontend hoặc schema trong tài liệu này.

## 4. Runbook preflight → DB → deploy → health/smoke — tiêu chí 4

Thứ tự bắt buộc khi được chuyển sang vận hành: **backup + preflight của Tú → áp migration/grants đã review nếu target chưa có + preflight lại → deploy app → health/smoke**. Trước chuỗi này phải xác nhận target/release/owner và phạm vi thao tác. Tham chiếu [chuẩn bị #50](sprint7-rollout-preparation.md), [rollout handoff](sprint6-rollout-handoff.md) và [DB runbook](sprint6-db-audit-runbook.md); không thay các tài liệu DB của Tú.

### 4.1. Các gate và bằng chứng bàn giao dự kiến

| Gate | Người thực hiện/phối hợp | Điều kiện và bằng chứng cần có | Điều kiện dừng |
| --- | --- | --- | --- |
| G0 — xác nhận đầu vào | Người quyết định được chỉ định; Tài/Quân/Tú | Target alias, release/artifact manifest, topology/config, quyền vận hành, maintenance window, phạm vi ghi và kế hoạch recovery được nhận | Thiếu target/owner/phạm vi hoặc artifact không bind đúng SHA/digest |
| G1 — backup + preflight trước thay đổi | Tú/DB owner; Tài tiếp nhận kết quả | Xác minh identity DB/schema/version; backup theo scope, checksum/private reference; bằng chứng restore vào DB mới và đối chiếu data/catalog/owner/ACL/app theo #50. Preflight schema/data/effective grants/PUBLIC/membership/NOINHERIT/quyền cột phù hợp trạng thái target | Backup/recovery chưa đáp ứng tiêu chí target; preflight FAIL; quyền/identity sai hoặc dữ liệu bất thường. Không nới quyền hay sửa dữ liệu để vượt checker |
| G2 — migration/grants nếu cần, preflight lại | Migration/DB owner do nhóm chỉ định; Tú thực hiện/phối hợp, Quân review tương thích | Đối chiếu migration inventory. Theo handoff hiện có chỉ áp 006 đã review nếu target chưa áp và prerequisites hợp lệ; grants là bước riêng. Ghi hash/version và kiểm lại schema/quyền sau thao tác. Nếu không cần đổi, ghi bằng chứng inventory/grants đã đáp ứng | Schema khác kế hoạch, thiếu prerequisites, hash không khớp, migration/grants lỗi hoặc post-preflight FAIL. Không chạy mù 001–006; DB mới cần kế hoạch khởi tạo riêng được review, không dùng seed demo |
| G3 — deploy app | Tài/owner vận hành đã được chỉ định; Quân phối hợp | Xác minh artifact checksum/digest và config/secret references đúng target; deploy đúng artifact đã kiểm, không rebuild. Backend chỉ có runtime identity | Source/config drift, thiếu artifact rollback tương thích, deploy lỗi hoặc quyền runtime không đúng |
| G4 — health và smoke | Tài tổ chức kiểm; Quân/Tú/An hỗ trợ phần liên quan | Health qua đường vào ứng dụng thực; kiểm browser/API và DB theo phạm vi dưới. Ghi expected/actual, target, nguồn artifact, người chạy/thời điểm và sai khác | Health lỗi hoặc smoke sai dữ liệu/quyền/persistence; dừng mở rộng rollout, ghi finding và chuyển quyết định theo mục 5 |
| G5 — kết luận lượt triển khai | Tài tổng hợp; reviewer và người quyết định được chỉ định | Review evidence, giới hạn, pending/finding và quyết định tiếp tục/rollback/recovery; ghi đúng phạm vi được nhận | Còn mục bắt buộc chưa có bằng chứng thì không nhận deployment/AC tương ứng PASS hoặc đóng #50/#51 |

Chọn đúng kiểm tra preflight theo schema/version target và runbook #50 trước khi thao tác; không tự bỏ qua FAIL. Nếu checker hoặc kế hoạch không bao phủ trạng thái target, trả lại Tú/owner để review kế hoạch, chưa apply. Không tự thêm migration007 hoặc thay grants policy.

**Không coi `/health` xanh là mọi AC PASS.** Endpoint này kiểm kết nối DB; chưa chứng minh đúng role/grants, schema, grading, progress, video, UI hoặc các tiêu chí hiệu năng. Các gate trên đều là kế hoạch, chưa có actual execution của #51.

### 4.2. Phạm vi kiểm sau deploy và liên hệ 11 AC/3 E2E

| Nhóm kiểm dự kiến | AC/E2E liên quan | Expected/phạm vi cần ghi trong actual sau này |
| --- | --- | --- |
| Login và identity | AC-01, AC-09 | Đăng nhập hợp lệ, sai thông tin bị từ chối; actor/role đúng; credential và token không vào evidence công khai |
| Course, enrollment và nội dung | AC-02, AC-03; phần đầu E2E-01 | Publish/catalog/enroll/content gating đúng contract. Các thao tác ghi chỉ trên course/account được target owner cho phép |
| Video/playback/resume | AC-04, AC-07; E2E-01 | Browser phát video thật, lưu và mở lại đúng vị trí/tiến độ; chỉ POST progress không thay playback evidence |
| Quiz, grading và progress | AC-05, AC-06, AC-07; E2E-02 | Attempt/submit/lock, điểm theo expected độc lập, progress đúng; so best/latest và policy hiện có theo case, không suy đủ grading từ điểm demo |
| Analytics và dữ liệu nguồn | AC-08; phần cuối E2E-02 | UI/API khớp expected của fixture/clock được chỉ định. Official AB/C/D ở DB test riêng không tự chứng minh số liệu target khác |
| Hai instructor, admin và feature flag | AC-08, AC-09; E2E-03 | Ownership/cách ly dữ liệu đúng, admin theo contract; flag không phá core. Chỉ toggle trong cửa sổ và phạm vi được phép, ghi trạng thái trước/sau |
| CI/regression/coverage | AC-10 | Link đúng CI run/job và SHA thực được kiểm, coverage nghiệp vụ ít nhất 60%; ghi fail/skip. Smoke hoặc build local không thay CI/E2E bắt buộc |
| Deployment và persistence | AC-11 | Ứng dụng qua URL target thực hoặc lựa chọn Compose theo AC; ghi cách khởi động, artifact và flow thực. Restart/persistence chỉ kiểm khi được phép, không xóa volume |

Không chạy nguyên test suite có reset/DELETE/seed hoặc fault injection trên DB chung. Nếu target không cho phép toàn bộ flow ghi, ghi rõ smoke subset; phần chưa chạy giữ NOT_RUN/PENDING và dẫn evidence riêng có provenance phù hợp. Không gọi subset là ba E2E đầy đủ. S7-DQ-01 và các ca raw biên độc lập được kiểm trên DB test riêng; không cố ý tạo dữ liệu lỗi trên target.

SEC local cần đánh giá delta khi đổi domain/topology/secrets/runtime. Các phép đo NFR-01/#49 và NFR-05/#46 có host/workload/gate riêng; không tự chạy từ deploy pipeline hoặc suy PASS từ smoke.

## 5. Rollback artifact, recovery và trách nhiệm — tiêu chí 5

### 5.1. Quyết định khi có lỗi

1. Tài ghi gate bị dừng, target alias, thời điểm, artifact/source/config binding và expected/actual đã lọc secret; không tự thử lại mutation có thể đã commit nếu chưa kiểm trạng thái.
2. Quân đánh giá tương thích ứng dụng/API; Tú đánh giá schema/grants và dữ liệu. Người quyết định release/recovery được nhóm chỉ định chọn rollback ứng dụng, forward-fix hoặc kế hoạch recovery riêng. Danh tính người quyết định hiện PENDING.
3. Nếu rollback ứng dụng được chọn: dùng bộ artifact Frontend/Backend đã biết theo digest/checksum, kiểm tương thích schema/config và secret references hiện hành. Không dùng tag mutable, không rebuild source cũ và không mặc định mọi version đều tương thích DB.
4. Sau rollback: kiểm lại health cùng smoke bị ảnh hưởng, ghi artifact trước/sau và kết luận. Nếu không có artifact cũ tương thích hoặc kiểm tiếp tục lỗi, dừng và chuyển người quyết định; không tự downgrade schema.
5. Recovery DB thuộc kế hoạch #50: Tú/DB owner xác minh backup, quyết định đã được duyệt, scope và RPO/RTO; restore vào DB mới riêng, đối chiếu data/catalog/owner/ACL và app smoke trước khi quyết định chuyển kết nối. Tài không tự restore đè DB target.

**Không tự restore đè DB hoặc DROP cột/dữ liệu để lùi app.** Rollback artifact không đảo ngược dữ liệu đã ghi; không đổi database connection/credential hoặc hủy dữ liệu để làm smoke xanh. Migration đã commit cần xử lý tương thích/forward-fix hoặc recovery được quyết định riêng theo #50.

### 5.2. Phân định trách nhiệm

| Người | Trách nhiệm | Ranh giới |
| --- | --- | --- |
| Tài — QA/DevOps | Thiết kế pipeline/runbook, kiểm source/artifact, tổ chức smoke/peer, tổng hợp finding/evidence/Test Report; vận hành deploy/rollback khi được phân công | Không tự sửa code nghiệp vụ, schema hoặc expected của owner khác; không tự quyết recovery dữ liệu |
| Tú — DB | Backup/restore/preflight, xác minh effective grants, migration/grants theo người được chỉ định và bàn giao evidence #50 | Không lấy drill local làm bằng chứng đã restore target; không tự đặt RPO/RTO/retention |
| Quân — Backend/release phối hợp | Review tương thích API/runtime/release, xử lý finding Backend và phối hợp kiểm app | Không mặc định Quân là người quyết định cuối nếu nhóm chưa chỉ định |
| Người quyết định release/recovery | Nhận đánh giá, quyết định thực thi/rollback/recovery và chấp nhận giới hạn | PENDING nhóm chỉ định; không tự gán quyền quyết định qua tài liệu |

Tuyến finding: Backend → Quân; DB/schema/quyền → Tú; UI → An; nghiệp vụ/expected → Linh. Tài ghi route/role/viewport (hoặc N/A có lý do), input/fixture/clock, bước tái hiện, expected/actual, SHA/hash và evidence đã lọc secret. Việc chuyển finding cho owner không cho phép tự sửa code của họ hoặc sửa expected từ actual để test pass.

## 6. Evidence, Test Report và ranh giới nghiệm thu — tiêu chí 6

### 6.1. Hồ sơ cần lưu khi có lượt thực thi

Mỗi lượt có ID/output mới, không ghi đè evidence cũ. Lưu người chạy/thời điểm, target alias và topology không nhạy cảm, exact source/tooling/config hashes, artifact checksums/digests, phiên bản runtime/DB, CI run/job references, từng expected/actual và finding/pending. Hồ sơ DB tham chiếu private backup qua mã nhận diện và checksum được phép công bố; không đính kèm dump/config/access/token.

Kết quả phải ghi đúng phạm vi: PASS/FAIL cho case đã thực thi; NOT_RUN/PENDING cho phần chưa chạy/chưa đủ đầu vào; NOT_EVALUATED cho tiêu chí chưa có phép đo hợp lệ. Integrity/hash match không thay functional replay. Review report có sẵn không được nhận thành lượt replay/deploy/restore/load mới của người review.

[Bản rà Test Report](sprint8-test-report-mapping-20261128.md) được soạn riêng ở Bước 4, map 11 AC, ba E2E, SEC-01–08 local và S7-DQ-01 với các cột Expected / Actual / Người chạy / Môi trường / Exact SHA-Hash / Evidence / Kết luận đúng phạm vi. Bản rà vẫn là tổng hợp evidence và các gate PENDING, chưa phải nghiệm thu cuối hoặc lượt replay mới của Tài. Không nhận #51 hoàn tất chỉ vì có hai tài liệu.

### 6.2. Nguồn hiện có và mục chưa đủ đầu vào

| Hạng mục | Nguồn/trạng thái phải giữ khi lập Test Report |
| --- | --- |
| Official API/DB Quân 24/11 | [Report gốc accepted](evidence/sprint7-an-official-ui-20261125/source-handoff/report.json): Backend checkout `7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86`, runtime manifest `f9db96e3eb64b625b72262ab2351ff058fdff88e4f1c65224c43f4ff55af4340`; 298 supplied assertions và 28 SQL là hai nhóm riêng, không phải lượt Tài |
| Replay/API-backed UI An 25/11 | [README An](evidence/sprint7-an-official-ui-20261125/README.md): replay trên Backend `7a27daa`; UI checkout `d4eaca176efdf9169f295a423d22cc713060fbd8`, frontend tree `f67efc022a21bfff9599d0b8c7674ba51254cb5e`; UI 41/41 do An thực hiện. Giữ raw/expected hashes và clocks trong nguồn accepted, không thay bằng hash canonical/candidate cũ |
| Replay độc lập của Tài | **NOT_RUN — optional cho QA Sprint 7.** Theo [trạng thái candidate tại 90099d16](https://github.com/edutrack-lms/edutrack-lms/blob/90099d164388474ffc24ff7072dfcf96d15e4266/docs/sprint8-quan-candidate-status-20261201.md), Quân đảm nhiệm QA Sprint 7 và lượt replay accepted 24/11 của Tài không phải gate bắt buộc để đóng QA Sprint 7. Giữ nguyên NOT_RUN, không tự ghi đã chạy/PASS hoặc lấy replay của An/Quân làm lượt của Tài |
| SEC-01–08 local | [Kết luận bổ sung 22/11 của Quân](sprint7-quan-sec-review-20261113.md): đã chấp nhận mapping trong phạm vi Compose local. Giữ nguồn/từng giới hạn; kiểm delta khi target/domain/secrets thay đổi, không coi là SEC target mới đã PASS |
| UI polish #169 Compose 11/11 và gói closeout/deployment 25/11 | Đã kiểm trực tiếp gói ngoài repo `sprint7-quan-closeout-20261125.zip` (nhận qua Zalo nhóm từ Quân; 62.690 bytes, ZIP SHA-256 `f71fa93bc4200f0df2d39b97b87c24e62c26d86230ac8c47c05d8ed108f75f0c`, `manifest.json` SHA-256 `712f70ce64d181fd11ca29fdb27a305ab5ac33e437459aef26da093e17780e14`, **16/16 entries khớp size & SHA-256**): `docs/sprint7-closeout-20261125.md` (`05e862c869b3a6a1396a4e6dce10b173fbfd224c1968ba889320463790d039b5`), `docs/sprint8-deployment-preparation-20261125.md` (`4c05a5b9f65c6065491f4831d8d5c2c4a7ff89714531b5faf8f879b1758a8192`) và `docs/evidence/sprint7-quan-compose-closeout-20261125/verification.json` (`7a49a1b6477fb37e5dcf472197fd8aede18d2981b6caad60043c7ab0cd4cdb69`, Compose UI 11/11 tại `b521e7f`, fresh Compose build Frontend 82/82 PASS, DB 16 bảng PASS). Các file này chưa nằm trên `main` và Tài không commit hộ file của Quân; [hồ sơ 24/11](evidence/sprint7-quan-closeout-followup-20261124/status.json) vẫn giữ nguồn `newComposeRun=false` |
| #46 / NFR-05 | Campaign freeze lịch sử `b521e7f676bf465a30ca0bcf47df2c0992fd1701` giữ nguyên nguồn. Theo [báo cáo 94b3f412](https://github.com/edutrack-lms/edutrack-lms/blob/94b3f4127e9e34a51236275013eb861c8b98e12f/docs/sprint8-quan-execution-20261201.md), Quân chốt campaign #46 sẽ chạy trên **candidate mới sau merge và qualification lại** (chưa freeze SHA mới); Tú tiếp tục xác minh host/collector. NFR-05 tiếp tục **NOT_EVALUATED** |
| Delta #172 | [Regression local](evidence/sprint8-quan-api-fixes-20261125/README.md): 415/415, coverage 95,49%, checkout `b4000449973a742947cae18c671cbd3214faea00` với `runtimeDirty=true` và hashes file sửa. Theo xác nhận của Quân trên PR #174, **CI #172** có event head `34abe8833899b41adcdc4374d8e50ff270864cb7`, actual checkout cả 4 job `3348bca` (`pull/172/merge`): Run [45637323337](https://github.com/edutrack-lms/edutrack-lms/actions/runs/45637323337) (`test-and-build`, `sprint4-api-tests` success) và Run [45637323674](https://github.com/edutrack-lms/edutrack-lms/actions/runs/45637323674) (`restricted-checkout`, `local-compose` success); giữ tách khỏi local 415/415, do full 40-char checkout SHA và attempt/job IDs chưa trích trực tiếp từ log Actions nên **chưa coi binding chi tiết đã hoàn chỉnh**. Merge `7d67f35ebb909b28de36bac568e6e3e094ba7158` không phải checkout của lượt local |
| Linh: COV-04/11/12; S7-DQ-01 | Đã có raw và xác nhận từ Linh: [tài liệu biên dbf078e0](https://github.com/edutrack-lms/edutrack-lms/blob/dbf078e01606421199c018584f4fd200ca611c26/docs/sprint7-supplementary-ground-truth.md) (PR #175 đã merge, `8a417d1b7d898451ba02af8ca63851498defd830`) và Quân đã chạy Q09 (`94b3f4127e9e34a51236275013eb861c8b98e12f`). Theo [PR #177](https://github.com/edutrack-lms/edutrack-lms/pull/177), **Linh đã xác nhận lại Q09 mới ở head `8dfeb11946d314f7b4dde11b5dc9db76237dd191` (`44/44`, `6 HTTP`)**, đúng phạm vi ca biên, không phải toàn Sprint PASS. S7-DQ-01 vẫn đối chiếu case-level riêng |
| #49 / API-01 / #173 / #176 / NFR-01 | PR #176 (`94b3f4127e9e34a51236275013eb861c8b98e12f`) đã triển khai 2 GET (`lesson_read`, `course_progress`), local Backend 433/433 (coverage 95,76%), 4/4 CI xanh ở merge checkout `4d38f3145b3a28ee6bfe31c10de3aa707c101d7a`. **NFR-01 tiếp tục CHƯA ĐẠT**: 4 read profile P95 202,49–316,99 ms (0 lỗi) không che finding **FAIL probe `500-login`** (2 CPU: 236 HTTP 200 / 264 timeout 30s; theo [PR #177](https://github.com/edutrack-lms/edutrack-lms/pull/177), **tăng lên 4 CPU vẫn FAIL: `478 HTTP 200`, `22 timeout`**, giữ nguyên tiêu chí và bcrypt 12); còn thiếu 53/57 report & peer môi trường |
| #50 và execution #51 | Q01 đã chốt máy demo chính (Mac Quân, Quân vận hành, Docker Compose, không máy dự phòng). Theo [PR #177](https://github.com/edutrack-lms/edutrack-lms/pull/177): backup chỉ lưu trên Mac Quân (chưa USB/ổ ngoài/máy dự phòng); RPO = khôi phục dataset demo đã đóng băng (không PITR/RPO 0); RTO mục tiêu `< 15 phút`; retention chưa chốt (giữ checkpoint, không tự xóa/lập lịch); warm recovery cùng Mac `19,4015 s` (mất Mac/dựng từ đầu là giới hạn phạm vi chưa được chứng minh theo lựa chọn Mac-only, không đặt làm gate ngoài quyết định này); operator có lỗi metadata hậu kỳ và bản sửa chưa chạy lại end-to-end. **#50/#51 chưa nghiệm thu** (chờ peer, operator rerun e2e và kiểm tra đúng target); không chờ cloud; implementation #51 (T02–T06) tách sang PR riêng |

Các trạng thái theo bàn giao ngoài repo được ghi rõ là thông tin đã nhận, chưa thay peer artifact. Chỉ chạy lại phần bị ảnh hưởng khi source/input/target thay đổi; không yêu cầu làm lại UI/official API-DB đã được nhận chỉ để đổi ngày.

### 6.3. Điều kiện chuyển bước và nghiệm thu

Đầu ra hiện tại là một tài liệu thiết kế để review. Review cần kiểm đủ sáu tiêu chí của Quân, các dependency/owner và cách giữ PENDING. Việc hiện thực pipeline, chạy replay, build/publish/deploy và hoàn tất nghiệm thu Test Report cuối kỳ là các bước riêng theo phân công; chưa được thực hiện bởi tài liệu này. Khi có PR, dùng `Refs #51`; chỉ dùng `Closes` hoặc kết luận nghiệm thu khi đủ AC/evidence và review thực tế, không tự đóng Sprint 7 hay #46/#49/#50 theo kết quả thiết kế.
