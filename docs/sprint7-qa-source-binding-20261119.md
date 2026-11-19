# Sửa source binding trong PR #162

Refs #47, #45, #48. Ngày19/11/2026, Asia/Ho_Chi_Minh. Finding P2 của Tú tại [review5960443229](https://github.com/edutrack-lms/edutrack-lms/pull/162#pullrequestreview-5960443229) được xác nhận trên source `d2f6c07044a028cfc45de6f34e372770212aed85`.

## Vấn đề và hành vi sau sửa

Runner cũ parse raw ở lần đọc đầu rồi mở lại path để hash. Nếu path đổi từ A sang B giữa hai lần đọc, rows A có thể được nạp nhưng report bind hash B; các assertion không phân biệt title vẫn có thể PASS. Expected cũng bị đọc lại cuối lượt để ghi source hash. Đây là lỗi provenance của công cụ QA, không kết luận công thức Backend sai.

Thêm `readPrivateJsonSource`: mở nguồn qua guard private owner/mode0600, parent0700, no-follow, giới hạn16MiB; capture buffer một lần; parse UTF-8 hợp lệ và SHA256 từ chính buffer đó. Runner dùng snapshot cho raw, expected và metadata cuối lượt. Các reader cũ vẫn giữ API text/tail và guard; không thay workload/comparator/ứng dụng hoặc nới DB grants.

Nếu path đổi sau capture, runner dùng nhất quán A/hashA. Nếu expected đã bind hashB trong khi captureA, từ chối trước tạo output/schema/DB. Expected đổi path sau capture vẫn so oracleA và ghi sourceExpectedSha256 của A, không gắn kết quả vào fileB mới.

## Xác minh delta

- **35/35** tests:24guard/comparator/input, gồm3tests mới cho byte snapshot/guards/UTF-8; cộng11load-evidence tests vì helper private IO được dùng chung. Đây là tổng cùng lượt, không cộng thêm vào kết quả regression375 cũ.
- **13 kiểm soát runner integration** trên một DB PostgreSQL14 test mới trong container QA riêng.10controls cũ tiếp tục đạt;3controls mới kiểm rawA/hashA và titleA thực trong DB, chặn A/hashB trước DB, giữ oracle/sourceExpectedSha256 cùng snapshot khi file đổi.
- Fixture/oracle synthetic chỉ kiểm hạ tầng; **zero official S7 passes**, acceptance vẫn PENDING. Chưa dùng #163 để nhận kết quả chính thức. CI đúng head sau push kiểm riêng tại [PR checks](https://github.com/edutrack-lms/edutrack-lms/pull/162/checks), không nhận local là CI.

[Evidence delta](evidence/sprint7-qa-source-binding-20261119/verification.json) ghi checkout nền `d2f6c07` cộng working tree/source hashes tại lúc chạy; không gán kết quả cho commit tạo sau đó. Các nguồn375/375/coverage và campaign inputs18/11 giữ đúng file/hash lịch sử. Helper IO đổi hash ở lượt này nên campaign/collector về sau phải ghi hashes thực tế mới, không sửa nhãn artifacts cũ.

Giữ179file untracked cũ; không reset schema/DB có sẵn, không ghi Neon. DB test mới/schema được giữ cho peer. Không chạy sáu full load, tăng pool, thêm007 hoặc mở rộng phạm vi Sprint5/6. Sau CI và Tú kiểm delta mới quyết định Approve/merge; báo cáo này không tự resolve thread hoặc đăng nhận xét.
