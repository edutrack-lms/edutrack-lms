## An — nghiệm thu UI độc lập trên Neon, 22/10/2026 (Asia/Ho_Chi_Minh)

Đã chạy frontend/backend từ head PR #125 `bae1560667f6001d898e219c8d8ebfd56fccdce4`; backend kết nối database `edutrack_integration` trên Neon PostgreSQL 17.11 bằng role `edutrack_backend_an`. Kiểm tra `db:check`, `/health`, đăng nhập và các API cần dùng đều thành công. Backend kết nối qua WSS/TLS và HTTPS proxy của cloud environment. Các kết quả dưới đây là **nghiệm thu trình duyệt và API local kết nối Neon**, không phải số liệu CI. Repo không có thay đổi source trong lượt kiểm tra này.

### Dữ liệu trước và sau

- Đọc baseline **trước khi ghi**: course `1ad2af83-de44-5cd8-a5f0-63ec34066177`, 5 học viên, 3 cặp học viên/quiz đã nộp, `averageScore=83.33`, `passRate=66.67%`; progress `new/active/failed/passed/sticky=0/0/50/100/100%`.
- Tạo fixture riêng có nhãn `[AN-NEON-20261022]`: course `dbabcfa8-6bc8-4586-9231-b37800b31e75`, student mới `cc1f72ef-ba4e-47d2-ac49-6e2a3927c666` (`s5.an.verify.20261022.001@example.test`), video lesson `f47a81b8-e0cc-4bbb-b6fc-c4278a63729d`, quiz `d6643743-cc1c-4fad-865f-12b31bcbad48`, video CDN tùy chọn `48b9beab-5aba-4d2e-a76e-b78c308ad67b`. Không nộp bài hoặc thay progress của 8 tài khoản demo gốc.
- Đọc lại sau tất cả thao tác: baseline demo **khớp nguyên vẹn** với dữ liệu trước khi ghi. Khóa học riêng có 1 học viên, 1 cặp đã nộp, điểm cao nhất/trung bình 100, pass rate 100%, course progress 100%, lịch sử 3 lần nộp; kết quả quiz mới nhất là 0 điểm.

### Kết quả theo luồng

| Luồng | Kết quả quan sát được |
| --- | --- |
| Editor | Tạo quiz ở UI, lưu draft, tải lại, sửa, lưu và xuất bản; dữ liệu còn nguyên. Sau khi đã có bài nộp, thao tác sửa bị khóa với HTTP 409 (`req_8f6462b5-bacf-4e97-9978-19e2a9502610`). |
| Quiz/Result/History | Tạm dừng/tiếp tục trong cùng attempt giữ đáp án. Ba lần nộp đạt 50 (trượt, ẩn đáp án), 100 (đạt, hiện đáp án), 0 (trượt sau khi từng đạt); History hiển thị đủ 3 lần và trạng thái hoàn thành đã đạt trước đó vẫn giữ. |
| Player — MP4 120 giây | Phát, tạm dừng và lưu vị trí 2 giây; khi pause hơn 10 giây không phát sinh POST progress; tải lại khôi phục vị trí. Mô phỏng lỗi mạng cho một request progress ở 30 giây: UI báo thử lại, lần kế tiếp lưu vị trí mới nhất 60 giây vào Neon (`req_ae2dbfcf-e2f4-4d7e-addb-5f1200b49701`). Tại 107/120 giây: 89,17%, chưa hoàn thành. Tại 108/120: 90%, hoàn thành (`req_94688400-8cfb-4694-bc59-af2961ea7b5b`). Tua ngược về 20 giây và tải lại: hoàn thành vẫn giữ, vị trí khôi phục 20 giây. |
| Player — MP4 CDN thật | `https://vjs.zencdn.net/v/oceans.mp4` phát và tua được trong Chromium (46,61 giây, không lỗi media). Trong Player của khóa học riêng: phát, lưu 25 giây/54,35% vào Neon (`req_daeeed3f-c341-4ba4-a3a2-42fcf5ce65c7`), tải lại khôi phục 25 giây và giải mã lại khung hình. |
| Dashboard | Student hiển thị 50% khi chỉ quiz hoàn thành và 100% khi video bắt buộc đạt ngưỡng; kết quả quiz mới nhất 0 dù điểm đã từng đạt 100. Instructor hiển thị 1 học viên, 1 cặp nộp, average/pass rate 100%. |

**Giới hạn:** Bài test ngưỡng 90%, pause và retry dùng MP4 thật phục vụ qua `localhost:4174` của máy chạy kiểm thử; URL này chỉ dùng được khi máy đó còn chạy server fixture. Video CDN là fixture tùy chọn và đã kiểm tra phát/tua/lưu/khôi phục trên Neon; chưa chạy riêng ca 90%/mất mạng với video CDN. Lỗi mạng trong ca retry được mô phỏng bằng cách chặn một request progress trong Chromium. Biến `DATABASE_URL` chưa tự xuất hiện trong shell hiện tại sau khi xuất bản environment; lượt chạy này dùng URI bàn giao qua tệp tạm riêng, không ghi vào repo/bằng chứng. Cần xác nhận cơ chế cấp biến ở một cloud runtime mới trước khi coi phần khởi động tự động là hoàn tất.

**Bằng chứng:** `/workspace/an-acceptance/neon-evidence-20261022/` gồm `connection-check.json`, `baseline-api.json`, `post-cdn-api.json`, `student-browser.json`, `player-browser-partial.json`, `player-threshold.json`, `cdn-direct-review.json`, `cdn-player.json`, `dashboard-lock.json`, `editor-browser-api.json` và ảnh tương ứng: `editor-draft.png`, `editor-published.png`, `quiz-result-50.png`, `quiz-result-100.png`, `quiz-result-0-sticky.png`, `quiz-history-3.png`, `player-pause-resume.png`, `player-retry-visible.png`, `player-retry-recovered.png`, `player-107-below.png`, `player-threshold-sticky.png`, `cdn-player-progress.png`, `cdn-player-resume.png`, `student-dashboard-final.png`, `instructor-dashboard-final.png`. Các đường dẫn này là tệp workspace, cần đính kèm riêng nếu muốn người đọc GitHub xem trực tiếp. `manifest.sha256` ghi checksum các tệp JSON/PNG. Đã rà soát không có mật khẩu hoặc URL DB trong các tệp bằng chứng.

Đề nghị giữ issue #116 mở đến khi Tài/Quân đối chiếu kết quả độc lập này với evidence PR #124, xác nhận phần URL video dùng chung và thử lại việc cấp `DATABASE_URL` ở cloud runtime mới. Không suy nghiệm kết quả này thành trạng thái pass của toàn bộ Sprint 5 hoặc CI.
