Tú cập nhật phần Sprint 7 (có Codex hỗ trợ thực thi QA):

- Đã kiểm Backend product `0304f48` bằng snapshot runner `298620c` trên PostgreSQL 14.24 riêng, Node 22.23.4; không dùng Neon và không đổi checkout ứng dụng. Targeted 24/24 và regression 291/291 đạt, 0 fail/skip; coverage dòng 94,53%.
- Bổ sung 126 probe HTTP về auth, owner/admin/student, truy cập chéo khóa, query sai/lặp/nested, flag off và DTO/no-store: đạt. Inventory 16 bảng trước/sau các GET không đổi; preflight runtime/operator và core smoke đạt. Đây là QA kỹ thuật, chưa thay official expected của Linh hoặc nghiệm thu target cuối.
- Đã sửa guard của seeder/EXPLAIN: query trong URI có thể override host của pg dù hostname được kiểm là localhost. Có 27 guard/harness tests đạt. Không sửa Backend của Quân, UI của An hoặc migration 001–006.
- Đã lấy bốn EXPLAIN actual cho overview/videos/quizzes/risk, execution mẫu lần lượt 0,755 / 1,490 / 3,301 / 1,821 ms. Đây không phải P95/load; chưa đủ cơ sở thêm index 007.
- Giữ #46 mở: review trước ghi workload suy giảm 144,33%, Risk 64,83%. Cần tìm lại raw sáu run và monitoring để tiếp tục điều tra; chưa kết luận pool là nguyên nhân duy nhất. Chưa chạy full 1.000 VU mới. Fixture QA đã bị thay đổi có chủ đích, không dùng lại làm baseline sạch.
- #50 vẫn ROLLOUT_PENDING: giữ nguyên backup/restore guards của #150; chờ target, quyền, backup retention, RPO/RTO và phê duyệt rollout. Không thao tác Neon.

Evidence mới đang lưu local tại `docs/evidence/sprint7-tu-resume-20261111/`; report `docs/sprint7-tu-resume-20261111.md`. Chưa commit/push, chưa có CI mới cho thay đổi của Tú.

Nhờ Quân phối hợp xác định nơi lưu raw load/security evidence trước đó; Linh bàn giao official S7-A/B/C/D. Khi freeze QA tổng hợp, Quân/An xác nhận Backend/UI SHA cuối để gắn evidence. Giữ Refs #45 #46 #50 #47; chưa đóng issue bằng kết quả local.
