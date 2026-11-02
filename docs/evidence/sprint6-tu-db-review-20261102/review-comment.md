Mình đã kiểm độc lập phần DB/quyền tại Backend head `01a3c63f35b0c4ca36d8214911a712592a663925`, có AI hỗ trợ chạy trên workspace cloud. Node 22.23.4/PostgreSQL 14.24 SCRAM, DB local riêng.

- Backend local: 245/245 PASS, 0 fail/skip, coverage dòng 93.75%. Không đổi mã production.
- Migration 001–006 khớp bản đã merge #142; giữ đủ ba scripts. Preflight schema và role-aware đều đạt đúng phạm vi; runtime/operator là hai LOGIN riêng không quản trị.
- Probe riêng 40/40 checks: quyền theo cột/PUBLIC/membership/SET ROLE/NOINHERIT; baseline PASS, ca cố ý cấp quyền sai làm checker FAIL và khôi phục PASS sau thu hồi.
- Runtime thực thi Watch Session/Audit; audit lỗi rollback course delete, quyền sửa/xóa/truncate Audit bị từ chối. Operator capture/CLI/retry/concurrent/frozen đạt, quyền sửa/xóa/truncate Snapshot và UPDATE title bị từ chối. Đã chứng minh UPDATE(id) là quyền sửa ID thật, đúng policy Quân chốt.
- Cả hai thứ tự capture–delete đạt bằng operator và runtime hạn chế, quan sát blocking lock thật; cascade Snapshot và giữ Audit đúng.

Chưa phát hiện blocker trong phạm vi DB/quyền đã kiểm trên SHA này. Kết quả trên là local, tách với CI của Quân; fixture/counter tổng hợp chưa thay expected chính thức #42 hoặc video tracking thật. Chưa áp migration/grants/seed lên Neon chung. #40 tiếp tục giữ mở cho các mục chưa nghiệm thu và bước vận hành riêng.

Gói evidence đã phát hành tại commit `01804c3`:
https://github.com/edutrack-lms/edutrack-lms/tree/01804c37e1f28f24e36405792d668e6831612e53/docs/evidence/sprint6-tu-db-review-20261102

Nhờ Tài lưu ý output từng check của PERM-MEM-01: trong probe này PUBLIC làm check quyền cột FAIL nhưng `no_privileged_membership` vẫn PASS; NOINHERIT có đường SET ROLE làm `no_privileged_membership` FAIL dù check quyền cột ở role hiện tại có thể PASS. Không bắt cả hai cùng FAIL cho mọi đường cấp quyền; log giữ đầy đủ `failedChecks` của từng ca. Baseline đúng vẫn PASS và ca cấp sai chỉ chạy trên DB riêng.

Policy UPDATE(id) đã được Quân chốt. Bước rollout/target/role Neon chưa được chốt, nên trạng thái đó tiếp tục PENDING. Kết luận trên chỉ là review phần DB trên head 01a3c63, chưa phải Approve/merge toàn PR hoặc nghiệm thu Sprint 6.
