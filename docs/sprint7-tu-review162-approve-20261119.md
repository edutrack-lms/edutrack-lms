Refs #45, #47, #48.

Mình đã review delta `d2f6c07` → `e2e483f63d26ba4fb8c92b6317c7f8d3f04fc26b` và kiểm tra lại đúng checkout E2:

- Raw/expected được capture một lần qua guarded FD; parse/hash dùng cùng bytes, metadata expected lấy từ snapshot đã capture. UTF-8 lỗi bị từ chối.
- Guard/unit đạt 35/35; integration controls 13/13. Chạy lại đúng preload của finding cũ: captured A với expected hash B nay exit 1 trước DB/output. Ba regression controls mới bao phủ raw swap, hash mismatch và expected swap.
- Bốn source hashes trong verification khớp E2. Giữ nguyên proof/source D2; lượt kiểm E2 là delta riêng.
- Xác nhận CI 4/4 jobs success: https://github.com/edutrack-lms/edutrack-lms/actions/runs/44437019390 và https://github.com/edutrack-lms/edutrack-lms/actions/runs/44437019391 ; migration/E2E và Compose thực sự chạy, CI merge checkout `ba588c989305dde2f5047f3d40c08af4ce28010a`.

Finding raw/hash trước đã được xử lý trong phạm vi review này; mình Approve head E2 để thay Request changes cũ. Đây là kiểm hạ tầng, 0 official S7 passes; không thay nghiệm thu expected, SEC/NFR hoặc cho phép rollout. Giữ các issue nghiệm thu mở và tiếp tục dùng Refs.
