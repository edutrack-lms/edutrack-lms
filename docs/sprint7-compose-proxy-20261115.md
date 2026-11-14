# Quân — sửa healthcheck proxy của PR #159

Refs #159, #45, #47. Kiểm local ngày 15/11/2026 trên checkout `a6119f43634fe9421226fb745f95a26c8e97ee31` cộng thay đổi chưa commit; hash nguồn thực thi nằm trong [verification](evidence/sprint7-compose-proxy-20261115/verification.json).

## Finding và cách sửa

Tú đã xác nhận hai lỗi permission cũ được sửa, nhưng vẫn Request changes vì BusyBox wget trong frontend dùng `http_proxy` cho healthcheck loopback dù có `no_proxy`. Proxy cloud trả 403 khiến launcher `up --wait` thất bại trong khi gateway từ host trả 200.

Healthcheck đổi thành `wget -Y off -q -O /dev/null http://127.0.0.1:8080/health`. Chỉ probe loopback bỏ qua proxy; không bỏ proxy/CA toàn cục, tắt TLS, đổi endpoint ra Internet hoặc thay quyền runtime/secrets.

## Ca hồi quy và actual local

Chạy đúng Node block của job `restricted-checkout` mới trong workflow. Bản export chỉ lấy tracked inputs, directory0700/file0600; thêm `http_proxy=http://127.0.0.1:1` và `no_proxy=127.0.0.1,localhost` cho riêng frontend trong fixture. Checkout và Docker client không được sửa cấu hình proxy. Proxy loopback không hoạt động thay cho proxy bên ngoài; ca âm tái hiện nguyên nhân routing qua proxy, không nhận là đã tái hiện HTTP403 của cloud.

| Kiểm | Actual |
| --- | --- |
| Launcher gốc `up --build --detach --wait` | Hoàn tất, frontend healthy khi có proxy env |
| Negative control: wget cũ trong cùng container/URL/env | Exit1 |
| Probe lấy từ healthcheck Compose thực | Exit0 |
| PostgreSQL đọc SQL / Backend non-root | Đọc đủ001–006; require source thành công |
| Media / API smoke | HTTP206/hash đúng;6 nhóm API PASS |
| Quyền và persistence | 9 privilege checks; inventory16 bảng và6 credentials giữ nguyên qua down/up |
| Secret modes | Directory0700, sáu file0600 |
| Offline guards/comparator | 14/14 PASS,0 fail/skip |
| Workflow / diff | YAML hợp lệ; Node block chạy thực; git diff --check đạt |
| Bảo toàn workspace | 178 file untracked trước sửa giữ nguyên byte |
| Dọn project test | Đã down project mới, giữ volume; stack/DB cũ vẫn chạy |

Nguồn actual: [proxy](evidence/sprint7-compose-proxy-20261115/proxy.json), [permission](evidence/sprint7-compose-proxy-20261115/permissions.json), [API](evidence/sprint7-compose-proxy-20261115/enabled.json), [before](evidence/sprint7-compose-proxy-20261115/before.json), [after](evidence/sprint7-compose-proxy-20261115/after.json). Raw private files/log của lượt local giữ ngoài repo, không công bố credentials/token. Job CI vẫn là hai job Compose hiện có; thêm proxy regression vào job restricted, không tăng số job.

## Giới hạn và bàn giao

CI GitHub cho patch mới phải kiểm riêng sau push. Lượt local không chạy lại full Backend/coverage, browser E2E của An, official expected S7-A/B/C/D hoặc tải NFR-05. Không sửa mã nghiệp vụ Backend/Frontend, migration001–006 hoặc dùng Neon. Evidence cũ giữ nguyên SHA và kết luận.

Sau khi CI đúng head đạt, Tú kiểm delta proxy rồi Submit Approve thay Request changes nếu đạt. Không tự resolve finding, nhận peer approval hoặc merge thay reviewer. #159 vẫn dùng Refs, chưa đóng #45/#47 hoặc Sprint7.
