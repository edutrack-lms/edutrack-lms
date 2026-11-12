# Sprint 7 — kiểm tra UI sau khi tích hợp main

Lê Nguyễn Vạn An · 12/11/2026 · main `59a203cc1a3a6df8747b2493b6a577bf0540bd15`.

Mốc Quân bàn giao là `d5af764dcf32aa96a1b00d77876be1e41d956d12`. Sau khi #157 vào main, tôi chạy lại frontend từ `59a203c` trên Windows với PostgreSQL 14.24 cục bộ. Backend chạy từ bản xuất bàn giao `298620c1568baa685b02550ac8a794923be7d363`. Đã đối chiếu Git và xác nhận toàn bộ mã backend sản phẩm và migrations 001–006 khớp cả main `59a203c` và Backend SHA `0304f480429265034afaf2c07895f4eab33717dd`. Dashboard và Player dùng hai database test mới.

- **Dashboard API thật · 28/28 đạt.** Bốn API và số liệu hiển thị khớp dữ liệu kiểm thử kỹ thuật. Đã kiểm responsive 375/768/1440 px, trạng thái rỗng, lỗi và thử lại, phân quyền, lọc và phân trang, đổi khóa khi phản hồi cũ đến muộn. [Input, expected và actual](checks.json)
- **Player E2E · 13/13 đạt.** File MP4 mẫu trong repo được phục vụ bằng fixture HTTP Range. Đã kiểm mở lại đúng vị trí, trạng thái video đang xử lý, phát và tạm dừng, lưu và thử lại tiến độ, cùng ngưỡng hoàn thành 90%. [Kết quả từng ca](player.json)
- **Frontend · 76/76 đạt.** Bộ test component xác nhận cả bốn panel hiện trạng thái đang tải trong lúc chờ phản hồi, và kiểm chuyển từ loading sang dữ liệu, lỗi hoặc trạng thái rỗng.
- **Build · đạt.** TypeScript và Vite build thành công. Vite vẫn báo chunk JavaScript lớn hơn 500 kB.

Ảnh Dashboard [375 px](dashboard-375.jpg), [768 px](dashboard-768.jpg) và [1440 px](dashboard-1440.jpg). Chi tiết [biểu đồ](analytics-charts.jpg), [risk trên mobile](risk-375.jpg) và [bộ lọc cảnh báo](risk-filter.jpg).

Kết quả ngày 10/11 ghi UI `cbcf8e4` và backend `0304f48`. Giữ bộ đó làm bằng chứng của lần chạy tương ứng. [Bằng chứng 10/11](../sprint7-an-live-20261110/README.md)

CI liên quan chạy theo pull request. Lượt trên `59a203c` ở đây là kiểm thử cục bộ. [CI #153](https://github.com/edutrack-lms/edutrack-lms/pull/153/checks) · [CI #157](https://github.com/edutrack-lms/edutrack-lms/pull/157/checks)

## Tái tạo

Dùng checkout sạch tại `59a203cc1a3a6df8747b2493b6a577bf0540bd15` với Node.js, PostgreSQL 14 trên loopback và Chromium. Cài dependencies bằng lockfile của từng thư mục. Dùng database test riêng cho mỗi suite.

```powershell
git rev-parse HEAD
git diff --exit-code 0304f48 HEAD -- backend migrations ':(exclude)backend/tests'
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
```

Với Dashboard, tạo database `edutrack_s7_an_test` trên `127.0.0.1`, đặt `S7_TEST_DATABASE_URL`, xuất mã bàn giao `298620c` và cài dependencies như [hướng dẫn runner](../sprint7-an-live-20261110/README.md#chạy-lại). Khi chạy `node tests/sprint7/ui-live.cjs`, truyền thư mục kết quả mới để lưu riêng từng lượt.

Với Player, chuẩn bị database test mới trên loopback và áp dụng migrations 001–006. Đặt `DATABASE_URL` trỏ đến database test cùng hai biến `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET` dùng riêng cho test. Lượt này dùng Chrome cài sẵn và Vite proxy cùng origin trên cổng tạm. Có thể tái tạo cùng bộ ca bằng config Playwright sẵn có của repo với cổng 3000 và 5173 còn trống:

```powershell
npm --prefix backend ci
npm --prefix tests ci
$env:VIDEO_FIXTURE_PATH = (Resolve-Path 'tests/fixtures/lesson-120s.mp4').Path
$env:DATABASE_TRANSPORT = 'tcp'
$env:PORT = '3000'
$env:API_BASE_URL = 'http://localhost:3000'
$env:FE_BASE_URL = 'http://localhost:5173'
$env:VITE_API_URL = 'http://localhost:3000/api/v1'
Push-Location tests
npx --no-install playwright install chromium
npx --no-install playwright test e2e/player/player.e2e.spec.js --reporter=line
Pop-Location
```

## Còn chờ

Đối chiếu với dữ liệu và kết quả kỳ vọng chính thức do Linh bàn giao. Số liệu trong lượt này dùng fixture kỹ thuật của bộ test.
