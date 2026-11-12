# Sprint 7 — An frontend, synthetic UI evidence

- Ngày: 09/11/2026, Asia/Bangkok.
- Thực hiện: Codex trong phiên làm việc của Lê Nguyễn Vạn An; chưa có peer review/Approve.
- UI base SHA: `0c2184e82ea6cb0cfa4b6a7a2b68dd1ab5479185` + working tree chưa commit. `source-hashes.json` định danh chính xác các file frontend của lần kiểm.
- Backend SHA: **N/A — không chạy backend trong browser verification**.
- Migration revision/DB: **N/A — không kết nối DB**.
- Source: `frontend/src/tests/fixtures/sprint7.ts` theo contract 08/11/2026; synthetic DTOs, không phải official S7-B/C/D của Linh.
- Runtime: Windows, Node/npm hiện có; Vite dev ở loopback port5174, browser IAB. Không có credential/token thật trong fixture hoặc ảnh.

## Kết quả

`checks.json` ghi các kiểm tra và trạng thái. `frontend-build.txt` chứa prebuild tests + TypeScript/Vite. `frontend-lint.txt` ghi warnings hiện có, không có lint error.

| Ca browser | Actual | Status |
|---|---|---|
| MOCK-1440 | viewport1440, document scrollWidth1425; không tràn ngang trang | PASS |
| MOCK-768 | viewport768, document scrollWidth753; bảng có vùng cuộn riêng | PASS |
| MOCK-375 | viewport375, document scrollWidth360; bảng có vùng cuộn riêng | PASS |
| MOCK-RISK-FILTER | HIGH_RISK còn một row A; summary trước/sau giống nhau | PASS |
| MOCK-VIDEO-500 | Lỗi/thử lại riêng; KPI và risk vẫn hiện | PASS |
| MOCK-RISK-503 | Hiện thông báo module tắt; bảng video vẫn hiện | PASS |
| MOCK-EMPTY | Năm bins điểm đều0; no-submission, no-module/video/quiz/cohort rõ ràng | PASS |

Khoảng15px giữa innerWidth và documentWidth là scrollbar trình duyệt. Đây chỉ là kiểm tra mock của component dashboard; chưa xác minh layout shell/auth và dữ liệu thật trên integrated head.

Ảnh full-page: `mock-desktop-1440.jpg`, `mock-tablet-768.jpg`, `mock-mobile-375.jpg`, `mock-risk-disabled.jpg`. `mock-overview.jpg` là ảnh viewport ở kích thước mặc định sau khi reset viewport override.

## Chưa chạy

- LIVE-S7-B/C/D: PENDING backend/official fixtures, không có actual DB/API.
- LIVE-RBAC: PENDING instructor chéo khóa/student/admin trên API thật.
- LIVE-RESPONSIVE: PENDING ba widths trên integrated head/API thật.
- Không tuyên bố security/load, coverage business logic toàn hệ thống, #47 hoặc Sprint 7 DoD đã đạt.

Trước khi chụp ảnh thành công, preview trong sandbox timeout; chạy Vite local ngoài sandbox theo quyền đã cấp khắc phục, HTTP200 và UI được kiểm tra sau đó. Không dùng lần timeout làm evidence PASS.
