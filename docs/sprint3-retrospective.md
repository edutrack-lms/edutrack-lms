# BIÊN BẢN RÚT KINH NGHIỆM SPRINT 3 (RETROSPECTIVE)

- **Thời gian:** Cuối Sprint 3
- **Thành phần tham gia:** Cả 5 thành viên (Linh, Quân, Tú, An, Tài)
- **Người tổng hợp:** Trần Nguyễn Nhật Linh (PO/BA)

---

## 1. WHAT WENT WELL (ĐIỂM LÀM TỐT)
- **Thực hiện Contract-First nghiêm túc:** Backend và Frontend đã có tài liệu Contract Freeze (`sprint3-contract-freeze.md`) thống nhất trường dữ liệu trước khi code, giảm thiểu tối đa việc sửa đi sửa lại.
- **Tuân thủ quy trình Review:** 100% PR đều có ít nhất 1 thành viên review và approve trước khi merge vào `main`.
- **Bảo mật và toàn vẹn từ sớm:** Logic kiểm tra quyền sở hữu (Ownership) và RBAC được chặn chặt chẽ ngay từ backend và database, không dựa vào việc ẩn nút ở giao diện.
- **Quản lý Database chuyên nghiệp:** Các file migration được đánh số thứ tự rõ ràng (`001 -> 002 -> 003`), CI chạy migration tự động sạch sẽ.

---

## 2. PROBLEMS & BOTTLENECK (VẤN ĐỀ TỒN TẠI)
- **Issue không tự động đóng:** Một số PR không chèn từ khóa `Closes #ID` trong phần mô tả, dẫn đến việc code đã merge nhưng thẻ Issue trên Kanban vẫn bị treo ở cột In Progress/Review, phải kéo tay.
- **Lệch trường dữ liệu thời gian đầu:** Trước khi văn bản Contract Freeze được ban hành, giữa FE và BE có một số hiểu lầm. `thumbnail_url`).
- **Đồng bộ OpenAPI:** File `openapi-spec.yaml` đôi khi chưa được cập nhật song song ngay khi backend có thay đổi nhỏ về schema.

---

## 3. ACTION ITEMS CHO SPRINT 4 (HÀNH ĐỘNG CẢI TIẾN)
1. **Kỷ luật cú pháp PR:** Bắt buộc mọi PR trong Sprint 4 phải ghi rõ `Closes #<ID>` ở ngay mục 1 của PR template để tự động hóa hoàn toàn quy trình đóng task.
2. **OpenAPI là nguồn sự thật duy nhất (Single Source of Truth):** Khi có bất kỳ thay đổi nào về API Video hoặc Progress, Quân (M2) phải cập nhật OpenAPI trước tiên để An (M1) và Tài (M4) bám theo.
3. **Bổ sung Integration Test sớm:** M4 (Tài) viết test tích hợp Playwright cho luồng xem video và cập nhật tiến độ ngay khi có API contract, không đợi code xong toàn bộ.
4. **Tách biệt module xử lý:** Chuẩn bị sẵn cấu trúc phân tách service rõ ràng khi bước vào Sprint 4 (Media Streaming đòi hỏi xử lý chunked video khác với các API CRUD thông thường).