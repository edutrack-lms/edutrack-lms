@Quân @Tài @Linh, An bàn giao lượt UI mới theo gói official API/DB 24/11:

**Đã có**
- Dùng nguyên bytes AB/C/D accepted mới; kiểm manifest 17/17 file và xác minh chỉ đổi metadata/provenance/hash binding so với canonical, rows/clock/assertions không đổi.
- Replay trên DB test mới tại máy An, runner không có `--technical`: AB 108/108, C 104/104, D 86/86, tổng 298/298 (268 API + 30 DB), thêm 28/28 SQL.
- UI gọi API thật từ 3 view chỉ đọc cùng hash/clock mới: 41/41 nhóm đạt (32 số liệu + 9 responsive), 0 fail/skip; C đúng mapping/timestamps accepted; D đủ 20 trường API và 5/5 dòng progress UI.
- Có expected/actual/ảnh và route/role/viewport/input/UI SHA/Backend SHA theo từng case. Mutation bị 405, inventory 16 bảng/view không đổi; 6 schema lịch sử cũng không đổi.

**Còn thiếu**
- Nhờ Quân/Tài peer lượt UI mới; chưa nhận toàn Sprint 7 PASS. Các ca raw biên độc lập/grading C, Compose UI polish #169, 11 AC/3 E2E, SEC/NFR/load và #170 giữ đúng owner/gate hiện tại.
- Frontend 82/82/build/lint thuộc nguồn trước và chỉ tái dùng build đã kiểm hash/tree; không ghi là regression mới. Evidence 11/11, Compose 3/3, candidate/canonical cũ giữ nguyên nguồn.

**SHA và evidence**
- UI checkout lượt này: `d4eaca176efdf9169f295a423d22cc713060fbd8`, frontend tree `f67efc022a21bfff9599d0b8c7674ba51254cb5e`; Backend runtime sạch `7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86`; nguồn tính tay `b3173bbb8a45d72801d581851742b26e8f87049e`.
- Full raw/expected hash mới trong `source-handoff/report.json`; clock AB/C `2026-11-18T14:00:00.000Z`, D `2026-11-18T12:00:00.000Z`.
- Evidence/lệnh tái tạo: `docs/evidence/sprint7-an-official-ui-20261125/README.md`. Không có token/config/connection; DB và view được dựng tại máy An, không dùng URL/access máy Quân.
- Bổ sung vào PR #171 sau khi An commit/push. Head evidence và CI mới: điền kết quả `git rev-parse HEAD` + link CI sau push; không thay UI checkout SHA đã đo.

**Bước tiếp theo**
- Nhờ Quân review delta mới và Tài replay/đối chiếu theo cùng raw hash/clock. Chỉ chạy lại phạm vi bị ảnh hưởng nếu nguồn/sản phẩm thay đổi. Tiếp tục Refs #14 #15 #47 #48.
