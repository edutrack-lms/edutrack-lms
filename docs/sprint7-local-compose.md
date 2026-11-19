# Chạy EduTrack local bằng Compose — AC-11

Refs #47, #43, #44, #45. Đây là môi trường local cô lập để kiểm ứng dụng; không là rollout Neon hoặc kết luận toàn Sprint 7 đã đạt.

## Khởi động một lệnh

Cần Docker Engine/Docker Desktop đang chạy, Docker Compose có hỗ trợ `--wait`, và Node.js để chạy launcher. Từ thư mục repo, thay đường dẫn cuối bằng **thư mục riêng ngoài repo**, chưa tồn tại hoặc rỗng:

```sh
node scripts/sprint7-local.cjs up /absolute/path/edutrack-s7-private
```

Launcher tạo credential ngẫu nhiên ở thư mục private (directory 0700, file 0600 trên POSIX), chọn Compose project riêng và cổng loopback. Mặc định thử 5173, nếu đã bận thì chọn cổng trống. Dùng `--port=5178` nếu cần cổng cố định. Kết quả in URL thật để mở; không in mật khẩu/token. Dùng lại đúng thư mục private khi khởi động lần sau để giữ project, credentials và dữ liệu. Đường dẫn Windows có thể dùng đường dẫn tuyệt đối ngoài checkout; Docker Desktop phải cho phép mount thư mục đó.

Lệnh trên thực hiện `docker compose ... up --build --detach --wait`: PostgreSQL 14 tạo DB mới, official entrypoint áp nguyên trạng migrations 001–006 trên volume rỗng; initialize tạo quyền và seed kỹ thuật; Backend chờ initialize thành công; Nginx chờ Backend/DB healthy. Volume đã có dữ liệu không chạy lại migration và seed không reset activity/mật khẩu demo. Schema không đầy đủ thì dừng, không tự nâng cấp/sửa DB cũ.

SQL công khai được copy vào image PostgreSQL, có quyền đọc/traverse cho user postgres; không bind mount thư mục migrations từ checkout. Public Backend source/dependencies và static assets cũng được normalize quyền **trong image** để chạy được khi checkout host là directory0700/file0600. Không chmod checkout hoặc thư mục private trên host. [Bản sửa và evidence permission](sprint7-compose-permissions-20261113.md).

Backend và Frontend build bằng Node 22, dependencies theo lockfile. Frontend production build dùng `/api/v1`; Nginx proxy API/health và phục vụ video test cùng origin. Database/Backend không publish cổng ra host; frontend chỉ bind `127.0.0.1`. Credential dùng Compose secret files; Docker build context loại `.env`, node_modules, báo cáo và private data.

Healthcheck frontend dùng `wget -Y off` tới `127.0.0.1:8080/health` để probe loopback không đi qua proxy được cấp cho container. Chỉ probe này bỏ qua proxy; cấu hình proxy/CA/TLS cho outbound giữ nguyên.

## Đăng nhập và thao tác

Mật khẩu chung của các tài khoản synthetic nằm trong file `demo_password` ở thư mục private. Xem file trực tiếp trên máy; không đưa giá trị vào Git, issue, ảnh hoặc tin nhắn.

| Vai trò | Email kỹ thuật |
| --- | --- |
| Instructor owner | `s5.demo.instructor@example.test` |
| Instructor khác | `s7.local.other-instructor@example.test` |
| Admin | `s5.demo.admin@example.test` |
| Student mới | `s5.demo.new@example.test` |
| Student đang học | `s5.demo.active@example.test` |

Dữ liệu demo tái dùng fixture Sprint 5 đã có, cộng một instructor để kiểm truy cập chéo. Đây **không phải** official expected S7-A/B/C/D. Các kết quả lịch sử Sprint 5/6 không bị sửa hoặc mở lại.

Student mới có thể mở khóa `[S5 DEMO v1] Quiz, progress & dashboard`, phát/pause video local 120 giây, tải lại rồi mở bài để kiểm resume, làm quiz và xem Dashboard. Video 120 giây lấy đúng file test trong repo, không phụ thuộc CDN. POST progress trong API smoke là input kỹ thuật; chỉ lượt phát qua Player mới được ghi là playback thực.

Asset vừa tạo qua editor/API vẫn theo lifecycle `processing` hiện có. Với **đúng video fixture local 120 giây**, operator local có thể dùng:

```sh
node scripts/sprint7-local.cjs review-video /absolute/path/edutrack-s7-private LESSON_UUID
```

Lệnh này gọi lại `reviewVideoAsset` cùng optimistic version hiện có; không thêm HTTP auto-ready và không duyệt URL video bất kỳ.

## Kiểm và dừng

Thư mục chứa report phải tồn tại; mỗi lần dùng tên file output mới để giữ evidence cũ:

```sh
node scripts/sprint7-local-smoke.cjs /absolute/path/edutrack-s7-private /absolute/path/reports/enabled.json
node scripts/sprint7-release-check.cjs /absolute/path/edutrack-s7-private /absolute/path/reports/security-audit.json
node scripts/sprint7-local-db-check.cjs /absolute/path/edutrack-s7-private /absolute/path/reports/db.json
node scripts/sprint7-local.cjs up /absolute/path/edutrack-s7-private --advanced=false
node scripts/sprint7-local-smoke.cjs /absolute/path/edutrack-s7-private /absolute/path/reports/disabled.json --disabled
node scripts/sprint7-local.cjs up /absolute/path/edutrack-s7-private --advanced=true
node scripts/sprint7-local.cjs status /absolute/path/edutrack-s7-private
node scripts/sprint7-local.cjs down /absolute/path/edutrack-s7-private
```

`down` chỉ dừng/xóa container và network của project này; **giữ volume**. Launcher không có lệnh reset hoặc xóa volume. Giữ thư mục private đi cùng volume; không tự sửa credential files. Launcher từ chối repo path, private file symlink/quyền rộng, project sai namespace, checkout khác và Docker daemon remote. Chỉ dùng daemon local qua Unix socket/named pipe.

`local-smoke` tạo tài nguyên mới trong DB này qua API: register, create/publish, enroll, video review/progress/resume, quiz, overview và ownership; không xóa dữ liệu cũ. `local-db-check` đọc trong transaction READ ONLY REPEATABLE READ, ghi count/hash 16 bảng và kiểm quyền hiệu dụng; không xuất raw rows/password hash.

`release-check` dùng đúng project test này để tạo một course synthetic mới, kiểm JWT/ownership của bốn GET, so inventory qua GET, rồi publish/unpublish/delete course vừa tạo và kiểm đúng ba audit event theo actor JWT. Denied/no-op không được thêm event. Inspector audit chỉ đọc bằng owner trong service initialize; không cấp SELECT audit cho Backend runtime. Cần flag bật. Report là smoke kỹ thuật nhỏ, không thay browser CORS/forced rollback/official expected hoặc phép đo tải.

Runtime dùng role không sở hữu schema và chỉ INSERT audit, không UPDATE/DELETE audit hoặc ghi snapshot. Snapshot operator tách riêng, INSERT snapshot và `UPDATE(id)` course theo policy đã chốt; **UPDATE(id) là quyền sửa ID thực**. Backend không được mount credential operator/owner. Đây là grants cho DB local mới, không phải lệnh cấp quyền môi trường chung.

## Evidence và CI

Workflow `.github/workflows/sprint7-local.yml` chạy guard/comparator, build Compose, API smoke, role checks, feature-off và so inventory trước/sau restart. Chỉ upload report đã lược payload, không upload thư mục private. Đây là smoke nhỏ, không thay full load 1.000 VUs, expected độc lập hoặc UI acceptance của An.

Job `restricted-checkout` bổ sung export source với directory0700/file0600 dưới umask077; kiểm đọc đủ sáu SQL bằng user postgres, require source bằng Backend non-root, media Range/hash, API smoke và bảo toàn inventory/credentials qua down/up. Job normal và job restricted dùng project/volume riêng, giữ volume khi dừng.

Job này cũng đặt `http_proxy=http://127.0.0.1:1` và `no_proxy=127.0.0.1,localhost` cho frontend trong bản export test. Proxy loopback không hoạt động giúp tái hiện lỗi của BusyBox wget mà không cần proxy bên ngoài: lệnh cũ phải thất bại, healthcheck thực trong Compose phải thành công và launcher `up --wait` hoàn tất. Các phép kiểm permission/API/persistence chạy với fixture proxy đó; `proxy.json` ghi riêng kết quả. Không sửa môi trường proxy của checkout hoặc Docker client.

Hồ sơ chạy local của Quân: [bàn giao](sprint7-quan-independent-20261113.md). AC-11 có bằng chứng local được review riêng; #47 vẫn cần đủ 11 AC và ba E2E, official expected và các kết luận liên quan.

Tham khảo cơ chế [startup order](https://docs.docker.com/compose/how-tos/startup-order/), [Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/) và [project isolation](https://docs.docker.com/compose/how-tos/project-name/).
