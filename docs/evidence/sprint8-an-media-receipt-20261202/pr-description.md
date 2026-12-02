## 1. Linked Issue

Refs #16 #47 #50 #51

## 2. Description of Changes

- Tiếp nhận ZIP media giáo dục Quân bàn giao ngày 02/12, xác minh nguyên bytes/hash và giải mã offline video/âm thanh trên PC An; kèm sáu frame trích độc lập.
- Bổ sung hai script tái tạo kiểm tra, receipt/decode report, manifest nguồn và binding nhận từ #187 tại `319487411da7dec387183a63c991596ca9f0ac6b`.
- Chuẩn bị input Pending và checklist Mac với media 5180, fixture được Quân công bố, application `7a0547a8…` và manifest `97e4e3e8…`. App 5174 còn dự kiến; Gate50/peer và browser Mac chưa được nghiệm thu.
- Bảo toàn bằng chứng 38/38 và helper cũ. Không thay product code, release image, Nginx hoặc DB; ZIP/MP4 không thêm vào Git. Giờ thuyết trình cập nhật 13:00 ngày 03/12.

## 3. Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [x] Documentation update

Có thêm script kiểm media phục vụ QA, không thêm business logic sản phẩm.

## 4. Verification & Evidence Checklist

- [ ] Code compiles cleanly without linting warnings.
- [ ] Added unit tests covering new business logic.
- [ ] Unit test coverage maintained above 60%.
- [x] Attached screenshot/log of passing automated test suite below.

Ba mục đầu không được đánh dấu từ lượt media: không chạy lại lint/build/coverage sản phẩm và không thêm business logic. Evidence mới: `docs/evidence/sprint8-an-media-receipt-20261202/`.

- Nhận đủ 10 tệp, 9/9 checksum khớp; MP4 đúng 2.047.778 bytes/SHA-256 đã công bố.
- Python 3.14.7/PyAV 18.1.0: full decode 2.880 video frames/120 giây audio, đúng metadata; không lỗi giải mã, tín hiệu không rỗng, không quan sát clipping.
- Sáu frame 10/30/50/70/90/110 s đã trích và xem độc lập; đây không phải ảnh browser Mac.
- Input mới giữ Pending, xác minh không gửi HTTP. Các manifest nguồn giữ nguyên bytes; lịch sử và binding được kiểm offline trong `verification.json`.

GET/Range trên Mac là bằng chứng đã nhận của Quân tại #187, không phải execution của PR này. Nghe thực tế, browser/UI, Gate50 và T07–T09 tiếp tục Pending; không chốt NFR hoặc Sprint PASS.

## 5. Peer Review Request

Nhờ Quân/Tài review receipt bytes/hash, phạm vi offline và binding/checklist cho lượt Mac. Head PR và CI lấy từ lần push thực tế; không đổi nhãn application của image theo SHA mới.
