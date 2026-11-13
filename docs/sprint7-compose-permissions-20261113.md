# Quân — sửa permission Compose theo review #159

Refs #45, #47, #159. Nền source `9181cff0ed278e1cdac7ad3af04d7c08e2997d09`; thay đổi chưa commit khi kiểm local. Mã nghiệp vụ Backend/Frontend, migrations001–006 và dữ liệu ứng dụng không đổi.

Tiếp nhận review ngày13/11, hoàn tất kiểm permission sau nửa đêm14/11/2026 giờ Việt Nam. Giữ tên file/thư mục evidence theo ngày bắt đầu, ghi ngày thực thi mới riêng trong verification.

## Finding và cách sửa

Tú đã gửi [Request changes tại9181cff](https://github.com/edutrack-lms/edutrack-lms/pull/159#pullrequestreview-5893302207): COPY giữ mode0700 của public source nhưng owner trong image là root nên runtime UID khác không đọc được; bind mount migrations0700 cũng không cho user postgres đọc. CI và browser trên checkout thông thường trước đó không kiểm điều kiện này.

- Backend image chỉ normalize read/traverse của public source/dependencies tại `/app/backend` và `/app/scripts`. Vẫn chạy non-root, không cấp thêm quyền DB.
- Database image mới kế thừa postgres14-alpine, COPY nguyên SQL001–006 và normalize read/traverse trong `/docker-entrypoint-initdb.d`. Bỏ bind mount migrations của host. Official entrypoint giữ semantics chỉ init khi volume trống.
- Frontend image normalize public static assets/MP4 để worker Nginx đọc được file600 của cùng loại checkout. Không chỉ sửa module Backend rồi bỏ sót media fixture.
- Không chmod host checkout/private directories, không mở quyền secrets, không reset/xóa volume hoặc chạy lại migrations trên DB hiện có.
- Thêm job CI `restricted-checkout` chạy dưới umask077 trên source export directory0700/file0600. Chỉ copy tracked inputs; không lấy báo cáo untracked/private của workspace vào source export.

## Kiểm local mới

Đã chạy **đúng Node block** của job restricted-checkout trong workflow trên macOS/Docker local. Source được export với mọi directory0700/file0600; project/volume test mới, không dùng stack5178 đang chạy hoặc Neon chung. Git metadata tham chiếu checkout9181cff với trackedDirty=true; hash năm file deployment thực thi ghi trong [verification](evidence/sprint7-compose-permissions-20261113/verification.json).

| Kiểm | Actual |
| --- | --- |
| PostgreSQL đọc public SQL | User postgres đọc đủ sáu file001–006 trong image |
| Non-root runtime | Backend UID khác0 access/require password.service.js thành công; initialize/Backend healthy |
| Frontend/media | API smoke xác nhận SPA, health, HTTP206 và SHA256 MP4 đúng |
| API kỹ thuật | 6 nhóm smoke PASS: tạo/publish/enroll/progress, quiz, overview, quyền4GET |
| DB/quyền | 16 bảng và9 privilege checks PASS |
| Down/up cùng project | Count/hash16 bảng trước/sau khớp |
| Credentials | Nội dung sáu file giữ nguyên, private directory0700/file0600 |
| Host source | Sau kiểm vẫn directory0700/file0600, không bị nới quyền |
| Cleanup | Chỉ down project test mới, volume giữ nguyên; stack cũ không bị dừng |

[Kết quả permission](evidence/sprint7-compose-permissions-20261113/permissions.json), [API](evidence/sprint7-compose-permissions-20261113/enabled.json), [before](evidence/sprint7-compose-permissions-20261113/before.json), [after](evidence/sprint7-compose-permissions-20261113/after.json).

Một lượt setup đầu dùng cổng5178 cố định đã bị stack local cũ chiếm nên dừng ở bind port; không phải failure permission/product và không được tính PASS. Giữ log/volume của lượt đó riêng. Job restricted đổi sang launcher tự chọn cổng trống; lượt sau chạy thành công toàn bộ và đã down, giữ volume. Frontend build đầu gồm76 tests/TS/Vite đạt; lượt sau dùng cache khi bytes/context không đổi. Cảnh báo chunk lớn hiện hữu giữ nguyên.

Không chạy lại toàn bộ Backend/coverage/official expected hoặc browser WSL của An. CI GitHub cho patch mới còn chờ push; CI3/3 của9181cff và evidence cũ giữ đúng nguồn. Manifest cũ trong `sprint7-quan-independent-20261112` mô tả source tại lượt9181cff, không dùng để xác nhận bytes của patch mới.

## Bàn giao review

Sau push, gửi Tú head mới và link CI để kiểm lại hai inline findings trước Submit Approve thay Request changes. Bản này thêm một CI job nên cần đủ bốn checks của PR khi workflow đều được kích hoạt. Không tự resolve thread, đăng review hoặc merge.

PR #160 của An có thể Approve riêng theo phạm vi runner/evidence đã review; ba flow hiện có vẫn tại Compose9181cff. Deployment sửa permission có evidence mới ở gói này. Trước merge theo thứ tự #159 rồi #160, đối chiếu main/base và CI mới; không đổi nhãn evidence lịch sử sang commit sau.

Tin nhắn để Quân tự gửi Tú sau push:

Tú ơi, mình đã sửa hai finding permission của #159: public source/SQL được normalize trong image, migrations chuyển sang COPY thay vì bind mount0700; secrets và host checkout giữ nguyên quyền private. Mình cũng xử lý public static MP4 cùng điều kiệnfile600. Ca CI restricted-checkout mới đã chạy local đạt: postgres đọc đủ001–006, Backend non-root require được source, media/API smoke đạt,16 bảng và6 credential giữ nguyên qua down/up. Project test mới đã down và giữ volume; không tác động stack/DB cũ hoặc Neon. Mình gửi head/CI mới để bạn review lại rồi Submit Approve nếu đạt; evidence9181cff vẫn giữ riêng.
