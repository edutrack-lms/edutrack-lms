# Tú — Các bước hoàn tất sau cập nhật chat/mail

Trạng thái cập nhật **23/10/2026, giờ Việt Nam**, theo Git remote và thông tin
Tú đã cung cấp. Nội dung sao chép để gửi nằm ở
[mẫu tin nhắn/comment](SPRINT5_TU_MESSAGES_20261022.md).

**Ưu tiên theo review mới của Quân ngày 23/10:** Quân chưa thấy lỗi chặn
merge ở c2862b8 nhưng #129 đang Draft tại thời điểm comment. Tú chuyển Ready
for review; sau merge bổ sung snapshot chỉ đọc gồm admin flags, ownership/
kế thừa và 13 bảng. Main đã merge #128 tại b018eed. Tài đã báo db:check/
health/login đạt ở 49af414; Player/Quiz/Editor NOT RUN trong lượt đó.
Không yêu cầu chạy lại phần đã có kết quả theo checklist cũ. Xem
[nguồn, trạng thái và lệnh snapshot](SPRINT5_TU_REVIEW_FOLLOWUP_20261023.md).

**Cập nhật sau báo cáo của An:** đã tiếp nhận kết quả kết nối/UI trên Neon,
baseline trước/sau và IDs fixture mới. Xem
[bản tiếp nhận An](SPRINT5_AN_ACCEPTANCE_INTAKE_20261022.md). Đã lấy gói tại
3043276, kiểm 41/41 checksum, đọc 18 JSON và xem 23 PNG; xem
[review đầy đủ](SPRINT5_AN_EVIDENCE_REVIEW_20261022.md). Còn xác nhận video dùng
chung, evidence runtime/quyền đầy đủ và phần QA của Tài. Không lặp lại các
bước đã thành công chỉ vì tài liệu có hướng dẫn từ đầu.

**Báo cáo mới của An nhận ngày 23/10:** `DATABASE_URL` đã được cấp tự động
trong runtime mới, `db:check` thành công, health HTTP 200; schema public
USAGE=true/CREATE=false và bốn quyền DML trên 13/13 bảng theo truy vấn chỉ đọc.
**Tin tiếp theo:** An báo đã hoàn tất login demo, cập nhật #116 và xóa biến
tạm DEMO_LOGIN_PASSWORD. Không còn chờ bàn giao demo theo tin trước. Chi tiết ở
[bổ sung runtime mới](SPRINT5_AN_ACCEPTANCE_INTAKE_20261022.md#bổ-sung-nhận-ngày-23102026--cloud-runtime-mới).

**Việc tiếp theo:** An yêu cầu rotation role `edutrack_backend_an` do URL cũ
xuất hiện trong chat, cập nhật DATABASE_URL qua Environment settings/kênh
chia sẻ bí mật, rồi mở runtime mới kiểm tra db:check/health. **Không gửi URL
mới qua chat, kể cả tin nhắn riêng.** Dùng [quy trình hiện tại](SPRINT5_NEON_SECURE_ROTATION_20261023.md)
thay chỉ dẫn bàn giao qua tin nhắn trong các bản trước. **An và Tài đều đã
xác nhận dừng backend dùng Neon** (Tài 21:37, An nhắc lại 21:40 ngày 23/10).
An tự cập nhật secret trong môi trường Chỉ mình tôi. Dùng kênh bảo mật đã
thống nhất; nếu chưa biết tên kênh/người nhận thì làm rõ, không yêu cầu Tài
xác nhận dừng lại hoặc bắt nhóm đổi công cụ đã chọn.
Chưa xác nhận áp dụng password/cập nhật secret/kiểm tra sau rotation này.

**Nếu An báo URL mới giống password cũ:** dùng
[kiểm tra dán nhầm URL](SPRINT5_NEON_URL_COPY_CHECK.md) trước khi gửi lại hoặc
chạy lại SQL. Công cụ so sánh chỉ chạy tại máy Tú, nhận URL bằng nhập ẩn và
in kết quả so sánh; không xác nhận password server đã đổi. Bản 3 cho phép nhấn
Enter bỏ qua URL cũ nếu không còn; phần so sánh với URL cũ ghi `NOT_CHECKED`.

## Việc Tú đã làm, không cần làm lại

- Tú đã **approve PR #128**; Git xác nhận #128 đã merge vào main.
- Tú đã mở **[PR #129](https://github.com/edutrack-lms/edutrack-lms/pull/129)**
  từ `chore/s5-tu-runtime-followup-20261021`; đây là PR, không phải issue mới.
- Ảnh PowerShell xác nhận helper đã tạo bộ tệp private trên Windows. Không cần
  tải/chạy helper lần nữa nếu vẫn đang dùng bộ tệp đó.
- Tú xác nhận đã thực hiện các bước cập nhật GitHub (#36, #116, nhờ review
  #129); chưa kiểm tra các comment/reviewer qua API từ cloud.
- An đã báo kết nối đúng DB/role và nghiệm thu UI trên Neon. Tài đã báo
  db:check/health/login đạt ở 49af414; Player/Quiz/Editor chưa chạy ở lượt đó.
  SQL rotation/session cleanup theo log
  riêng của Tú, không suy từ kết nối của An thành đã thu hồi password cũ.

## Trạng thái đã kiểm tra

- Main remote: `b018eed464f775ab80ff5d4605a0b3c523dfb7a1`, merge #128.
  `1c2e046` là mốc cũ, giữ nguyên ở các evidence lịch sử.
- Head #128: `49af414fdf61751eca3bdf609e0468bb39d6ed76`.
- Merge-test ref #128: `383962108be70a3bf0c0a3086e10e9c072bbc45b` (đã đọc qua Git).
- Email Quân cung cấp báo [CI run 39624406941](https://github.com/edutrack-lms/edutrack-lms/actions/runs/39624406941)
  success tại merge-test ref này: Node 22/PG14, backend 202, frontend 30/build,
  API/Browser/Player 111 passed/4 skipped. Đây là nguồn email, cloud chưa đọc CI API.
- Review độc lập #128 đã có 202 backend tests local đạt và CLI probes.
- Quân báo CI #129 run 39828486285: backend 204/0/0, frontend 30,
  lint/build đạt, Playwright 111/4. Nguồn email, không phải run mới của
  reviewer hoặc kết quả cho commit tài liệu cập nhật sau review.
- Đã đối chiếu [AC #36](SPRINT5_ISSUE36_AC_REVIEW.md), thêm 2 regression rollback;
  backend main + test mới đạt 204/204 local. Không gộp hai lượt test hoặc coi 204 là CI #128.
- An báo password runtime xuất hiện trong chat. Password thật trên Neon **chưa
  được thay đổi bởi Codex**; đây là việc cần làm trước khi tiếp tục nghiệm thu.

## 1. Dùng bộ tệp private đã tạo trên máy Tú

Với yêu cầu rotation mới sau khi login đã hoàn tất, tạo đúng **một bộ mới**
theo [quy trình 23/10](SPRINT5_NEON_SECURE_ROTATION_20261023.md), rồi dùng các
tệp cùng thư mục đó. Phần bên dưới là hướng dẫn chung khi tiếp tục chính bộ
đã chọn; không dùng lại bộ cũ đã xuất hiện trong chat/ảnh.

Nhắn An/Tài dừng backend trong lúc đổi password và đóng session cũ. Chỉ đổi
password role `edutrack_backend_an`, giữ owner cho quản trị/migration.

**Nếu đã tạo bộ tệp thành công như ảnh PowerShell, bỏ qua phần tải/chạy helper
bên dưới và chuyển sang mục 2.** Không tạo nhiều bộ password/URL rồi trộn các
tệp từ những thư mục khác nhau.

Chỉ khi chưa có bộ tệp hợp lệ:

Tải [Prepare-NeonPasswordReset.ps1](../scripts/windows/Prepare-NeonPasswordReset.ps1)
qua GitHub. Nếu trình duyệt hiện code, Ctrl+S, chọn All files, giữ đúng đuôi
.ps1 và lưu ở `D:\Projects\tools` (Downloads trước đó không lưu được). Chạy:

```powershell
New-Item -ItemType Directory -Path 'D:\Projects\tools' -Force | Out-Null
$scriptPath = 'D:\Projects\tools\Prepare-NeonPasswordReset.ps1'
if (!(Test-Path -LiteralPath $scriptPath -PathType Leaf)) {
    throw 'Luu file Prepare-NeonPasswordReset.ps1 vao D:\Projects\tools truoc.'
}
Unblock-File -LiteralPath $scriptPath
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $scriptPath
```

Trên Neon mở đúng project `edutrack-lms-integration`, branch `production`, DB
`edutrack_integration`, Connect → Connection string. Dán URL vào lời nhắc ẩn
trên máy mình; không dán vào cuộc trò chuyện này. URL nguồn chỉ dùng để lấy
endpoint/database/tham số TLS, không được ghi ra file hoặc console.

Helper tạo password ngẫu nhiên 32 byte (64 ký tự hex, không cần URL-encode thêm),
thay user thành `edutrack_backend_an`, giữ endpoint/port/tham số, yêu cầu TLS và
channel binding. Từ chối host giả, DB khác, dấu <>/ngoặc, TLS yếu, query ghi đè
user/password và tham số trùng. Không dùng password demo làm password DB.

Kết quả là thư mục riêng mới dưới `D:\Private\EduTrack-Neon`, quyền truy cập
Windows dành cho user đang chạy và SYSTEM, nằm ngoài repository:

| File | Dùng để làm gì |
| --- | --- |
| `01-reset-password-PRIVATE.sql` | SQL có password mới, chỉ chạy riêng trong Neon SQL Editor bằng owner |
| `02-end-old-runtime-sessions.sql` | Kết thúc session đăng nhập bằng runtime role sau đổi password |
| `03-DATABASE_URL-PRIVATE.txt` | URL thật hoàn chỉnh với password khớp SQL, không có <> hoặc [] |
| `04-next-steps.txt` | Hướng dẫn tại máy |

**Chạy helper chỉ chuẩn bị file, chưa đổi password trên server.** Không tải các
file PRIVATE lên nhóm, Git, issue hoặc screenshot. Nếu ACL không thiết lập được,
helper dừng trước khi ghi credentials; phần Windows ACL chưa được chạy thử từ cloud.

## 2. Thực hiện trên Neon — phần cần Tú thao tác

Nếu đã chạy thành công phần nào, tiếp tục từ phần còn thiếu; không chạy lại một
bộ SQL cũ sau khi đã đổi sang password mới hơn.

1. Mở [project/branch chung](https://console.neon.tech/app/projects/floral-sea-81928463/branches/br-withered-rice-az3fw1vc).
   Nếu tài khoản đang hiện tổ chức cá nhân không có project, chuyển sang tổ chức
   EduTrack LMS hoặc dùng đường dẫn trên; không tạo project thay thế.
2. SQL Editor: xác nhận project `edutrack-lms-integration`, branch `production`,
   database `edutrack_integration`, role `edutrack_integration_owner`.
3. Trong PowerShell, dán đường dẫn **Private folder** đã được helper in ra. Đây
   là đường dẫn thư mục, không phải URL database:

   ```powershell
   $rotationFolder = Read-Host 'Dan duong dan Private folder da tao'
   if (!(Test-Path -LiteralPath (Join-Path $rotationFolder '01-reset-password-PRIVATE.sql') -PathType Leaf)) {
       throw 'Khong tim thay bo tep private. Kiem tra lai duong dan.'
   }
   notepad.exe (Join-Path $rotationFolder '01-reset-password-PRIVATE.sql')
   ```

4. Trong Notepad: Ctrl+A, Ctrl+C. Dán vào một truy vấn trống trong SQL Editor,
   bấm Run. Chờ `DO`/thông báo statement thành công; gặp lỗi thì dừng ở bước đó.
   SQL chỉ đổi password runtime, có guard DB/role.
5. Chỉ sau khi file 01 thành công, mở file 02 rồi copy/chạy **riêng** trong
   SQL Editor. Các backend của An/Tài cần đang dừng:

   ```powershell
   notepad.exe (Join-Path $rotationFolder '02-end-old-runtime-sessions.sql')
   ```

   Có hàng `terminated=true` là phiên đó đã bị kết thúc; không có hàng nào là
   không tìm thấy phiên runtime cần ngắt. Nếu có `false`, kiểm tra lại các phiên.
   Nếu thiếu quyền, password ở bước 4 đã đổi: nhờ Quân/project admin kết thúc
   session runtime, không đổi ngược về password cũ. Đổi password không tự kết
   thúc kết nối đã mở.
6. Lưu kết quả đã che phần SQL/password. Không gửi ảnh SQL Editor có câu ALTER
   ROLE chứa password mới. Khi cần báo lỗi, chỉ gửi thông báo lỗi đã che secrets.

Các câu SQL này đã kiểm tra bằng PostgreSQL 14.24 local/SCRAM riêng: password
cũ bị từ chối, password mới đăng nhập được, quyền/owner/dữ liệu giữ nguyên;
session cleanup chỉ kết thúc runtime. Đây chưa phải thực thi trên Neon PG17.

## 3. Gửi lại riêng và lấy xác nhận từ cả An và Tài

**Cập nhật 23/10: bàn giao qua Environment settings hoặc kênh chia sẻ bí mật,
không gửi URL qua chat riêng.** An sẽ tự cập nhật môi trường Chỉ mình tôi.
Chỉ sau bước 2 thành công, dùng file03 cùng bộ đưa vào kho bí mật đã thống
nhất, cấp quyền riêng cho người nhận để An/Tài tự cập nhật. Dùng đúng công
cụ/người nhận đã thống nhất; xác nhận dừng backend của cả hai đã có.
URL đã có host thật và password mới; không thêm [] hay <> bao quanh.

Mở file bằng PowerShell đang dùng ở mục 2:

```powershell
notepad.exe (Join-Path $rotationFolder '03-DATABASE_URL-PRIVATE.txt')
```

Copy nội dung vào ô giá trị DATABASE_URL trong Environment settings hoặc
kho bí mật đã thống nhất; không đưa file/URL vào bất kỳ chat nào hoặc GitHub.
Hai người dùng mật khẩu demo đã bàn giao riêng; không dùng password DB làm
password đăng nhập student/instructor.

Gửi cùng hướng dẫn:

```text
Mật khẩu runtime vừa được đổi. Cấu hình mới được bàn giao qua kênh bí mật đã thống nhất, không gửi URL qua chat. Bạn cập nhật DATABASE_URL trong đúng môi trường chạy, bỏ biến shell cũ nếu có rồi mở runtime/backend mới. Nhờ kiểm tra database/role, db:check và /health; chỉ báo kết quả đã che thông tin vào #116.
```

Trên từng terminal chuẩn bị chạy backend, có thể bỏ biến shell cũ bằng:

```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
```

Lệnh này chỉ bỏ giá trị ở terminal hiện tại để backend nạp private .env. Người
dùng vẫn phải sửa .env bằng URL mới và restart backend. Nếu #128 chưa merge,
main chưa in role trong db:check; dùng [checker read-only](../scripts/verify-sprint5-runtime.cjs)
theo [hướng dẫn runtime](SPRINT5_TU_FOLLOWUP_20261021.md#2-cách-antài-cung-cấp-kết-quả-qua-cấu-hình-backend).
An/Tài ghi SHA thực tế, DB/role/quyền, /health, login, fixture IDs và before/after.

Các bước lấy evidence trên mỗi máy (An/Tài thực hiện, không phải SQL Editor owner):

1. Dùng mốc code chung Quân đã chốt; ghi SHA thực tế của backend và frontend.
   Không reset hoặc chuyển nhánh nếu còn thay đổi chưa lưu.
2. Cập nhật private `backend/.env`; `DATABASE_TRANSPORT=auto`. Trong terminal
   chuẩn bị khởi động backend, bỏ shell override cũ bằng lệnh ở trên.
3. Nếu đã có checker từ PR #129, chạy theo mục 2 của
   [hướng dẫn runtime](SPRINT5_TU_FOLLOWUP_20261021.md#2-cách-antài-cung-cấp-kết-quả-qua-cấu-hình-backend).
   Nếu chưa merge, tải [đúng bản checker đã kiểm tra](https://github.com/edutrack-lms/edutrack-lms/raw/12b1569e35ae953b7f9800cc9f10b4d070bedea4/scripts/verify-sprint5-runtime.cjs)
   vào `scripts/verify-sprint5-runtime.cjs` của chính repository đang chạy. Nếu
   file đã tồn tại ở bản khác, đối chiếu với Quân trước khi thay thế.
4. Lưu báo cáo `before`, rồi khởi động backend với cùng môi trường (`npm start`
   trong `backend`), mở `/health` và đăng nhập bằng giao diện local. `/health`
   thành công chưa chứng minh login, quyền ghi hoặc Player đã đạt.
5. Thử ghi trên course/student riêng có nhãn người chạy; ghi đầy đủ IDs và
   expected/actual. Giữ nguyên 8 tài khoản demo và fixture evidence gốc.
6. Lưu báo cáo `after`, đối chiếu fingerprint và số liệu baseline trước/sau.
   Trả kết quả theo [mẫu](SPRINT5_TU_MESSAGES_20261022.md#6-mẫu-báo-cáo-antài-gửi-lại).

Trong PowerShell, khi đang ở thư mục repository, ví dụ cho An (Tài thay tên):

```powershell
$operatorName = 'An'
$reportFolder = Join-Path $env:TEMP ('EduTrack-S5-' + $operatorName + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $reportFolder -ErrorAction Stop | Out-Null
git rev-parse HEAD
Get-FileHash -Algorithm SHA256 '.\scripts\verify-sprint5-runtime.cjs'
node scripts/verify-sprint5-runtime.cjs --operator $operatorName --phase before |
    Out-File -Encoding utf8 (Join-Path $reportFolder 'before.json')
if ($LASTEXITCODE -ne 0) { throw 'Before verification failed; dung va kiem tra bao cao.' }
Write-Host "Report folder: $reportFolder"
```

Sau khi thử trên fixture riêng, trở lại **terminal đó**, dừng backend bằng Ctrl+C
nếu chạy tại đó, giữ nguyên cấu hình và chạy:

```powershell
node scripts/verify-sprint5-runtime.cjs --operator $operatorName --phase after |
    Out-File -Encoding utf8 (Join-Path $reportFolder 'after.json')
if ($LASTEXITCODE -ne 0) { throw 'After verification failed; dung va kiem tra bao cao.' }
$beforeReport = Get-Content -Raw (Join-Path $reportFolder 'before.json') | ConvertFrom-Json
$afterReport = Get-Content -Raw (Join-Path $reportFolder 'after.json') | ConvertFrom-Json
if ($beforeReport.status -ne 'PASS' -or $afterReport.status -ne 'PASS' -or
    $beforeReport.sourceSha -ne $afterReport.sourceSha -or
    $beforeReport.baseline.fingerprintSha256 -ne $afterReport.baseline.fingerprintSha256) {
    throw 'Role/baseline/code chua khop; gui bao cao da che secrets, khong reset DB.'
}
Write-Host 'PASS: hai bao cao dat, cung SHA va fingerprint baseline khong doi.'
```

Giữ nguyên phiên bản checker/config/DB giữa hai lần chạy. Fingerprint chỉ bao
phủ baseline mô tả trong hướng dẫn, không chứng minh toàn bộ database không đổi.
Nếu quên lấy `before` trước lúc thử, ghi rõ thiếu bằng chứng trước thử; không
đổi tên một báo cáo sau thử thành `before`. Không chạy suite/migration/seed/reset
vào Neon chung.

## 4. GitHub review, bàn giao và trạng thái issue

Cloud chưa truy cập được GitHub API để đăng comment hoặc kiểm tra CI/merge state.
Git fetch/push vẫn dùng được. PR #129 đã do Tú tạo và approve #128 đã do Tú xác
nhận; không gọi hai việc đó là thao tác được thực hiện từ cloud.

1. [PR #128](https://github.com/edutrack-lms/edutrack-lms/pull/128): đã merge
   theo Git tại b018eed; không yêu cầu approve/merge lại.
2. [PR #129](https://github.com/edutrack-lms/edutrack-lms/pull/129): Quân đã
   review c2862b8, báo CI đạt, nhờ chuyển Draft sang **Ready for review**.
   Tú mở Conversation, cuộn tới trạng thái Draft, bấm Ready for review nếu
   chưa thực hiện. Quân hoàn tất approve/merge và chốt SHA. API workspace
   trả Forbidden; chưa coi Ready/merge đã được đổi từ cloud.
3. [#36](https://github.com/edutrack-lms/edutrack-lms/issues/36): mở ô comment,
   dán mục 1 trong [bản nội dung sẵn](SPRINT5_TU_MESSAGES_20261022.md). Với đúng
   hai AC đã cung cấp, bằng chứng cho implementation hiện có đủ căn cứ hoàn tất
   phạm vi DB/transaction; có thể chọn **Close with comment** nếu có quyền và
   quy trình nhóm cho phép. Nếu nhóm chờ Quân chốt, chọn Comment trước. Không
   mô tả các regression mới của #129 là đã merge/CI đạt.
4. [#116](https://github.com/edutrack-lms/edutrack-lms/issues/116): giữ mở.
   Dùng mục 14 của bản nội dung sẵn nếu cần phản hồi review mới; không đăng
   lại mục 2 hoặc yêu cầu chạy lại login/health đã có báo cáo. Snapshot quyền
   đầy đủ và QA/media còn thiếu ghi riêng, chưa suy toàn Sprint 5 đạt.

## 5. Ngày seed và các kết quả chưa thể xác nhận thay An/Tài

Nguồn seed: `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9` (#120). Evidence #124 chứng
minh dữ liệu đã có ở lượt kiểm tra 20/10. Chưa có log thời gian thực thi seed
gốc; ghi **ngày seed thực tế chưa xác nhận**, không lấy ngày fixture 17/10 hoặc
ngày test/merge thay thế. Nếu còn log, bổ sung ngày/giờ/múi giờ và nguồn đã che
credentials; không chạy seed mới để tạo lại bằng chứng lịch sử.

An đã báo cáo chạy UI/Player/Quiz/Dashboard trên Neon bằng role runtime và
baseline khớp trước/sau. Các IDs mới được tiếp nhận trong
[bản ghi An](SPRINT5_AN_ACCEPTANCE_INTAKE_20261022.md). Gói evidence đã review;
ID student chép từ ảnh đã sửa theo JSON gốc. Báo cáo mới của An đã xác nhận
cấp biến/kết nối/health và schema/grants 13 bảng trên runtime mới; tin tiếp
theo báo đã hoàn tất login demo và xóa biến tạm. SHA/evidence và admin
flags/ownership vẫn cần bổ sung; rotation và kiểm tra kết nối sau rotation
theo yêu cầu mới còn chờ thao tác/xác nhận thực tế.
Còn snapshot quyền đầy đủ, video dùng chung và Player/Quiz/Editor/QA của Tài;
db:check/health/login của Tài đã có báo cáo riêng, không còn ghi toàn bộ là chờ.
Thu riêng kết quả từng người; không coi local/CI của Codex là kết quả
của hai máy. Giữ #116 mở cho các phần còn thiếu.
