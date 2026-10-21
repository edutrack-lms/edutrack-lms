# Chuyển EduTrack từ ổ C sang ổ D

## Máy có nhiều Git worktree — dùng script mới

Kết quả người dùng cung cấp có ba worktree:

| Nguồn | Đích |
| --- | --- |
| `C:\Users\ADMIN\edutrack-sprint2` | `D:\Projects\edutrack-lms` |
| `C:\Users\ADMIN\edutrack-s5-demo-seed` | `D:\Projects\edutrack-s5-demo-seed` |
| `C:\Users\ADMIN\edutrack-s5-review-7daddb0` | `D:\Projects\edutrack-s5-review-7daddb0` |

Dùng **`Move-EduTrackWorktreesToD.ps1`**, không dùng script một thư mục bên dưới.
Script tự đọc danh sách Git worktree hiện tại, giữ nguyên branch/detached HEAD,
commit local, thay đổi chưa commit, file untracked và ignored như `.env` và
`node_modules`. Sao chép cả Git metadata chung trong dự án chính.

Trước khi xóa bất kỳ nguồn nào ở C, script kiểm tra SHA-256 toàn bộ file,
chỉ sửa các con trỏ Git ở bản D, chạy `git worktree repair`, kiểm tra lại
HEAD/branch/status và bảo đảm tất cả worktree trỏ về Git metadata mới ở D.
Sau sửa liên kết, mọi nội dung khác phải khớp bản gốc; nguồn C phải chưa đổi.
Không checkout/reset/prune/remove worktree bằng Git, không bỏ file chưa commit.

Đóng VS Code, Git GUI và dừng backend/frontend của cả ba thư mục. Tải script
mới về Downloads, rồi chạy trong PowerShell:

```powershell
Unblock-File "$env:USERPROFILE\Downloads\Move-EduTrackWorktreesToD.ps1"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "$env:USERPROFILE\Downloads\Move-EduTrackWorktreesToD.ps1" -Source "C:\Users\ADMIN\edutrack-sprint2" -Destination "D:\Projects\edutrack-lms"
```

Cần đủ dung lượng D cho cả ba thư mục, các đích chưa tồn tại, và Git >= 2.30.
Nếu gặp liên kết ngoài, object alternates hoặc cấu hình core.worktree tùy biến,
script dừng trước khi xóa nguồn để có thể bảo toàn dependency đúng cách.
Nếu dừng ở bước sao chép/kiểm tra, giữ nguyên cả nguồn lẫn bản sao để chẩn đoán;
không tự xóa thư mục đích hoặc metadata Git.

### Tiếp tục sau lỗi ghi file `.git` bị ẩn hoặc read-only

Nếu lần chạy trước đã kiểm tra cả ba bản sao rồi dừng tại `WriteAllText`
với `Access to the path ...\.git is denied`, nguồn C vẫn chưa bị xóa.
Bản sửa dùng `FileMode.Open` để ghi file liên kết đã tồn tại: không tạo đè
file ẩn, tạm bỏ read-only nếu có và phục hồi thuộc tính sau khi ghi. Không
thay ACL hay yêu cầu chạy Administrator. Nếu quyền ACL vẫn chặn thì dừng.

Tải bản script mới, lưu vào Downloads với tên
`Move-EduTrackWorktreesToD-v2.ps1` để phân biệt bản cũ, rồi chạy:

```powershell
Unblock-File "$env:USERPROFILE\Downloads\Move-EduTrackWorktreesToD-v2.ps1"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "$env:USERPROFILE\Downloads\Move-EduTrackWorktreesToD-v2.ps1" -Source "C:\Users\ADMIN\edutrack-sprint2" -Destination "D:\Projects\edutrack-lms" -Resume
```

`-Resume` yêu cầu mọi nguồn C và đích D vẫn tồn tại; kiểm tra lại SHA-256
và danh sách file của từng cặp trước khi ghi. Chỉ các file liên kết Git
đã xác định mới được phép khác; file ứng dụng, `.env`, object/index Git,
file ignored/untracked đều phải khớp. Không sao chép đè dữ liệu để tiếp tục.
Sau đó sửa liên kết, xác minh HEAD/branch/status và kiểm tra trước khi dọn C
như lần chạy thường. Nếu lỗi, giữ nguyên các bản còn lại ở cả C và D.

Quy trình liên kết Git đã được mô phỏng thành công trên Linux với ba worktree,
file sửa chưa commit, untracked và ignored: bản nguồn không bị sửa khi repair
bản sao; tất cả worktree dùng được sau khi xóa nguồn mô phỏng. Đây không phải
kiểm thử robocopy hoặc thực thi trên Windows của người dùng.
Đã kiểm tra cú pháp bằng PowerShell 7.4 và chạy các kiểm tra hàm trên Linux:
quote đối số, file ẩn, phát hiện đổi/mất/thêm file, từ chối symlink và gọi Git
với đường dẫn có dấu/khoảng trắng. Vẫn cần chạy thực tế trên Windows.
Chế độ tiếp tục đã được mô phỏng với con trỏ Git mới sửa một phần và file
chỉ đọc: giữ nguyên staged/unstaged/untracked/ignored, dừng nếu `.env` ở D
đã đổi độc lập, nguồn không bị sửa, Git vẫn dùng được sau dọn nguồn mô phỏng.
Hàm ghi file đã kiểm tra việc cắt đúng độ dài, UTF-8 không BOM và phục hồi
thuộc tính read-only trên Linux; thuộc tính hidden Windows chưa được chạy thử.

## Máy chỉ có một thư mục Git — script ban đầu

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
