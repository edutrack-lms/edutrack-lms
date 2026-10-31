# Evidence UI — Sprint 6 / #13

Evidence cập nhật ngày **31/10/2026 (UTC+7)**. Nguồn code và SHA của lượt chạy ghi trong [verification.json](verification.json). Không dùng Neon chung; không chạy lại evidence Sprint 5.

Ảnh ở thư mục gốc từ production preview với **fixture intercept trong Playwright**, không phải dữ liệu API thật. Banner vàng phân biệt fixture. Suite không backend/DB; runtime ứng dụng không có mock.

| Ảnh | Trạng thái |
| --- | --- |
| [normal-1440.png](normal-1440.png) | Desktop 1440 px, metrics toàn khóa, chart trang, bảng, null và 0 ở học viên |
| [normal-768.png](normal-768.png) | Tablet 768 px |
| [normal-375.png](normal-375.png) | Mobile 375 px; bảng học viên cuộn riêng |
| [empty.png](empty.png) | Khóa chưa có học viên, số đếm 0, metrics null |
| [no-courses.png](no-courses.png) | Chưa có khóa đã xuất bản |
| [loading.png](loading.png) | Skeleton đang tải analytics |
| [course-error.png](course-error.png) | Lỗi danh sách khóa, có retry |
| [analytics-error.png](analytics-error.png) | Lỗi analytics, có retry |

Log: [frontend-checks.txt](frontend-checks.txt), [analytics-unit.txt](analytics-unit.txt), [frontend-unit.txt](frontend-unit.txt), [browser-checks.txt](browser-checks.txt), [live-api/checks.txt](live-api/checks.txt). Nguồn/công thức và selector QA: [sprint6-analytics.md](../../sprint6-analytics.md).

Tái tạo: build frontend rồi chạy `cd tests && npx playwright test --config=sprint6/playwright.config.js` (Firefox đã cài). Cấu hình này chỉ khởi động frontend preview tại cổng 5186; không dùng cấu hình E2E có backend/DB của repo.

## API thật trên PostgreSQL test riêng

Ảnh banner xanh ở [live-api](live-api): [cold-start](live-api/cold-start.png), [in-progress](live-api/in-progress.png), [benchmark](live-api/benchmark.png), [counter 0](live-api/zero-watch-time.png). [comparison.json](live-api/comparison.json) ghi expected và kết quả đối chiếu sáu KPI. Backend #139 `f09ac197f65baf22d2a8364ae4c596b260e23e37`; migration và technical fixture #142 `c55d9f8a59df6778c98d48553fedd3bf8339e920`.

Lượt này gọi router/service/SQL thật, không intercept API. Harness tạo schema riêng mỗi lần trên PostgreSQL 14 Docker local, apply migration 001–006, seed technical fixture của Tú và cấp JWT trong bộ nhớ cho synthetic owner (không kiểm thử màn hình login). Từ chối DB không phải loopback hoặc không đúng tên `an_sprint6_test`, không đọc DATABASE_URL kế thừa để chọn DB. Session file chỉ lưu tạm quyền 0600, xóa khi server dừng; không đưa JWT/password/connection string vào evidence.

Ba technical dataset: cold-start 0 học viên → 4 KPI nullable; in-progress 2 học viên → completion 0%, watch null; benchmark 3 học viên, 4 cặp → average 87.5, pass 75%, completion 33.33%, watch 40 giây. API trang 1/2/99 với limit=1 giữ headline; UI đối chiếu giá trị API khi đổi khóa/lọc tên. Ca riêng đổi counter instrumented về 0 trong schema test và xác nhận `0 giây`.

**Không thay thế** expected chính thức #42, QA độc lập, tracking Player/video thực, CI tích hợp Backend/DB hoặc kiểm quyền production. Watch counters là synthetic seed; #139 vẫn Draft và #142 chưa merge main. Worktree tích hợp chỉ phục vụ test, không đưa dependencies vào PR FE.

Tái tạo với các commit dependency đã fetch:

```bash
git worktree add --detach /workspace/an-s6-integration f09ac197f65baf22d2a8364ae4c596b260e23e37
git show c55d9f8a59df6778c98d48553fedd3bf8339e920:migrations/006_analytics_foundation.sql > /workspace/an-s6-integration/migrations/006_analytics_foundation.sql
mkdir -p /workspace/an-s6-integration/backend/scripts/lib
git show c55d9f8a59df6778c98d48553fedd3bf8339e920:backend/scripts/lib/sprint6-db-fixture.js > /workspace/an-s6-integration/backend/scripts/lib/sprint6-db-fixture.js
# Cài dependencies backend trong worktree hoặc symlink node_modules đã cài từ repo.
cd frontend
VITE_API_URL=/api/v1 npm run build
cd ../tests
# S6_TEST_DATABASE_URL: cấu hình riêng tới PostgreSQL loopback, DB an_sprint6_test.
# Không dùng DATABASE_URL của môi trường hoặc đưa giá trị bí mật vào log.
S6_BACKEND_PATH=/workspace/an-s6-integration/backend \
S6_SESSION_FILE=/tmp/an-s6-session.json \
npx playwright test --config=sprint6/live/playwright.config.js
```

Môi trường cloud lượt này dùng Firefox với `PLAYWRIGHT_BROWSERS_PATH=/workspace/.cache/ms-playwright`, `MOZ_DISABLE_CONTENT_SANDBOX=1`, `XDG_CONFIG_HOME=/workspace/.cache/sprint6-browser/config`, `XDG_CACHE_HOME=/workspace/.cache/sprint6-browser/cache`. Đây là cấu hình test runner, không đổi runtime sản phẩm.
