# Bàn giao #40 và điều kiện rollout — 02/11/2026

Refs #40, #139, #142, #145, #42, #13.

## 1. Phần của Tú đã hoàn thành trên DB test riêng

- Head Backend đã kiểm: `01a3c63f35b0c4ca36d8214911a712592a663925`, đã nhận main `ce7c895ce19372972ec788378278a04435bf41bb`.
- Một migration 006 cuối khớp #142; không đổi 001–005. Đủ scripts `analytics:capture`, `db:preflight`, `db:fixture:s6`.
- Backend local 245/245, 0 fail/skip, coverage dòng 93.75%; probe riêng 40/40 checks. Node 22.23.4/PostgreSQL 14.24 SCRAM.
- Runtime/operator LOGIN riêng không quản trị; preflight role-aware PASS, quyền theo cột/PUBLIC/membership/NOINHERIT đã kiểm. Cả hai thứ tự capture–delete chạy bằng operator và runtime hạn chế, quan sát blocking lock thật, không dùng owner cho delete.
- Policy Quân chốt ngày 01/11: FOR SHARE + operator nội bộ riêng có UPDATE(id); đã chứng minh quyền sửa ID thật trên course chưa bị FK chặn. Policy được chấp nhận không phải bằng chứng đã cấp quyền trên Neon.
- [Gói evidence đã phát hành tại commit 01804c3](https://github.com/edutrack-lms/edutrack-lms/tree/01804c37e1f28f24e36405792d668e6831612e53/docs/evidence/sprint6-tu-db-review-20261102). Không đổi log/manifest của lượt đã chạy để biến thành bằng chứng môi trường khác.

Đối chiếu remote ngày 02/11: main còn ở ce7c895, ref #139 còn ở 01a3c63. Kết quả hiện khớp head được bàn giao. Nếu head thay đổi, xem delta ảnh hưởng DB/quyền trước khi quyết định chạy lại phần nào; không chuyển kết luận sang SHA khác tự động.

## 2. Output checker bàn giao cho Tài / #145

Đối chiếu matrix #145 tại `7a72a7b64beb560544d615b758a6e0f6c4c1ab16` với [12 ca cố ý cấp sai quyền trong probe](https://github.com/edutrack-lms/edutrack-lms/blob/01804c37e1f28f24e36405792d668e6831612e53/docs/evidence/sprint6-tu-db-review-20261102/restricted-roles-probe.json). Đây là thông tin bàn giao; Tú chưa sửa hoặc ghi đè matrix của Tài.

Gọi `C` là check tương ứng với bảng/cột đang kiểm:

| Role và quyền cấp sai | Check C |
| --- | --- |
| Runtime, UPDATE(action) trên audit_logs | `audit_logs:UPDATE(any_column)` |
| Operator, UPDATE(metric_value) trên analytics_snapshots | `analytics_snapshots:UPDATE(any_column)` |
| Operator, UPDATE(title) trên courses | `courses:no_update_except_id` |

| Đường cấp quyền đã chạy | Các check FAIL quan sát được | Kết luận tổng |
| --- | --- | --- |
| Trực tiếp | C | FAIL đúng kỳ vọng |
| PUBLIC | C | FAIL đúng kỳ vọng |
| Membership kế thừa | `no_privileged_membership` và C | FAIL đúng kỳ vọng |
| NOINHERIT, có thể SET ROLE sang role cấp quyền sai | `no_privileged_membership` | FAIL đúng kỳ vọng |

Trong các ca PUBLIC của probe, `no_privileged_membership` vẫn PASS vì không có membership nguy hiểm. Trong các ca NOINHERIT, C có thể PASS ở role hiện tại nhưng checker phát hiện đường SET ROLE nguy hiểm. Vì vậy mục PERM-MEM-01 không nên khẳng định `no_privileged_membership` và check quyền bảng/cột luôn cùng FAIL cho mọi đường cấp quyền. Toàn bộ checker phải FAIL đúng nguyên nhân; lưu từng `checks[].name/pass` thực tế thay vì gán sẵn một bộ output chung.

Baseline quyền đúng PASS. Cấp sai có chủ ý làm UPDATE thực thi được, rồi rollback; thu hồi grant/membership và khôi phục baseline PASS. Probe dùng SET cột = giá trị hằng để không nhầm thiếu SELECT với thiếu UPDATE. Các test Backend khác còn bao phủ mọi cột được bảo vệ và nested NOINHERIT. Không dùng lỗi 42501 của baseline để gọi pha cấp sai là PASS, và không mở quyền thật trên Neon để tái tạo pha cấp sai.

Tài có thể cập nhật phần thực thi độc lập thành PASS-LOCAL kèm đúng head/evidence này sau khi đối chiếu. Phần rollout môi trường đích vẫn PENDING. CI của một PR matrix không thay thực thi quyền của Backend tích hợp.

## 3. Review #139 có thể bàn giao ngay

Nội dung ở [review-comment.md](review-comment.md) chỉ kết luận phạm vi DB/schema/quyền trên SHA 01a3c63. Các số Frontend 54/54 và Playwright 115 của Quân không được nhận thành kết quả chạy của Tú. Việc kiểm dùng technical fixtures và điều chỉnh clock test cho Watch sample; không thay expected chính thức hoặc telemetry browser thật.

Tú đọc nội dung, vào PR #139 → Files changed → Review changes và gửi loại Comment trong lúc PR còn Draft. Đây là bước gửi review, không phải tạo thêm commit. Khi Quân chuyển Ready for review, các finding bắt buộc đã được xử lý và điều kiện nghiệm thu nhóm đã đạt, Tú mới cân nhắc Approve theo đúng phạm vi đã review. Việc đăng review/Approve không được ghi là đã thực hiện nếu chưa có thao tác thực tế trên GitHub.

## 4. Rollout Neon: PENDING, chưa đủ đầu vào

Tú xác nhận ngày 02/11 rằng Quân chưa chốt bước rollout và target. Chưa có môi trường đích được xác nhận hoặc kết nối được bàn giao trong workspace. Không lấy tên DB/role/fixture Sprint 5 hay tên role tạm local để điền thay.

| Đầu vào cần Quân và Tú chốt | Hiện trạng |
| --- | --- |
| Project/branch Neon, database, schema | Chưa xác nhận |
| SHA/code release dùng khi rollout, hash migration 006 | Reviewed head đã biết; SHA áp môi trường chung chưa chốt |
| Các role API runtime đang dùng và operator nội bộ riêng | Tên role môi trường chung chưa xác nhận |
| Owner/runner áp migration và grants, thời điểm thực hiện | Chưa xác nhận |
| Quyền hiệu lực trước thay đổi và cách phục hồi đúng quyền cũ | Chưa kiểm trên target |
| Phạm vi fixture/course được phép smoke test và thao tác ghi | Chưa xác nhận |
| Kết nối riêng owner/runtime/operator qua kênh bảo mật | Chưa bàn giao trong workspace |

Danh sách trên là đầu vào còn thiếu, không phải thông tin cần công khai mật khẩu/URL kết nối lên nhóm. Quân và Tú chốt target/tên role/SHA trước; credentials chỉ qua kênh riêng đã thống nhất.

## 5. Trình tự vận hành sau khi có target được xác nhận

Các bước sau là kế hoạch chưa thực thi trên Neon. Ghi kết quả từng bước theo đúng target; nếu bước nào chưa đạt thì không đánh dấu rollout PASS.

1. **Nhận đúng release và target.** Ghi SHA áp dụng, hash 006, tên database/schema và người thực hiện; xác minh danh tính kết nối owner, runtime, operator riêng. API/browser dùng runtime; operator chỉ phục vụ lệnh nội bộ. Giữ đúng cấu hình transport/TLS và search_path của môi trường đã chốt, không bê cấu hình TCP local sang Neon mặc định.
2. **Đọc trạng thái trước thay đổi.** Kiểm migration/schema hiện có và effective grants/membership của từng role; dùng preflight READ ONLY với target đúng. Không chạy lại 001–005 trên DB đã tồn tại. Bất kỳ mismatch/duplicate/period/FK/counter bất thường cần được owner điều tra, không tự sửa dữ liệu để vượt preflight. Giữ nguyên snapshot Sprint 5 đã được chấp nhận.
3. **Áp đúng migration còn thiếu.** Owner áp 006 đã kiểm bằng runner có ON_ERROR_STOP, theo transaction/lock trong file. Không tự backfill thời gian/counter chưa biết. Nếu transaction lỗi, rollback đúng connection; giữ log lỗi đã lọc secrets.
4. **Review rồi áp grants theo tên role thật.** Dùng template đã chốt, tách khỏi migration. Operator chỉ SELECT nguồn, SELECT/INSERT Snapshot, UPDATE(id) courses; runtime giữ quyền nghiệp vụ cần thiết, Watch Session SELECT/INSERT/UPDATE và Audit INSERT. Không mở UPDATE courses toàn bảng/cột khác hoặc sửa/xóa/truncate bảng được bảo vệ. Nếu quyền sai tới từ PUBLIC/membership/ownership, xử lý theo nguồn cấp đã review, không revoke toàn schema tùy tiện.
5. **Xác minh chỉ đọc sau thay đổi.** Chạy role-aware preflight với mọi runtime cần kiểm và operator: status PASS, permissionsChecked=true; ghi actual current_user của kết nối từng role và source của grants. Schema-only PASS với permissionsChecked=false chưa đủ kết luận quyền. Mật khẩu/token/connection string không nằm trong evidence.
6. **Smoke test được duyệt trên phạm vi QA đích.** Dùng đúng fixture/course được cho phép và đúng role thật để kiểm Backend/health, Watch/Audit và capture/retry. Chỉ ghi các thao tác owner đã thống nhất. Không chạy lại full auto-test, cố ý grant sai PUBLIC/membership, capture–delete phá dữ liệu hay reset fixture trên DB chung; các ca đó đã được chứng minh ở DB riêng.
7. **Lưu evidence sau rollout.** Ghi target, timestamp, release SHA, role, preflight trước/sau, thao tác và trạng thái DB tương ứng đã lọc secrets. Technical fixture không được gọi là ba bộ expected chính thức; counter tổng hợp không được gọi là video tracking thật.
8. **Bàn giao và quyết định nghiệm thu.** Quân/Tú đối chiếu kết quả DB môi trường đích; An/Tài/Linh đối chiếu deliverables riêng. Quân xác nhận các mục còn mở của #40 và cách tách rollout khỏi nghiệm thu code nếu nhóm thay đổi phạm vi. Không tự đóng #40 từ việc merge code hoặc từ bảng checklist này.

Nếu migration thất bại trước COMMIT, rollback DDL/data trong đúng transaction. Nếu đã COMMIT, giữ schema mở rộng/dữ liệu đã phát sinh và cùng owner chọn forward-fix; không tự DROP cột/bảng. Nếu cần phục hồi grants, dùng trạng thái quyền trước thay đổi đã lưu và owner review, không cấp quyền rộng để che lỗi. Không thực hiện thao tác phục hồi môi trường chung từ tài liệu mẫu khi chưa chốt target.

## 6. Trạng thái bàn giao

| Hạng mục | Trạng thái / người tiếp nhận |
| --- | --- |
| Code DB #142 và kiểm độc lập head #139 | Đã hoàn tất trên DB riêng; evidence 01804c3 |
| Policy FOR SHARE/UPDATE(id) | Quân đã chốt; đã kiểm quyền ghi thật |
| Bảng output checker cho matrix | Đã chuẩn bị ở mục 2; Tài đối chiếu/cập nhật #145 |
| Nội dung review #139 | Đã chuẩn bị; chưa xác nhận Tú đã đăng trên GitHub |
| Expected #42, UI/Player/QA tích hợp | Phụ thuộc Linh/An/Tài; tài liệu này không xác nhận hoàn thành thay họ |
| Target và rollout Neon | PENDING; chờ Quân/Tú chốt thông tin mục 4 |
| Issue #40 | Tiếp tục mở cho phần chưa nghiệm thu |

Không có thay đổi production code, test log cũ, grants trên Neon, commit/push mới hoặc review GitHub tự động trong bước chuẩn bị tài liệu này. Mỗi commit phát hành tiếp theo vẫn cần Tú xác nhận trước.
