# Tú — Kiểm tra có gửi nhầm URL cũ không

**Cập nhật yêu cầu bàn giao ngày 23/10:** không gửi URL mới qua bất kỳ chat
nào, kể cả tin nhắn riêng. Dùng [Environment settings/kênh chia sẻ bí mật](SPRINT5_NEON_SECURE_ROTATION_20261023.md).
Hướng dẫn so sánh cục bộ bên dưới vẫn dùng được; không coi kết quả so sánh
là đã áp dụng password hoặc đã bàn giao secret.

An báo password trong URL vừa nhận trông giống URL cũ. Chưa có căn cứ kết luận
đã đổi password hoặc đã dán nhầm chỉ qua ảnh/chat. So sánh trên máy Tú; không
gửi URL/password/file private lên nhóm, issue hoặc Codex.

## 1. Chạy công cụ so sánh tại máy Tú

Tải [Test-NeonRuntimeHandoff.ps1](../scripts/windows/Test-NeonRuntimeHandoff.ps1),
lưu đúng tên vào `D:\Projects\tools`. Script chỉ đọc tệp và so sánh trong bộ nhớ;
không kết nối Neon, chạy SQL, tạo/đổi password, ghi file hoặc đổi clipboard.

PowerShell: thay RotationFolder bằng **đúng bộ SQL/URL đang kiểm tra** nếu đã tạo
bộ mới hơn. Không tự chọn thư mục mới nhất hoặc trộn tệp từ nhiều bộ.

```powershell
$checkScript = 'D:\Projects\tools\Test-NeonRuntimeHandoff.ps1'
Unblock-File -LiteralPath $checkScript
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $checkScript -RotationFolder 'D:\Private\EduTrack-Neon\rotation-20261021-234307-d0f799e0'
```

Hai lần nhập **ẩn** (dán rồi Enter, không thấy ký tự là bình thường):

1. URL vừa gửi cho An: lấy đúng nội dung từ tin nhắn riêng vừa gửi.
2. URL runtime cũ: lấy URL An đã có **trước lần đổi đang kiểm tra**. Không dùng
   URL owner hoặc dán lại cùng URL vừa gửi nếu đó không phải URL cũ thực tế.
   **Nếu không còn hoặc không nhớ URL cũ, để trống và nhấn Enter để bỏ qua.**
   Không đoán password hoặc lấy URL mới thay cho URL cũ.

Dán URL đầy đủ có password thật trong ô nhập ẩn, không dùng chuỗi che `***`
hoặc placeholder; công cụ sẽ từ chối các dạng che phổ biến.

Bản 3 hiện `CHECK_VERSION=3`; cho phép bỏ qua URL cũ, chấp nhận khoảng trắng/xuống dòng ở hai đầu,
một cặp dấu nháy bao quanh hoặc dạng `DATABASE_URL=...`. URL có xuống dòng ở
giữa, lệnh `psql` hoặc placeholder vẫn bị từ chối. Công cụ kiểm tra từng URL
ngay khi nhập để chỉ đúng ô gặp lỗi.

Màn hình in boolean, các kiểm tra bị bỏ qua là `NOT_CHECKED`, phiên bản PowerShell
và dòng `SERVER_PASSWORD_STATE=NOT_CHECKED`.
Nếu lỗi, chỉ in mã bước/lý do/loại lỗi/số dòng script; không in URL/password/host,
hash password hoặc nội dung exception. Có thể gửi các dòng kết quả đó để phân tích.

### Nếu thấy CHECK_FAILED

Bản đầu chỉ báo lỗi chung nên ảnh CHECK_FAILED chưa xác định được nguyên nhân.
Lưu đè bằng bản 3 rồi chạy lại, gửi các dòng `CHECK_STAGE`, `CHECK_REASON`,
`CHECK_ERROR_KIND`, `CHECK_SCRIPT_LINE` (không gửi URL). Các mã thường gặp:

| Mã | Cách xử lý |
| --- | --- |
| Stage `FILE03_URL` | Lỗi khi đọc/parse URL trong file03 của bộ đang chọn |
| Stage `SENT_URL` | Lỗi ở URL vừa gửi cho An vừa nhập ở ô 1 |
| Stage `OLD_URL` | Lỗi ở URL cũ vừa nhập ở ô 2 |
| `E_EMPTY_URL` | File03 hoặc ô 1 không có URL; copy lại đúng URL rồi dán/Enter một lần. Ô 2 được phép bỏ trống ở bản 3. |
| `E_MULTILINE_URL` | Có xuống dòng ở giữa; lấy nguyên một URL một dòng từ nguồn |
| `E_COMMAND_NOT_URL` | Đã copy cả lệnh psql; chỉ lấy chuỗi bắt đầu postgres:// hoặc postgresql:// |
| `E_MASKED_PASSWORD` / `E_URL_PLACEHOLDER` | URL bị che hoặc có placeholder; lấy URL đầy đủ qua kênh riêng |
| `E_URL_FORMAT` / `E_URL_SCHEME` / `E_URL_HOST` | Dán thừa nội dung, thiếu đoạn hoặc không phải URL Neon chuẩn |
| `E_URL_CREDENTIALS` | Thiếu username/password trong URL; không tự ghép từ nhiều bộ |
| `E_URL_QUERY` | Tham số trùng hoặc ghi đè credentials/endpoint; copy nguyên URL chuẩn |
| `E_FILE_MISSING` / `E_FILE_SIZE` | Kiểm tra đúng thư mục private và đúng tên tệp |
| `E_RUNTIME` | Lỗi thực thi chưa được phân loại; gửi phiên bản, loại lỗi và số dòng script để kiểm tra |

## 2. Hiểu kết quả và xử lý đúng nhánh

| Kết quả | Ý nghĩa và việc làm |
| --- | --- |
| `OLD_URL_PROVIDED=False` | Đã bỏ qua URL cũ. Các dòng so sánh với URL cũ và `LOCAL_HANDOFF_CONSISTENT` là `NOT_CHECKED`, không được coi là đã đổi hoặc thu hồi password cũ. |
| `LOCAL_FILES_CONSISTENT=True` | File03 đúng role/DB/TLS, password khớp SQL01 và URL vừa gửi khớp file03. Kiểm tra được cả khi không còn URL cũ; chưa chứng minh SQL đã chạy hoặc password khác trước. |
| `SENT_PASSWORD_MATCHES_OLD=True` | Password vừa gửi giống password cũ đã nhập; chưa hoàn tất bàn giao password khác. Dùng các dòng dưới để xác định lỗi dán hay bộ chuẩn bị cũ. |
| `FILE03_PASSWORD_MATCHES_OLD=False`, `SENT_URL_MATCHES_FILE03=False`, `SENT_PASSWORD_MATCHES_OLD=True` | Bộ file03 có password khác URL cũ nhưng tin vừa gửi vẫn dùng password cũ. Chỉ gửi lại file03 sau khi xác nhận SQL01 cùng bộ đã chạy thành công trên đúng Neon. |
| `FILE03_PASSWORD_MATCHES_OLD=True` | Bộ đang kiểm tra vẫn dùng password giống URL cũ An có; không gửi lại bộ này như một password mới. Xác nhận nhập đúng URL cũ, rồi chuẩn bị **bộ mới**, chạy SQL mới và bàn giao theo quy trình rotation. |
| `SQL01_PASSWORD_MATCHES_FILE03=False` | SQL/URL không khớp hoặc SQL không phải mẫu helper 64 hex. Không gửi/chạy lẫn các tệp; xác định đúng một bộ hoặc chuẩn bị lại bộ mới. |
| `FILE03_EXPECTED_ROLE_DB=False` hoặc `FILE03_TLS_OK=False` | File03 sai role/DB hoặc thiếu TLS/channel binding theo helper. Kiểm tra nguồn URL/đúng bộ chuẩn bị trước khi bàn giao. |
| `OLD_URL_EXPECTED_ROLE_DB=False` | URL nhập làm URL cũ không phải role runtime/DB cần so sánh; lấy lại đúng URL cũ của An, không dùng URL owner. |
| `SENT_PASSWORD_MATCHES_FILE03=True` nhưng `SENT_URL_MATCHES_FILE03=False` | Password đúng nhưng endpoint, role, DB, port hoặc tham số khác. Lấy nguyên URL file03 sau khi xác nhận đúng bộ/server, không tự ghép các đoạn URL. |
| `LOCAL_HANDOFF_CONSISTENT=True` | Tệp SQL/URL và tin vừa gửi nhất quán, password khác URL cũ đã nhập. Chưa chứng minh SQL đã được thực thi trên Neon. |

Script so sánh password sau URL-decoding; không suy từ phần host/DB giống nhau
hoặc dấu che password thành password giống nhau. Nếu URL cũ nhập sai thì kết
luận về việc khác password cũ cũng không đáng tin.

Không nhớ URL cũ không cản trở việc kiểm tra bộ SQL/URL và tin đã gửi. Không cần
nhờ An gửi lại credential cũ: An có thể tự đối chiếu trên máy mình nếu còn giữ.
Nếu không có bằng chứng đã thực thi đổi password và cũng không xác định được bộ
đã áp dụng, dùng quy trình rotation bằng bộ mới ở mục 3 thay vì đoán URL cũ.

## 3. Xác nhận server và bàn giao

Không chạy lại SQL của một bộ cũ khi đã đổi sang password mới hơn. Nếu chắc chắn
chưa áp dụng bộ đang kiểm tra, nhờ các backend dùng role này tạm dừng, chạy SQL01
trên đúng project/production/DB bằng owner, chờ thành công, rồi chạy file02 riêng.
Theo [hướng dẫn rotation](SPRINT5_TU_FINISH_STEPS.md#2-thực-hiện-trên-neon--phần-cần-tú-thao-tác).

Nếu không xác định được password hiện tại/bộ đã áp dụng hoặc bộ đang có vẫn trùng
password cũ, thực hiện một lần rotation rõ ràng bằng **bộ mới**: chạy helper
Prepare-NeonPasswordReset, dùng SQL01 và file03 từ chính thư mục mới đó, dừng
backend/chạy SQL01 thành công/chạy file02 rồi gửi file03 riêng. Không tái dùng
thư mục cũ hoặc ghi "đã đổi" khi mới tạo tệp.

An cập nhật URL bằng kênh riêng, mở kết nối/runtime mới và kiểm tra DB/role,
health/login. Để xác nhận thu hồi password cũ cần kiểm tra xác thực bằng **kết nối
mới** và log đã che secrets; kết nối cũ còn mở hoặc một lần login thành công
không chứng minh password cũ đã bị thu hồi.

## 4. Tin nhắn trả lời An ngay lúc đang kiểm tra

```text
Mình đã nhận thông tin. Mình đang đối chiếu URL vừa gửi với bộ SQL/URL đã chuẩn bị trên máy và xác nhận bước đổi password trên Neon. Hiện mình không còn URL cũ để tự so sánh; mình chưa khẳng định đã đổi xong. Khi xác nhận đúng bộ đã áp dụng, mình sẽ bàn giao nguyên URL qua kênh riêng; không đăng URL/password lên nhóm hoặc #116.
```

## 5. Kiểm tra công cụ đã thực hiện

[Kết quả validation](evidence/sprint5-tu-url-copy-check-20261022/validation.json)
ghi các ca end-to-end bằng URL/tệp giả và nhập ẩn được mô phỏng: phát hiện dán
URL cũ, bộ chuẩn bị trùng password cũ, SQL/URL không khớp, sai role/DB, endpoint,
TLS, URL encoding và đầu vào sai. Kiểm tra cả việc không in canary/URL/host ra
stdout/stderr, bỏ qua URL cũ không gây lỗi và không báo sai là đã kiểm tra password cũ.
Chạy trên PowerShell 7.4/Linux; chưa chạy Windows PowerShell 5.1
trên máy Tú. Không dùng credentials thật hoặc kết nối Neon trong validation.
