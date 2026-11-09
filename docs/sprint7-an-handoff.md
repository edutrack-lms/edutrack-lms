# Sprint 7 — bàn giao frontend của Lê Nguyễn Vạn An

Ngày: 09/11/2026 (Asia/Bangkok). Refs #14, #15. Chưa đủ điều kiện Closes.

## Nguồn và baseline

- Phân công: `sprint7-execution-plan.md` và `sprint7-contract.md` do người dùng cung cấp, bản 08/11/2026. Đối chiếu DTO mẫu ở `origin/chore/sprint7-contract:docs/examples/sprint7-responses.json`.
- Baseline checkout: `0c2184e82ea6cb0cfa4b6a7a2b68dd1ab5479185` (`origin/main`, sau #149/#150); đã chứa baseline sau #148 mà contract yêu cầu.
- Nhánh làm việc: `feature/FE-ANALYTICS-02-dashboard`. Các thay đổi frontend hiện chưa commit; SHA baseline không phải SHA của UI đã sửa.
- Không commit/push, mở PR, đăng comment, cập nhật issue/Project, triển khai hoặc ghi DB trong phiên này.

## Phần việc của An

| Mốc | Phạm vi | Trạng thái local |
|---|---|---|
| A0 / D0 | Client/types cho bốn GET, mock ghi nguồn, test IDs | Đã triển khai; client sản phẩm gọi API thật, không fallback sang mock |
| A1 / D1 / #14 | Module completion, histogram từ server; giữ sáu KPI S6 | Đã triển khai và kiểm thử bằng mock |
| A2 / D2 / #14 | Video/quiz, position bins, proxy disclaimer, phân trang | Đã triển khai và kiểm thử bằng mock |
| A3 / D3 / #15 | Cảnh báo học viên, bốn filter, summary, reason tiếng Việt, null/error/503 | Đã triển khai và kiểm thử bằng mock |
| A4 / D4–5 | Browser với API thật/DB riêng và official S7-B/C/D; ownership/RBAC | **PENDING**; mới có browser mock ở ba widths |

Không đánh dấu #14/#15 Done hoặc toàn Sprint 7 PASS từ kết quả này. Backend #43/#44, security #45, load #46, QA tổng #47 và expected/glossary #48 thuộc người khác theo phân công.

## Thay đổi

- `frontend/src/types/advancedAnalytics.ts`: bốn DTO, nullable metrics, bins, risk enums/reasons.
- `frontend/src/lib/advancedAnalytics.ts`: client sử dụng axios/auth có sẵn; page/limit/riskLevel đúng contract; thông báo lỗi không lộ payload server.
- `frontend/src/hooks/useAdvancedResource.ts`: mỗi panel có vòng request riêng; AbortController và guard bỏ phản hồi stale; loader/page/filter/retry không lẫn dữ liệu.
- `frontend/src/components/analytics/`: Chart.js module/histogram/position, bảng video/quiz/risk, bảng số liệu thay thế canvas, cuộn ngang trong bảng, boundary chứa lỗi render từng panel.
- `InstructorDashboard.tsx`: gắn phần nâng cao ngoài nhánh loading/error/pagination của Analytics cơ bản. Trang instructor/admin dùng route guard sẵn có; không thay backend authorization.
- `AnalyticsOverview.tsx`: bỏ hai khung placeholder S6 đã được thay bằng biểu đồ thật từ endpoint mới; giữ nguyên sáu KPI, progress chart theo trang và công thức S6.
- Mock/test đặt trong `frontend/src/tests/`; không import mock vào entry sản phẩm. `sprint7-preview.html` chỉ là entry Vite dev, không có trong `dist` khi build mặc định.
- Không sửa VideoPlayer, quiz grading, API backend, schema/migration, OpenAPI hoặc contract của nhóm.

## Kiểm tra đã thực hiện

Xem [evidence/README](evidence/sprint7-an-20261109/README.md) và [checks.json](evidence/sprint7-an-20261109/checks.json).

- Unit/component React/JSDOM: 74 PASS, 0 FAIL, 0 SKIP, gồm 21 test mới Sprint 7. Bỏ một test S6 yêu cầu hai placeholder vì tính năng đó đã được thay thế; hai test suite S5/S6 mock component mới để giữ phạm vi regression. Test tích hợp mới render dashboard và các panel thật.
- TypeScript + Vite production build: PASS.
- Oxlint: exit 0, chỉ warnings; không nhận toàn repo sạch warning. Warning Fast Refresh ở preview entry và warnings có sẵn ở UI/pages; Vite cũng cảnh báo bundle >500 kB.
- Browser mock: 7 ca PASS: ba kích thước 1440/768/375, filter HIGH_RISK giữ summary, video500 giữ KPI/risk, risk503 giữ video, empty có bins0/null đúng. Console không ghi error trong lượt kiểm này.
- `git diff --check`: PASS.

Các test HTTP401/403 là mô phỏng lỗi ở frontend, **không phải bằng chứng backend RBAC**. Các số mock là DTO synthetic phục vụ hiển thị riêng từng panel, không phải dataset DB thống nhất hay expected độc lập của Linh.

## Chạy lại local

```powershell
Set-Location D:\my_webside\edutrack-lms\frontend
npm ci
npm run build
npm run lint
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Mở `http://127.0.0.1:5174/sprint7-preview.html` để xem **mock** và chọn Bình thường/Rỗng/Video lỗi500/Risk tắt503. Adapter chỉ trả dữ liệu trong bộ nhớ; không gửi request vào DB hoặc backend. Trang sản phẩm `/instructor/dashboard` và `/admin/dashboard` vẫn gọi API cấu hình qua `VITE_API_URL` như trước.

## Việc cần làm tiếp để nghiệm thu A4

1. Quân bàn giao #43/#44 và revision tích hợp; Linh bàn giao raw fixtures/expected chính thức S7-B/C/D. Không tự viết lại backend hoặc tự coi mock là expected chính thức.
2. Chạy frontend/backend trên DB riêng, ghi UI SHA sau commit, backend SHA, migration revision thực tế, fixture source, command và thời điểm.
3. Kiểm tra 1440/768/375 với API thật; đổi khóa nhanh, phân trang riêng từng bảng, filter risk và summary, lỗi từng panel, module0/no-submission/null0, seek/open-session disclaimer, biên 49.995 và 7 ngày theo DTO server.
4. Dùng hai instructor khác ownership, student và admin kiểm tra route/API; moduleoff503 phải giữ core LMS/KPI. Redact tokens, credentials và dữ liệu người dùng thật khỏi evidence.
5. Ghi pass/fail/skip theo từng ca; chỉ chạy lại player nếu thay đổi tích hợp ảnh hưởng player. Giữ provenance evidence S6.
6. Nhờ Quân review DTO/error integration và Linh review nhãn/ý nghĩa/expected; cần Approve chính thức từ thành viên khác và CI phù hợp trước merge theo CONTRIBUTING.

## Lệnh tự commit / push

Chỉ chạy sau khi xem diff. Đây là gói frontend A0–A3, không phải PR đóng toàn Sprint 7.

```powershell
Set-Location D:\my_webside\edutrack-lms
git branch --show-current
git diff --check
git diff --stat
git status --short
git add -- frontend/src/components/analytics frontend/src/hooks/useAdvancedResource.ts frontend/src/lib/advancedAnalytics.ts frontend/src/types/advancedAnalytics.ts frontend/src/pages/instructor/InstructorDashboard.tsx frontend/src/tests/advanced-analytics.test.js frontend/src/tests/fixtures/sprint7.ts frontend/src/tests/sprint7-preview.tsx frontend/src/tests/instructor-analytics.test.js frontend/src/tests/quiz-engine-ui.test.js frontend/sprint7-preview.html docs/sprint7-an-handoff.md docs/evidence/sprint7-an-20261109
git diff --cached --stat
git diff --cached
git commit -m "feat(frontend): add Sprint 7 analytics and risk UI" -m "Refs #14, #15; live API integration evidence pending"
git push -u origin feature/FE-ANALYTICS-02-dashboard
```

PR đề xuất: `feat(frontend): Sprint 7 advanced analytics and risk UI`. Mô tả gồm phạm vi A0–A3, kết quả local và A4 còn pending; dùng `Refs #14, #15`, chưa dùng `Closes`.
