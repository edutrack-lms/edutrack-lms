# \# Sprint 5 demo seed — ghi nhận kiểm thử local

# 

# Issue: #116

# Baseline: 64dbdac36b1dd5131469ccc747f87c58000b4349

# 

# Ngày kiểm tra: 18/10/2026.

# Môi trường: PostgreSQL local trong Docker, DB test riêng

# edutrack\_s5\_test\_review\_7daddb0.

# 

# Lệnh:

# node --test backend/tests/sprint5-demo-seed.test.js backend/tests/sprint5-demo-seed.integration.test.js

# 

# Kết quả: 10 passed, 0 failed, 0 skipped.

# 

# Đã kiểm tra:

# \- UUID và liên kết fixture nhất quán; điểm/progress/dashboard đúng kỳ vọng.

# \- Chặn nhầm DB và rollback khi lỗi giữa chừng.

# \- Seed đồng thời chỉ tạo một bộ dữ liệu.

# \- Chạy lại giữ nguyên dữ liệu, mật khẩu và hoạt động demo.

# \- Đối chiếu với service Quiz/progress/dashboard thật.

# \- Báo lỗi khi dữ liệu nền bị sửa hoặc thiếu, không tự ghi đè.

# 

# Test tích hợp tạo và dọn schema riêng.

# Ảnh kết quả được đính kèm issue #116.

# 

# Chưa nghiệm thu:

# \- Chạy CLI seed với video thật và bàn giao dữ liệu demo.

# \- DB tích hợp chung.

# \- CI của PR seed và Browser E2E.

