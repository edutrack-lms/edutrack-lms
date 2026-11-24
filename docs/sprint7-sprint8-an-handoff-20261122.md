@Quân @Tài @Linh, mình đã đồng bộ main `b3173bb` và làm phần độc lập trên nhánh `codex/s7-s8-an-ui-followup`, tiếp tục Refs #14 #15 #16 #47 #48.

**Đã có:** C giữ hash `fe0447ff…85b9ef`, nguồn expected đã pin main. D cập nhật đúng hai bài required/QuizD2 optional và 10 progress rows, giữ vắng hai tổ hợp theo Linh. Gói candidate C/D và 20 API/5 UI progress assertions đã chuẩn bị cho lượt mới; offline 3/3 đạt. UUID progress còn thiếu trong prose được ghi rõ để Quân peer, chưa tự nhận raw official.

Phần #16: tách route để giảm entry JS **746,6 → 346,8 kB (-53,55%)**, Catalog cần khoảng119kB JS gzip theo artifact. Sửa lỗi enroll/thử lại, GET lỗi sau enroll không lặp POST; guest login nhớ course; thêm navigation/responsive mobile và chọn lesson bằng bàn phím. Frontend **82/82**, build pass, lint0errors/11warnings; browser **53/53 với API synthetic** tại360/375/768/1440/1920. Luồng từ Dashboard tới enroll thành công đo đúng3click; route chunk lỗi có thể tải lại.

**Còn thiếu:** chờ Quân bàn giao từng official API/DB + raw/expected/hash/clock/view để mình kiểm UI. Các pending lịch sử giữ nguyên, **officialPass=0**. C chỉ nhận aggregate từ awarded_points; SEC/NFR/campaign và #51 vẫn theo người phụ trách/gate riêng. Tài gửi finding theo route/role/viewport/input/expected/actual/SHA, mình tái tạo và kiểm lại phần ảnh hưởng.

**SHA/evidence:** checkout chuẩn bị và build là `b3173bbb8a45d72801d581851742b26e8f87049e` với Frontend working tree chưa commit, đã ghi byte hashes thực. Report ở `docs/evidence/sprint7-an-merged-cd-20261122/README.md` và `docs/evidence/sprint8-an-ui-polish-20261122/README.md`; hướng dẫn demo ở `docs/sprint8-an-ui-demo-20261122.md`. Giữ nguyên evidence cũ/Vite11/11/Compose3/3. Head bàn giao sau commit/push sẽ gửi riêng, không thay SHA source của các lượt chạy.

**Bước tiếp theo:** nhờ Quân peer candidate D/hash/row IDs và chạy official API/DB; mình nhận cùng nguồn để hoàn tất UI progress D. Nhờ Tài review/repro phần #16 trên môi trường demo/Compose thật và gửi bug cụ thể. Chưa đóng các issue nghiệm thu hoặc nhận đã deploy.
