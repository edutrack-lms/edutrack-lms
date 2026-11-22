## 1. Linked Issue

Refs #14, #15, #16, #47, #48.

## 2. Description of Changes

Sinh viên hiện nhận được lỗi và có thể thử lại khi đăng ký khóa học thất bại. Nếu POST đã thành công hoặc trả 409 nhưng tải detail lỗi, lần thử lại chỉ GET, không đăng ký lần nữa. Guest có CTA đăng nhập và quay lại đúng course; return URL bị giới hạn ở đường dẫn course nội bộ.

Tách các page thành route chunks với loading/error/reload. Bổ sung điều hướng mobile, header/toolbar co giãn và lesson button dùng được bằng bàn phím. Entry JS giảm 746.603 → 346.787 bytes; Catalog cần 119.030 bytes JS gzip theo build manifest. Có hướng dẫn demo và báo cáo cho QA/Tài.

Chuẩn bị candidate C/D theo nguồn #163 đã merge tại b3173bb. C giữ hash fe0447ff…; D có hai lesson required và đúng 10 progress rows, giữ vắng hai row nguồn. Projection đã sẵn sàng kiểm 20 trường API/5 dòng UI progress D. Quân còn phụ trách chốt raw và chạy official API/DB; chưa có official UI PASS mới, không đổi evidence lịch sử.

## 3. Type of Change

- [x] Bug fix
- [x] Frontend performance / usability
- [ ] Breaking change
- [x] Documentation update
- [x] QA tests and candidate input preparation

## 4. Verification & Evidence Checklist

- [ ] Code compiles cleanly without linting warnings.
- [x] Added tests covering new UI behavior and input validation.
- [ ] Unit test coverage maintained above 60% (không đo coverage mới trong lượt này).
- [x] Attached screenshot/report of passing checks below.

- Frontend 82/82; TypeScript/Vite build PASS. Lint 0 errors / 11 warnings; không còn cảnh báo bundle >500 kB.
- Chrome 53/53 trên production build với API synthetic; viewport 360/375/768/1440/1920. Đăng ký từ Dashboard đúng 3 trusted clicks, 1 POST; đã kiểm retry, keyboard, safe login return và route chunk recovery.
- S7 candidate preparation 3/3 offline, 5 học viên active có progress tính từ raw khớp expected. Không mở DB/API hoặc đổi cờ độc lập để nhận official PASS.
- Artifact gzip là phép đo kích thước build, không phải phép đo mạng hoặc hiệu năng API. Browser fixtures không thay official API/DB/UI.

Evidence: `docs/evidence/sprint8-an-ui-polish-20261122/README.md`, `docs/evidence/sprint7-an-merged-cd-20261122/README.md`.

Demo/QA: `docs/sprint8-an-ui-demo-20261122.md`.

## 5. Peer Review Request

Nhờ Quân peer raw C/D, UUID progress candidate và bàn giao official API/DB/view theo cùng raw hash/clock/source. Nhờ Tài review #16 trên môi trường demo/Compose đã chốt và gửi finding theo input/expected/actual/SHA. Giữ Refs và các issue nghiệm thu mở; chưa nhận hoàn tất Sprint 7 hoặc deploy #51.
