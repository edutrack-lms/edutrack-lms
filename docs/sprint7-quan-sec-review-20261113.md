# Quân — peer review evidence bảo mật hiện có

Refs #45, #47. Ngày 13/11/2026. Trạng thái: **REVIEWED_WITH_LIMITS**, chưa nghiệm thu toàn bộ SEC-01–08 hoặc đóng #45.

Nguồn: SRS §13, main `59a203c`, source router/read transaction/auth/password, ma trận và [map Tú](sprint7-tu-sec-evidence-map-20261112.md). Đã đối chiếu lại SHA256 report và từng record trong map 126 probes; đây là kiểm evidence lưu sẵn, không phải chạy lại 126 HTTP requests. Số mới của Quân được ghi riêng trong gói Compose.

| SRS | Nhận xét review | Giới hạn còn giữ |
| --- | --- | --- |
| SEC-01 JWT | Middleware verify token rồi tra account active; map 24 ca auth; smoke local 4 GET guest 401 | Chưa thử target triển khai cuối |
| SEC-02 RBAC | Router chặn student; service kiểm course owner/admin trước flag; on/off local đúng 200/503/403/401 | Không suy quyền Backend từ nút UI |
| SEC-03 student object access | 9 course-isolation probes chỉ chứng minh phần actor/course của GET mới; source/tests progress/submission hiện hữu là nguồn bổ sung | 9 probes không tự chứng minh student A không đọc submission/progress B; giữ mapping riêng với integration/E2E hiện hữu, không nhận toàn SEC-03 chỉ từ Analytics |
| SEC-04 instructor ownership | ReadCourse dùng course ID bind parameter và đối chiếu instructor_id; regression mutation ownership/audit giữ nguồn cũ | Smoke Compose mới không chạy mọi mutation trái quyền |
| SEC-05 password/log | Bcrypt cost 12; error CLI mới che private values; report chỉ metadata; credentials ngoài build/repo | Không nhận là đã audit mọi log/history hoặc secrets trên môi trường chung |
| SEC-06 validation/SQL | Query whitelist/integer/enum, UUID; source SQL bind parameters; 59 probes validation; unit guard/comparator mới đạt | Không gọi URI override của CLI là lỗ hổng HTTP sản phẩm |
| SEC-07 CORS/CSRF | Compose UI/API cùng origin; nguồn app Bearer; CORS local của Tú giữ nguyên provenance | Domain target chưa chốt; không tuyên bố đã kiểm cookie-session CSRF |
| SEC-08 Audit | Source/regression course.deleted/published/unpublished, actor/transaction/rollback đã có; runtime local chỉ INSERT audit | Không mở rộng sang role-change/grading-policy chưa có route; không mở lại nghiệm thu S6 |

Bốn GET dùng READ ONLY REPEATABLE READ, trả no-store; source không đổi trong nhánh Compose. Quyền local kiểm trực tiếp bằng has_table_privilege/has_column_privilege, không dựa vào việc dùng DB owner cho ứng dụng. Operator giữ UPDATE(id) thực theo quyết định của Quân; không cấp credential này cho Backend runtime.

Kết luận: phần peer review nguồn/evidence sẵn có của Quân đã thực hiện, không thấy blocker mới trong phạm vi trên. Để tổng hợp #47/#45 vẫn cần đúng revision/target cuối và các case còn thiếu; giữ nguyên giới hạn và không tự đổi toàn bảng thành PASS.

## Bổ sung kết luận peer local — 22/11/2026

Đã đọc mapping Compose local trong `sprint7-tu-peer-qualification-20261118.md` đã merge qua #164, cùng follow-up SEC03/body và SEC07/browser trong `sprint7-tu-independent-completion-20261112.md`. Hai điểm thiếu của bản review 13/11 đã có evidence bổ sung: body isolation và browser fetch thực. Không giữ domain production làm blocker cho target local đã chọn.

Đối chiếu 10 artifact hashes của manifest peer18/11 đều khớp. Backend runtime/migrations không đổi giữa product0304f48 và mainb3173bb (chỉ có test files bổ sung). Regression mới trên PostgreSQL riêng đạt378/378,0fail/skip,line94,53%, gồm course-isolation, audit/rollback và auth/validation. Không nhận là đã chạy mới126 probes hoặc12+1 browser CORS; các kết quả đó giữ đúng nguồn lịch sử.

**Kết luận của Quân: chấp nhận mapping SEC-01–08 cho phạm vi Compose local đã mô tả để đưa vào hồ sơ nghiệm thu.** Không có finding bảo mật sản phẩm mới trong phạm vi review này. Đây là kết luận tài liệu local; chưa tự đăng Approve/đóng #45 hoặc nhận cấu hình rollout chung đã đạt. Tài tiếp nhận map này vào test report cuối, bổ sung actual khi target/domain/secrets thay đổi theo #50/#51. Official số liệu S7 và NFR-05 vẫn có gate độc lập.
