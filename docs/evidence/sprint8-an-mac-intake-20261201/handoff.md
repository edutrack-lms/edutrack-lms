@Quân @Tài, An đã nhận delta lượt Mac và cập nhật phần chuẩn bị:

**Đã có**
- Giữ38/38 cùng image/migrations của #179 đúng nguồn localPC/WSL94b3f412. Đã đối chiếu cây frontend/backend/migrations với49013ec4 giống nhau, không chạy lại UI hoặc acceptedAB/C/D chỉ đổi SHA/ngày.
- Có checklist intake mới và helper media chỉ GET: full hash/bytes/MIME, Range206/Content-Range/prefix, deadline đọc hết body và report không lộ signed query. Từ chối `/fixtures/` release, không sửa Nginx.
- Helper17/17 controls synthetic loopback đạt; template chưa có media thực trảPending/0HTTP. Không cộng controls vào38UI hoặc nhận thành media/Mac PASS.

**Còn thiếu**
- Chờ #178 sửa/peer đúng head, bind lại artifact/manifest hợp lệ. Bundle native49013ec4+f8336f9 manifest7c684ab… vẫnverification/deployable=false, An chưa nhận bytes và không dùng làm nghiệm thu.
- Nhờ Quân/Tài chốt deployment receipt, origin, fixture/course/video/quiz và media URL/bundle được duyệt kèm SHA/bytes/MIME/duration/reference trước video smoke. A04/A05/A07 Mac cònPending; chưa cutover hoặc thao tác dataset Mac.

**SHA/evidence**
- Base delta49013ec4c7a17a85c030f6bd6998a26a2b4297cd; tooling snapshot được đọcf8336f9706277e1dd6378448b82997ac9ffe59ec.
- `docs/evidence/sprint8-an-mac-intake-20261201/` và `docs/sprint8-an-mac-intake-20261201.md`. Head PR/CI mới bổ sung sau An tự commit/push.

**Bước tiếp theo**
- Sau artifact/media hợp lệ, Quân vận hành Mac và An/Tài kiểm đúng delta media/browser/UI bị ảnh hưởng, ghi source/expected/actual rồi peer. Giữ Mac-only/no máy dự phòng, backup đến khi Quân yêu cầu xóa, không prune. NFR-01FAIL, #46/NFR-05 và #50/#51 giữ gate riêng.
