@Quân @Tài, An bàn giao phần chuẩn bị theo A01–A07 ngày01/12:

**Đã có**
- A01: Compose test mới riêng trên PC/WSL An, application đúng candidate `94b3f4127e9e34a51236275013eb861c8b98e12f`; fixture course/video ready/quiz published, roles thật qua login/me, có student fresh chưa enroll và media hash/Range đạt.
- A02/A03: enroll từ Dashboard đúng3click ở360/375/768/1440/1920, guest return đúng course; real POST201/409 rồi abort một GET cho thấy retry chỉ GET. Không phát hiện product finding nên không sửa app không cần thiết.
- Precheck local cho A04/A05: **38/38 nhóm đạt**, gồm3flow E2E kỹ thuật mới, video play/pause/resume, quiz60%/progress/Analytics, reveal boundary, failed-retake sticky completion, ownership/flag-off và instructor/admin responsive.
- 49 file Backend trong image +6migrations khớp candidate, health3services đạt. Không replay accepted A/B/C/D, không chạy NFR/load hoặc tác động dataset Mac/Neon.

**Còn thiếu**
- Đây là **local precheck tại máy An**, chưa phải Mac target execution hoặc Q08/T07 release acceptance. A04/A05 cần source/artifact freeze và actual Mac; A07 cần final smoke/bàn giao theo Q11/T11/Q12.
- Theo cập nhật mới: chỉ Mac Quân, không máy dự phòng; backup Mac-only/RPO frozen dataset/RTO≤15phút giữ đúng quyết định. Không nhận local/health/38checks thành toàn Sprint/11AC/NFR PASS.
- Attempt1 lỗi locator runner được giữ riêng; attempt2 mới38/38 đầy đủ. Không có product finding trong phạm vi này, A06 chờ delta phát sinh trên target.

**SHA/evidence**
- Application Frontend/Backend `94b3f4127e9e34a51236275013eb861c8b98e12f`; base chứa runner `d8efaa3b6f54708bdd854228037f826182667cd9`, không dùng base làm applicationSHA.
- Evidence: `docs/evidence/sprint8-an-demo-20261201/README.md`, `checks.json`, `image-source-binding.json`, `assignment-source.json`, ảnh và verification. Checklist Mac/rehearsal: `docs/sprint8-an-demo-checklist-20261201.md`.
- Head bàn giao/link PR/CI: bổ sung sau An tự commit/push. Password/token/config nằm private, không gửi vào nhóm.

**Bước tiếp theo**
- Nhờ Quân/Tài peer phần An và bàn giao Q08/T07 source/digest/origin/fixture Mac. An phối hợp chạy đúng checklist trên Mac, chỉ kiểm lại phần đổi nếu candidate/config thay đổi. Giữ Refs #16 #47 #51.
