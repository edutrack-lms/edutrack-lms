# Sprint 7 — kiểm tra tích hợp Dashboard và Cảnh báo học viên (#14, #15)

Phạm vi A4 của Lê Nguyễn Vạn An. Bộ kiểm tra đi từ trang Dashboard trong Chromium, qua Vite proxy đến bốn GET của Backend và PostgreSQL 14 riêng. Fixture tổng hợp được tạo trong schema ngẫu nhiên từ migrations 001–006; API kết nối bằng role chỉ có quyền SELECT trong schema đó. Expected được ghi trực tiếp từ dữ liệu đầu vào và contract. Đây là fixture kỹ thuật của lượt kiểm UI. Fixture S7-B/C/D chính thức của Linh và nghiệm thu #47 cần lượt đối chiếu riêng.

- UI [PR #153](https://github.com/edutrack-lms/edutrack-lms/pull/153): `cbcf8e45562a505845a7433fa96584d4344aab40`.
- Backend sản phẩm: `0304f480429265034afaf2c07895f4eab33717dd`.
- [Bản bàn giao Quân](https://github.com/edutrack-lms/edutrack-lms/blob/298620c/docs/sprint7-backend-handoff.md): `298620c1568baa685b02550ac8a794923be7d363`. Runner xác minh nội dung Backend xuất từ bản bàn giao và xác minh mã sản phẩm cùng migrations khớp SHA sản phẩm.
- Runner: [tests/sprint7/ui-live.cjs](../../../tests/sprint7/ui-live.cjs). [Log input/expected/actual](checks.json) chỉ ghi đường dẫn đã rút gọn, tham số phân trang/bộ lọc và HTTP status của các request UI; không lưu token hay header xác thực.

## Kết quả 10/11/2026

**28/28 ca tích hợp đạt, 0 fail, 0 skip** trên PostgreSQL 14.24 và Chromium 157.0.8103.38. Bộ test frontend riêng: **76/76 đạt**. Môi trường test không kết nối Neon.

| Ca | Kết quả thực tế |
| --- | --- |
| AN-01–04 | Trình duyệt gọi đủ bốn GET trả 200. Sáu KPI, tiến độ module, phổ điểm, video và quiz khớp fixture. Video có phiên ghi nhận 0 hiện `0 giây`; video không có phiên hiện `Chưa có dữ liệu`. |
| AN-05–07 | 22 học viên: 1 cảnh báo cao, 1 vừa, 20 chưa có cảnh báo. Điểm 49.995 hiển thị 50 nhưng mức cảnh báo cao vẫn được giữ. Ba bảng phân trang đúng; đổi bộ lọc risk về trang 1 và không đổi tổng lớp. |
| AN-08–09 | Khóa trống hiện 0 dòng; phản hồi đến muộn của khóa trước không ghi đè khóa mới. Các biểu đồ hiển thị ở 375/768/1440 px; trang không tràn ngang và các bảng có vùng cuộn riêng. |
| AN-10–11 | Giảng viên khác và học viên không thấy dữ liệu; admin và chủ khóa truy cập được. Tắt flag trả `503 ADVANCED_ANALYTICS_DISABLED`; sáu KPI vẫn hoạt động. Khi chỉ risk lỗi, các panel Analytics vẫn hiển thị. |
| AN-12–13 | Bản ghi `submitted/score=NULL` làm overview, quiz và risk trả `500 INTERNAL_ERROR`; video vẫn 200. Các panel lỗi tải lại được sau khi bỏ bản ghi lỗi và bấm **Thử lại**. |

Ảnh Dashboard: [375 px](dashboard-375.jpg), [768 px](dashboard-768.jpg), [1440 px](dashboard-1440.jpg). Chi tiết: [biểu đồ](analytics-charts.jpg), [risk trên mobile](risk-375.jpg), [bộ lọc cảnh báo cao](risk-filter.jpg).

## Chạy lại

Chuẩn bị Node.js, frontend đã cài dependencies, và PostgreSQL 14 **cục bộ dùng riêng cho test**, lắng nghe trên `127.0.0.1`, với database trống tên `edutrack_s7_an_test`. Đặt `S7_TEST_DATABASE_URL` trong môi trường của terminal (tài khoản test có quyền tạo role/schema và áp dụng migrations). Nếu dùng Chromium/Chrome đã cài, đặt thêm `S7_CHROMIUM_PATH` trỏ đến binary; nếu không, chạy Playwright install Chromium. Dùng checkout có frontend sạch để kết quả gắn được với UI SHA.

Từ thư mục gốc repo, trong PowerShell:

```powershell
$handoff = Join-Path $PWD 'frontend/node_modules/.cache/s7-an-handoff'
New-Item -ItemType Directory -Force $handoff | Out-Null
git -c core.autocrlf=false archive --format=tar -o (Join-Path $handoff 'handoff.tar') 298620c backend migrations
tar -xf (Join-Path $handoff 'handoff.tar') -C $handoff
npm ci --prefix (Join-Path $handoff 'backend') --no-audit --no-fund
npm install --prefix $handoff --no-save --no-package-lock playwright@1.63.0
node tests/sprint7/ui-live.cjs $handoff (Join-Path $handoff 'ui-results')
```

Nếu clone chưa có SHA bàn giao, fetch nhánh `chore/QA-AC-01-sprint7-backend-evidence` và `feature/BE-AI-01-risk-students` từ origin trước khi xuất mã. Giữ #14 và #15 mở cho đến khi đủ expected chính thức, evidence và review theo AC.
