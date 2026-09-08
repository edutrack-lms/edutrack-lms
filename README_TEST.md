# Chiến lược Kiểm thử (Test Strategy) - EduTrack LMS

Tài liệu này định nghĩa quy chuẩn viết test cho toàn bộ nhóm, do M4 (Tài) quản lý.

## 1. Cấu trúc thư mục
- `/tests/unit`: Chứa các Unit Test cho Backend và Frontend.
- `/tests/e2e`: Chứa các Integration/E2E Test chạy bằng Playwright.

## 2. Quy định bắt buộc (Definition of Done)
1. Tỷ lệ bao phủ code (Test Coverage) không được tuột dưới 60%.
2. Code chỉ được Merge khi toàn bộ Test chạy Pass trên GitHub Actions CI.