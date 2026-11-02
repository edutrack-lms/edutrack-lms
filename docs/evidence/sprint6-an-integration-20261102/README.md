# An — Dashboard/Player trên Backend head 01a3c63

Lịch sử: evidence và hashes bộ thử trong thư mục này thuộc lượt ban đầu, được An commit tại `cda187bed3792a0cfcf313078ff39e892b38b90f` (#147). Bản siết assertion buffering, lượt chạy lại và tình trạng expected #146 được ghi riêng ở [buffering review 03/11](../sprint6-an-buffering-review-20261103/README.md); không đổi nguồn của bằng chứng cũ.

Lượt kiểm thực chạy ngày **02/11/2026 (UTC+7)**. Mã có AI hỗ trợ triển khai bộ thử và thực thi local; **chưa commit/push, chưa đăng comment/review/Approve lên GitHub**. Không sửa mã sản phẩm trong lượt kiểm này.

## Nguồn đúng head và ranh giới bằng chứng

- Backend/Player/DTO: `01a3c63f35b0c4ca36d8214911a712592a663925`, PR #139.
- Main đã tích hợp: `ce7c895ce19372972ec788378278a04435bf41bb`, gồm #138/#142/#143/#141. Dashboard chính từ #143, không dùng #144.
- CI tham chiếu của Quân: [41231486090](https://github.com/edutrack-lms/edutrack-lms/actions/runs/41231486090), checkout merge ref `d24f2725b9653cd7335db274886cef8050acfb5e`. Hai job success theo PR bàn giao; số 245 Backend/54 Frontend/115 regression là **CI của Quân**, không cộng vào lượt browser local dưới đây.
- Lượt mới chạy trực tiếp **head 01a3c63**, không phải merge ref CI. Harness từ chối sai head hoặc thay đổi tracked trong `frontend/backend/migrations`. Product tree hashes và hash bộ thử ở [verification.json](verification.json).
- Evidence cũ `117d3a2/e82e136` giữ nguyên trong `docs/evidence/sprint6-analytics`; không đổi nhãn nguồn hoặc ghi là đã chạy lại.

## Môi trường và kết quả mới

| Thành phần | Lượt local này |
| --- | --- |
| Node | 22.23.4 |
| PostgreSQL | 14.24, container riêng, SCRAM, chỉ bind loopback 55437 |
| Browser | Chromium 154.0.8037.57, headless |
| Frontend tests | **54/54 PASS, 0 fail/skip**, tổng từ TAP của năm file, gồm Analytics 21 và Watch Session 3 |
| Frontend lint/build | Exit 0; 10 warnings/0 errors; bundle chính vẫn >500 kB |
| Browser/API/DB mới | **9/9 PASS**; 11 bản ghi kết quả do test đầu đối chiếu ba dataset |
| Role | API/browser dùng LOGIN `an_s6_runtime`, không superuser; không dùng owner/operator connection cho API |
| Product changes | Không có finding cần sửa UI/Player hoặc Backend trong phạm vi ca đã chạy |

Log: [browser-checks.txt](browser-checks.txt), [frontend-checks.txt](frontend-checks.txt), [frontend-unit.txt](frontend-unit.txt), [frontend-unit-summary.json](frontend-unit-summary.json). Dữ liệu đối chiếu: [results.json](results.json), [watch-requests.json](watch-requests.json), [role-preflight.json](role-preflight.json). File request chỉ giữ method/path/numeric samples và response; không ghi headers/JWT/password/DB URL.

Owner chỉ bootstrap schema/fixture/quyền trên DB riêng. Preflight role-aware PASS và query qua pool runtime xác nhận `current_user=an_s6_runtime`, `rolsuper=false`. Các assertion DB dùng cùng runtime LOGIN để đọc. Operator có UPDATE(id) theo policy đã chốt, nhưng không được đưa vào API/browser. Đây không thay review DB/quyền độc lập của Tú hoặc nghiệm thu rollout.

## Phần kỹ thuật dùng seed — tách khỏi telemetry thực

| Ca | Expected / kiểm chứng |
| --- | --- |
| Technical cold-start của Tú | 0 học viên/0 cặp; average/pass/completion/watch null; UI hiện Chưa có dữ liệu và Empty |
| Technical in-progress của Tú | 2 học viên; completion 0%; average/pass/watch null |
| Technical benchmark của Tú | 3 học viên, 4 cặp; average 87.5, pass 75%, completion 33.33%, watch 40 giây **seed** |
| Dataset QA bổ sung 23 học viên | completion 4.35%, watch 0 seed; trang 2 có 3 người. Lọc tên, page 1/2 và API page 99 limit=1 giữ cùng sáu headline |
| Dataset QA kết quả bằng 0 | 1 học viên/1 cặp; average 0/100, pass 0%, completion 0%, watch 0 giây; không biến 0 thành null |
| Khung series | Phổ điểm/module vẫn Chưa có dữ liệu/chờ cấu hình; không tạo bins hoặc series từ items |
| Loading/Error/Retry | Delay trước response API thật để quan sát skeleton; cố ý trả một lỗi gateway 503 trong harness, UI hiện Error và retry về API thật. Đây là fault injection có ghi nhãn, không phải lỗi Backend tự phát |
| Catalog trống | Instructor test không sở hữu khóa published nhận đúng trạng thái chưa có khóa |

Ba technical fixtures là của #142; dataset 23 học viên/kết quả 0 là seed QA bổ sung của An. **Không bộ nào được gọi là expected chính thức #42.** Field vắng được kiểm trong unit tests; API #139 mới trả đủ các field nullable nên không giả DTO thiếu field trong lượt API này.

Ảnh: [cold-start](dashboard-cold-start.png), [in-progress](dashboard-in-progress.png), [benchmark seed](dashboard-benchmark.png), [page 2](dashboard-page-2.png), [known zero](dashboard-known-zero.png), [network error được inject](dashboard-network-error.png).

## Player telemetry thực trên DB riêng

Browser phát **file H.264 MP4 120 giây được FFmpeg tạo**, có faststart và HTTP Range qua server loopback. Không dispatch `playing/pause/waiting/seeking` giả, không giả clock, không mock transport Watch API hoặc tự ghi counter vào các course playback. Event được ghi và assertion `isTrusted=true`. Video này là media test được phát/giải mã thực, không phải CDN production hoặc hoạt động học viên thật.

Sáu phiên mới được tạo qua HTTP (năm course riêng; ca đổi bài có hai phiên). `watch-requests.json` ghi **26 request Watch: 6 POST và 20 PUT**, có một phản hồi PUT bị cố ý làm mất **sau khi API đã ghi DB thành công**.

| Ca | Đối chiếu request/DB/native event |
| --- | --- |
| Playing/pause | API ban đầu watch null; POST/PUT từ Player tạo số đo thật. Pause không làm counter tăng trong khoảng chờ; Dashboard sau activity khớp counter DB |
| Seek/rate | Native seek tới 75 giây không cộng thêm 75 vào counter. Phát 2x và 0.5x vẫn tính elapsed playing, không nhân playbackRate hoặc lấy delta currentTime |
| Buffering | Server dừng cấp byte sau phần đầu file, browser sinh native waiting. DB counter giữ nguyên khi buffering; cấp byte trở lại sinh playing và counter tăng tiếp |
| Retry sau commit | Mất response PUT sau service/transaction thật đã lưu. Browser offline/online thực để kích retry; cùng sessionId/cumulative counter, DB giữ MAX và không đếm đôi |
| Đổi bài | Bài cũ flush ended best effort; bài mới dùng session/lesson đúng. Sau hơn một heartbeat, counter bài cũ giữ nguyên; phiên mới ghi đúng bài mới |

Giá trị từng pha, thời điểm và event native nằm trong `results.json`; request tương ứng trong `watch-requests.json`. Ảnh: [Player pause](player-playing-paused.png), [Dashboard từ telemetry mới](dashboard-real-telemetry.png), [seek/rate](player-seek-rate.png), [buffering](player-buffering.png).

Không tuyên bố exactly-once delivery, durable offline outbox hoặc phục hồi được đuôi dữ liệu khi đóng browser. Các giới hạn best-effort trong contract #139 giữ nguyên. Không diễn giải lại Progress/resume/completion Sprint 5 hoặc suy Watch Time từ vị trí tua.

## Cách tái tạo

Bộ thử opt-in nằm tại `tests/sprint6/integrated`, độc lập suite fixture cũ và regression `tests/e2e`. Cần Git, Node 22, PostgreSQL 14/Docker, FFmpeg có libx264 và Chromium/Playwright. Không cần credential Neon.

1. Lấy đúng product head vào một checkout/worktree có `frontend/backend/migrations` sạch:

```bash
git fetch origin
git worktree add --detach /workspace/an-product-01a3c63 01a3c63f35b0c4ca36d8214911a712592a663925
npm --prefix /workspace/an-product-01a3c63/backend ci
npm --prefix /workspace/an-product-01a3c63/frontend ci
VITE_API_URL=/api/v1 npm --prefix /workspace/an-product-01a3c63/frontend run build
npm --prefix tests ci
```

Đường dẫn trên là ví dụ cloud/Linux. Trên Windows thay bằng thư mục local thật và dùng cú pháp biến môi trường PowerShell. `S6_PRODUCT_PATH` trỏ tới checkout product này, còn script/evidence có thể nằm trên nhánh bàn giao riêng từ main. Nếu chạy trực tiếp trong đúng head 01a3c63 đã có bộ thử, có thể bỏ biến này.

2. Chuẩn bị file private ngoài repo và video thực (thư mục mới; script không ghi đè credential):

```bash
node tests/sprint6/integrated/prepare-local.cjs /tmp/an-s6-private
```

3. Tạo **container test riêng mới**. Không dùng connection của môi trường cloud hoặc Neon:

```bash
docker run -d --name an-s6-local-probe \
  -p 127.0.0.1:55437:5432 \
  --env-file /tmp/an-s6-private/postgres.env postgres:14
```

Đợi PostgreSQL ready trước khi chạy. Trong managed cloud dùng daemon/proxy/CA theo skill cloud runtime; không đổi route hoặc dùng host networking. Owner chỉ dùng bootstrap DB/schema test mới, không áp các bước này lên DB đã có dữ liệu chung.

4. Từ thư mục tests của nhánh chứa bộ thử:

```bash
S6_PRODUCT_PATH=/workspace/an-product-01a3c63 \
S6_PRIVATE_DIR=/tmp/an-s6-private \
S6_MEDIA_FILE=/tmp/an-s6-private/tracking.mp4 \
S6_CHROMIUM_EXECUTABLE=/usr/bin/chromium \
node node_modules/playwright/cli.js test --config=sprint6/integrated/playwright.config.js
```

Biến executable có thể bỏ nếu Playwright Chromium đã được cài. Harness từ chối target ngoài loopback/database test/port cố định, ghi đè DATABASE_URL bên trong process API trước import config, tạo schema riêng mỗi lần, cấp quyền hạn chế và không ghi secret ra stdout. Session tạm mode 0600 được xóa khi server dừng. Thư mục private/media không được add vào Git; bảo vệ bằng ACL tương ứng trên Windows. Sau lượt kiểm, dừng container test của mình và xử lý file private theo quy trình local.

5. Lint/build dùng scripts frontend. Lượt này còn chạy từng file test bằng Node 22 để thu số ca TAP rõ ràng; tổng 54 từ năm file ghi ở `frontend-unit-summary.json`. `--test-isolation=none` không dùng được trên Node 22; không dùng flag này trong hướng dẫn Node 22.

## Phần còn PENDING và bàn giao

- Expected chính thức ba bộ của Linh #42: issue còn mở, chưa có comment bàn giao tại lượt kiểm; không tự nâng technical expected thành nghiệm thu nghiệp vụ.
- QA độc lập của Tài và đối chiếu toàn bộ API/DB/Snapshot/UI; Snapshot sau activity/current-state/frozen thuộc ma trận phối hợp, chưa được chạy thay Tài trong lượt này.
- Review/Approve #139 bởi thành viên nhóm sau khi các mục bắt buộc đạt; PR vẫn Draft ở lúc đối chiếu. Chưa tự Approve/merge hoặc đóng #13/#40/#42.
- CDN/storage production, workload thực, load/p95 và rollout migration/grants/seed lên Neon chung chưa thực hiện. Video local native không được gọi là test CDN production.
- Source SHA/ảnh/log mới chỉ ghi cho 01a3c63; evidence cũ của #143 giữ nguyên. 115 regression/245 Backend từ CI Quân không thay 9 case mới, và không cộng số ca giữa các lượt.

Không có finding UI/Player cần sửa sản phẩm được chứng minh trong phạm vi đã chạy. Nhánh bàn giao chỉ thêm harness và evidence; An tự review, commit/push/tạo PR. Tin nháp Quân/Tài được soạn để An tự gửi.
