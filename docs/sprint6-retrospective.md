# Rút kinh nghiệm Sprint 6

Ngày tổng hợp: 08/11/2026. Người tổng hợp: Quân. Nội dung dựa trên thay đổi và evidence đã ghi nhận trong [Sprint Review](sprint6-review.md); không nhận là biên bản họp có đủ thành viên tham dự.

Refs #138, #139, #141, #142, #143, #145, #146, #147, #50, #51.

## Những cách làm có hiệu quả

- Chốt rõ nguồn Watch Time, raw pass, Completion, current-state/frozen và ba action Audit trước khi nghiệm thu. Dùng chung nguồn metrics cho API/Snapshot nhưng QA tính riêng từ raw DB và expected của Linh.
- Tích hợp đúng một migration 006 cuối của Tú, giữ lịch sử 001–005. Role runtime/operator riêng và kiểm quyền thực thi giúp thể hiện đúng khả năng thật của UPDATE(id), PUBLIC/membership/NOINHERIT.
- Kiểm ba bộ expected qua ứng dụng/API/DB/Snapshot/UI thật, rồi tạo activity mới để kiểm frozen; không chỉ đọc lại seed. Native playback và synthetic counters được ghi rõ nguồn.
- Giữ peer review DB của Tú và evidence Frontend của An theo đúng SHA. Khi Tài không tiếp tục thực thi, Quân tiếp nhận QA và ghi rõ người thực hiện, giữ nguyên đóng góp matrix trước đó của Tài.

## Những điểm làm chậm việc chốt sprint

- Expected chính thức và các gói code/evidence đến ở các PR khác nhau; tài liệu hiện trạng còn giữ các câu chờ đầu vào đã hoàn tất. Cần một biên bản nghiệm thu làm nguồn kết luận chung.
- Việc giữ issue code mở để theo rollout DB khiến trạng thái hoàn thành Sprint 6 khó đọc. Hồ sơ 08/11 chốt nghiệm thu theo AC, chuyển vận hành môi trường chung sang #50.
- Lượt CI official đầu tiên ở head dee6ffc đã pass 255 Backend/54 FE/115 regression nhưng harness provenance dừng vì shallow checkout không có SHA tham chiếu. Đã sửa fetch-depth ở 8c7119f; run 42386152826 pass đủ sáu browser cases. Đây là lỗi cấu hình harness, không phải phát hiện lỗi sản phẩm.

## Hành động chuyển tiếp

| Người phụ trách | Hành động | Đầu ra kiểm chứng |
|---|---|---|
| Quân + Linh | Cập nhật backlog/matrix/Sprint Review cùng PR chốt sprint; giữ source SHA/CI và trạng thái rollout riêng | Hồ sơ không còn chờ #42/#139/Tài sau khi đã hoàn tất |
| Tú + Quân | Theo dõi rollout ở #50, phối hợp #51; xác nhận target, preflight, migration/quyền và smoke test có kiểm soát | Report schema/role và kết quả vận hành trên đúng target, không chứa secrets |
| Quân, phối hợp người thực hiện QA | Tái sử dụng harness official; ghi commit/DB/browser và tách fixture với telemetry | Expected/actual và nguồn evidence đọc được, không cộng số test của các lượt |
| An + Linh + Quân | Giữ chart series/bins, Drop-off/At-risk theo phạm vi Sprint 7 đã có | Contract mới được chốt trước khi mở rộng DTO/UI |

Không tạo lịch hoặc cam kết thời hạn mới trong bản tổng hợp này. Các AC Sprint 5 đã được chấp nhận tiếp tục giữ đóng.
