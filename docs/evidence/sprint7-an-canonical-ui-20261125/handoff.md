@Quân @Tài @Linh, An bàn giao đối chiếu UI bộ canonical #168 trên DB test riêng ngày 25/11:

**Đã có**
- Dùng nguyên bytes AB/C/D trong ZIP #168; 30 file khớp delivery manifest, 11 blob nguồn khớp Git. Giữ nguyên candidate và evidence lịch sử, không sinh bộ UUID mới.
- Replay local mới: 298/298 assertions API/DB và 28/28 kiểm SQL đạt. Browser gọi API read-only thật: 41/41 nhóm kiểm đạt (32 số liệu + 9 responsive), 0 fail/skip; C đã theo mapping/timestamps canonical, D đủ 20 trường API và 5 dòng progress UI.
- 3 view đều chặn mutation 405; inventory 16 bảng/view không đổi. Frontend 82/82, build đạt; lint 0 errors / 11 warnings hiện hữu.

**Còn thiếu**
- Đây là lượt local đối chiếu trên view, chưa phải lượt official/Compose mới. Giữ `officialPass=0`, Pending quy trình official API/DB và nghiệm thu cuối; C chưa kiểm grading từ selected options. Giữ Refs #14 #15 #47 #48.
- Đã dẫn comment Linh nhận transcription AB/C/D riêng; không sửa các trường Pending trong manifest/expected snapshot.

**SHA và evidence**
- UI: `5b4198a81bb556893ad02cfa7d78a45df03208de`; Backend/QA runtime: `7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86`; nguồn expected: `b3173bbb8a45d72801d581851742b26e8f87049e`.
- Clock AB/C `2026-11-18T14:00:00.000Z`, D `2026-11-18T12:00:00.000Z`; full raw/expected hash trong `canonical-inputs.json`.
- Evidence: `docs/evidence/sprint7-an-canonical-ui-20261125/` gồm expected/actual, ảnh, report, receipt hash và lệnh tái tạo trong README. Hồ sơ công bố không chứa URI/token/access file.
- Head bàn giao và link PR/CI: bổ sung sau khi An commit/push; không dùng SHA sản phẩm ở trên thay cho head evidence.

**Bước tiếp theo**
- Nhờ Quân đối chiếu/bàn giao lượt official API/DB cùng raw hash/clock và review delta evidence. An/Tài chỉ chạy lại phạm vi bị ảnh hưởng nếu nguồn/sản phẩm hoặc môi trường nghiệm thu thay đổi; không ghi đè nguồn 11/11, Compose 3/3 và synthetic #169.
