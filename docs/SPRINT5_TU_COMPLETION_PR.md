Refs #36, #116, #128, #130, #131, #132, #133, #134.

Thêm hai regression kiểm tra rollback toàn bộ answers/answer_options,
submission, lesson_progress và enrollment khi lỗi progress INSERT hoặc
enrollment UPDATE; retry sau khi gỡ lỗi commit đủ dữ liệu. Bổ sung mapping
hai AC #36 và checker runtime/baseline dùng cấu hình backend trong transaction
READ ONLY, tách snapshot DB khỏi nghiệm thu HTTP/UI.

Thêm helper Windows chuẩn bị password/URL ngoài repo, công cụ so sánh URL
nhập ẩn và hướng dẫn rotation/bàn giao qua kho bí mật. Helper không kết nối
hoặc tự đổi password trên Neon. Đã review gói An tại 3043276: checksum 41/41,
18 JSON/23 PNG; ghi rõ giới hạn MP4 localhost, CDN và dữ liệu baseline đo được.

Validation local riêng: Node 24.19.0/PostgreSQL 14.24, backend 204 pass/0 fail/
0 skip; SQL rotation/session cleanup kiểm tra bằng SCRAM local. Công cụ so
sánh URL có 38 ca giả lập đạt trên PowerShell 7.4/Linux; Windows ACL chưa có
evidence kiểm tra độc lập. Không gọi đây là thực thi Neon từ PR.

Quân review c2862b8 và báo CI run 39828486285: backend 204/0/0, frontend 30,
lint/build đạt, Playwright 111/4 skip; báo riêng lượt ghép tạm main/#130 local
204/0/0. Nguồn email review, chưa đọc CI qua API; không cộng các lượt hoặc
gán kết quả cho commit tài liệu sau review. Cập nhật tiếp theo chỉ là hồ
sơ/mapping: #128 đã merge main b018eed; REV-05 có source #130/chờ merge,
row đồng bộ #131. Đã đọc/ghi nhận #132 Player local, #133 latest/best và
#134 edge cases; không coi các nhánh đó đã merge hoặc bốn skip đã pass.

An báo runtime/login mới thành công; Tài báo db:check/health/login ở
49af414, Player/Quiz/Editor chưa chạy trên lượt đó. Còn snapshot Neon đầy đủ
admin flags/ownership/quyền 13 bảng sau merge #129, rotation/bàn giao secret
theo log thực tế (An/Tài đã xác nhận dừng, chưa có log áp dụng password mới),
ngày seed gốc chưa có log và QA/media theo phân công. Giữ
#116 mở; không kết luận toàn Sprint 5/C4 đạt. Không thay schema/service sản
phẩm hoặc dữ liệu/quyền Neon trong các thay đổi của PR.
