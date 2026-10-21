# Chuyển EduTrack từ ổ C sang ổ D

Script phải chạy trên máy Windows đang chứa dự án. Codex cloud không truy cập
được các ổ C/D của máy người dùng và chưa chạy/kiểm chứng script trên Windows.

Đích mặc định: `D:\Projects\edutrack-lms`.

1. Dừng backend/frontend bằng Ctrl+C trong các terminal của dự án và đóng VS Code.
2. Tải `Move-EduTrackToD.ps1` về máy, lưu ngoài thư mục dự án cần di chuyển.
3. Mở PowerShell trong thư mục chứa script.
4. Chạy lệnh với đường dẫn nguồn người dùng đã cung cấp:

```powershell
.\Move-EduTrackToD.ps1 -Source 'C:\Users\ADMIN\edutrack-sprint2' -Destination 'D:\Projects\edutrack-lms'
```

Script sao chép toàn bộ file, gồm `.git`, `.env`, `node_modules`, các file bị
Git ignore và thay đổi chưa commit. Không reset Git, cài lại dependencies hay
đổi nội dung cấu hình. Kiểm tra từng file bằng SHA-256 trước khi xóa bản ở C.
Không ghi đè nếu thư mục đích đã tồn tại. Nếu kiểm tra thất bại, script dừng
trước bước xóa nguồn. Nếu có file đang bị khóa trong bước xóa, bản D đã kiểm
chứng vẫn được giữ đầy đủ và script thông báo phần C chưa dọn hết.

Script dừng khi có junction/symlink/cloud placeholder hoặc Git worktree có
metadata ngoài thư mục để tránh làm hỏng liên kết hoặc bỏ sót dữ liệu. Khi gặp
tình huống đó cần kiểm tra đường dẫn/liên kết thực tế trước khi chuyển tiếp.

Sau khi thành công, mở `D:\Projects\edutrack-lms` bằng VS Code. Kiểm tra
`git status`, chạy backend/frontend bằng lệnh thường dùng, kiểm tra `/health`
và giao diện. Xóa shortcut cũ trỏ tới C và tạo shortcut trỏ đến D nếu cần.
Không cần clone lại, seed lại hay chạy migration vì chuyển thư mục local.

Phần này chỉ chuyển thư mục dự án; không di chuyển Windows, ứng dụng VS Code,
profile trình duyệt hoặc cache npm toàn hệ thống.
