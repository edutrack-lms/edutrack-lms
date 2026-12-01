# BIÊN BẢN RÚT KINH NGHIỆM SPRINT 7 (RETROSPECTIVE)

- **Thời gian:** Bản tổng hợp cập nhật ngày 28/11/2026 (Nghiệm thu kỹ thuật Sprint 7)
- **Thành phần tham gia:** Linh (PO/BA), Quân (Backend/Điều phối QA), Tú (DB/Security), An (Frontend). *(Ghi nhận Tài vắng mặt tạm thời, Quân tiếp nhận điều phối QA).*
- **Người tổng hợp:** Trần Nguyễn Nhật Linh (M5)

---

## 1. WHAT WENT WELL (ĐIỂM LÀM TỐT)
- **Năng lực phối hợp & Điều phối bù đắp linh hoạt:** Khi thành viên QA (Tài) vắng mặt, nhóm đã nhanh chóng tái cơ cấu: Quân tiếp nhận điều phối QA và Compose, Tú chủ trì chạy tải và bảo mật, An tự thực hiện E2E UI. Dự án vẫn giữ vững tiến độ mà không bị đình trệ.
- **Hiện thực hóa trọn vẹn đề tài Topic 16:** Hoàn thiện toàn bộ các tính năng nâng cao (Advanced Scope) gồm Module completion, Score histogram 5 bins, Video analytics với Drop-off Proxy và Cảnh báo học viên At-risk tường minh mà không làm ảnh hưởng luồng nghiệp vụ lõi.
- **Kỷ luật kiểm thử tải và bảo mật trung thực:** Tú và Quân đã thực hiện preflight đo đạc phần cứng rất chi tiết; không ngụy tạo kết quả kiểm thử tải khi chưa đủ điều kiện runtime, sẵn sàng giữ #46 mở để đo đạc chuẩn mực.
- **Bảo toàn tính toàn vẹn triển khai:** Nghiệm thu thành công AC-11 thông qua Docker Compose local chạy ứng dụng thật với đầy đủ 16 bảng dữ liệu, tách bạch rõ ràng với rủi ro hạ tầng cloud.

---

## 2. PROBLEMS & BOTTLENECKS (VẤN ĐỀ TỒN TẠI)
- **Độ phức tạp của môi trường giám sát tải (k6 & cgroup v2):** Việc thiết lập công cụ đo tài nguyên (`monitor.py`) trên WSL2 gặp vấn đề về đường dẫn Docker socket và phân cấp cgroup, dẫn tới việc chiến dịch tải 1.000 VUs chưa thể hoàn tất trong sprint này.
- **Khối lượng đối chiếu dữ liệu mẫu rất lớn:** Việc tính tay và đối soát 4 bộ dữ liệu Ground Truth đòi hỏi độ tỉ mỉ cực cao (từng dấu chấm phần giây microsecond `.000000Z` và điểm thô 59.995%), gây tốn nhiều thời gian trao đổi giữa PO và Backend.

---

## 3. ACTION ITEMS CHO SPRINT 8 (HÀNH ĐỘNG CẢI TIẾN)
1. **Hoàn tất chiến dịch tải NFR-05 (#46):** Tú và Quân chốt môi trường Linux chuẩn, chạy 3 cặp phép đo 100/1000 VUs để đo mức suy giảm Median P95 $< 20\%$.
2. **Triển khai NFR-01 (#49) & Rollout (#50, #51):** Thực hiện phép đo độ trễ $P95 < 500\text{ms}$ dưới tải **500 request đồng thời** (concurrent requests) theo đúng quy chuẩn SRS NFR-01 và protocol #49 (tách biệt hoàn toàn với bài đo 1.000 VUs think-time 3s của #46).
3. **Đóng gói Đồ án & Chuẩn bị Bảo vệ (#52):** Linh chủ trì tổng hợp báo cáo đồ án cuối kỳ, slide thuyết trình, kịch bản demo và biểu mẫu đánh giá chéo thành viên (Peer Evaluation).