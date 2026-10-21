# Tú — Nội dung sao chép cho GitHub và nhóm

Cập nhật 22/10/2026, giờ Việt Nam. Các đoạn dưới ghi theo kết quả đã có, không
khẳng định SQL Neon, gửi URL mới hoặc nghiệm thu live đã hoàn tất. Hướng dẫn
thao tác từng bước ở [bản hoàn tất](SPRINT5_TU_FINISH_STEPS.md).

## 1. Comment cho issue #36

Mở https://github.com/edutrack-lms/edutrack-lms/issues/36, dán đoạn sau vào ô
comment. Nếu đã đăng mapping này, không đăng trùng. Có căn cứ hoàn tất hai AC
DB/transaction; trạng thái đóng issue theo quy trình nhóm. Không đóng #116.

```text
Đã đối chiếu hai AC #36 với implementation tại main 1c2e0463696925bdf0f5b254ed81725f5cea5eb6:

1. Migration 004 → 005 giữ lịch sử submission/answer/selection/awarded_points; backfill answer_options và rerun không tạo trùng. Có CHECK points > 0 và score NULL hoặc 0–100, kèm test vi phạm ràng buộc và rollback migration.
2. Khi submit, answers/answer_options, submission score, lesson_progress và enrollment dùng cùng client trong một transaction. Lỗi dẫn tới ROLLBACK; có test hiện hữu kiểm tra lỗi progress và retry.

PR #129 bổ sung hai regression đối chiếu toàn bộ snapshot khi lỗi tại progress INSERT và enrollment UPDATE sau khi progress đã ghi. Local Node 24.19.0/PostgreSQL 14.24, DB riêng: 2/2 ca bổ sung đạt; backend main + test mới 204 pass / 0 fail / 0 skip. Đây là kết quả local của nhánh bổ sung, chưa coi là test đã merge hoặc CI mới của main. Lượt review #128 có 202 backend tests local đạt riêng.

Mapping, source và evidence:
https://github.com/edutrack-lms/edutrack-lms/blob/chore/s5-tu-runtime-followup-20261021/docs/SPRINT5_ISSUE36_AC_REVIEW.md
PR bổ sung: https://github.com/edutrack-lms/edutrack-lms/pull/129

Hai AC đã có implementation và bằng chứng tương ứng để hoàn tất phạm vi DB/transaction của #36. Giữ #116 mở cho runtime Neon, baseline và nghiệm thu UI/Player độc lập.
```

## 2. Comment cho issue #116 — có thể đăng theo thông tin hiện tại

Mở https://github.com/edutrack-lms/edutrack-lms/issues/116 → ô comment → dán →
Comment. Đừng chọn Close issue. Nếu đã hoàn thành thêm bước live, bổ sung đúng
kết quả trước khi gửi; không giữ trạng thái "chưa xác nhận" cho việc đã xác nhận.

```text
Cập nhật phần DB/bàn giao của Tú:

- Đã approve #128 tại head 49af414fdf61751eca3bdf609e0468bb39d6ed76. Review độc lập có 202 backend tests local đạt; không thay thế kết quả kết nối trên máy An/Tài.
- Đã mở #129 để review mapping AC #36, hai regression rollback, checker runtime/baseline chỉ đọc và helper chuẩn bị password/URL riêng. Backend main + test mới đạt 204/204 local; chưa coi là CI của main.
- Đã tạo thành công bộ tệp private bằng helper trên Windows sau báo cáo password runtime bị lộ. Bước này chưa đổi password Neon; hiện chưa có xác nhận thực thi SQL, kết thúc phiên cũ, gửi URL mới và kết nối thành công từ cả hai máy An/Tài.
- Role cần xác minh: edutrack_backend_an; database: edutrack_integration. An/Tài cần báo SHA thực tế, DB/role/quyền, health, login student/instructor, fixture IDs riêng và baseline trước/sau. URL/password/token chỉ gửi riêng.
- Nguồn seed: f8f4b24683ca4dd489871bb94fc1e1bddd4007e9 (#120). Evidence #124 ghi nhận dữ liệu đã có ở lượt 20/10/2026. Chưa có log ngày/giờ chạy seed gốc; ngày thực thi seed chưa xác nhận. Không dùng ngày fixture/test/merge để thay thế và không chạy lại seed vào Neon chung.

PR #129: https://github.com/edutrack-lms/edutrack-lms/pull/129
Mapping #36: https://github.com/edutrack-lms/edutrack-lms/blob/chore/s5-tu-runtime-followup-20261021/docs/SPRINT5_ISSUE36_AC_REVIEW.md
Hướng dẫn tiếp tục: https://github.com/edutrack-lms/edutrack-lms/blob/chore/s5-tu-runtime-followup-20261021/docs/SPRINT5_TU_FINISH_STEPS.md

Giữ #116 mở. Chờ review/CI/merge, mốc code Quân chốt và evidence nghiệm thu live; không tính các ca skip/chưa chạy là pass.
```

## 3. Nhắn riêng An và Tài trước khi chạy SQL

Gửi mỗi người một tin. Nếu đã nhắn và hai người đã dừng backend thì không cần
gửi lại. Nếu đã đổi password thành công, chuyển sang mục 4.

```text
Mình đang xử lý đổi mật khẩu role edutrack_backend_an do mật khẩu cũ đã xuất hiện trong chat. Bạn tạm dừng backend đang kết nối Neon giúp mình để mình đổi password và kết thúc các phiên cũ. Khi xong mình gửi URL mới riêng cho bạn.
```

## 4. Nhắn riêng sau khi SQL đổi password và xử lý phiên cũ thành công

Chỉ dùng đoạn này khi đã thực hiện thật. Thay dòng [DÁN...] bằng nội dung file
03 từ đúng bộ private vừa chạy SQL. Không dán URL vào tài liệu này, nhóm hoặc
issue. Tài khoản/mật khẩu demo nhận qua kênh riêng, không dùng password DB.

```text
Mình đã đổi mật khẩu runtime trên Neon và xử lý các phiên kết nối cũ. Đây là URL mới dùng cho backend:

[DÁN NỘI DUNG FILE 03 CHỈ TRONG TIN NHẮN RIÊNG NÀY]

Bạn thay DATABASE_URL trong backend/.env, giữ tham số TLS, để DATABASE_TRANSPORT=auto. Nếu terminal đang có DATABASE_URL cũ thì bỏ biến đó rồi khởi động lại backend. Nhờ xác nhận database edutrack_integration, current_user edutrack_backend_an, quyền runtime, /health và login student/instructor. Ghi SHA code thực tế, IDs dữ liệu thử riêng và baseline trước/sau. Không gửi lại URL/password/token lên nhóm hoặc GitHub.

Hướng dẫn checker/evidence: https://github.com/edutrack-lms/edutrack-lms/blob/chore/s5-tu-runtime-followup-20261021/docs/SPRINT5_TU_FINISH_STEPS.md
```

Nếu SQL kết thúc phiên bị từ chối quyền, nhắn riêng Quân/project admin:

```text
Mình đã đổi password edutrack_backend_an thành công, nhưng câu kết thúc session runtime bị từ chối quyền. An/Tài đã được nhờ dừng backend. Nhờ Quân/project admin chạy câu dưới trên đúng production / edutrack_integration để đóng các phiên runtime cũ. Không cần thay đổi quyền role hoặc khôi phục password cũ.

SELECT pg_terminate_backend(pid) AS terminated
FROM pg_stat_activity
WHERE usename = 'edutrack_backend_an' AND pid <> pg_backend_pid();
```

## 5. Cập nhật trên nhóm, tag Quân

Nội dung hiện tại (nếu đã gửi thông tin này thì chỉ gửi phần cập nhật mới):

```text
@Quân Mình đã approve #128 và mở PR #129: https://github.com/edutrack-lms/edutrack-lms/pull/129

Phần đối chiếu AC #36 và evidence local đã có; nhờ Quân/Tài review #129 và Quân chốt SHA chung sau merge. Mình đang hoàn tất đổi password runtime rồi gửi URL mới riêng cho An/Tài; phần kết nối và nghiệm thu live chưa có xác nhận đầy đủ. Ngày chạy seed gốc chưa có log xác minh. Giữ #116 mở, mình sẽ bổ sung kết quả thật của từng máy và IDs fixture mới khi nhận được.
```

Sau khi thực hiện đổi password/gửi URL, chỉ sửa câu trạng thái tương ứng thành
đã hoàn tất. Không ghi An/Tài đã kết nối hoặc Player đạt nếu chưa có evidence.

## 6. Mẫu báo cáo An/Tài gửi lại

Tú gửi mẫu này cho hai người; mỗi máy có một bản, không gộp kết quả của người
khác thành kết quả của mình. PASS/FAIL/NOT RUN cần phản ánh thao tác thực tế.
Không gửi ảnh đăng nhập chứa password, cookie hoặc token.

```text
Người chạy: An hoặc Tài
Thời gian chạy + múi giờ: điền thực tế (UTC+07:00)
Môi trường: backend/frontend local của người chạy → Neon production
SHA backend:
SHA frontend:
SHA-256 checker runtime:

Database / current_user:
Kết quả role flags, ownership, schema và 13 bảng: PASS / FAIL / NOT RUN
Health: HTTP status + kết quả
Login student: PASS / FAIL / NOT RUN
Login instructor: PASS / FAIL / NOT RUN

Evidence before: link JSON + recordedAt + fingerprint
Evidence after: link JSON + recordedAt + fingerprint
Baseline trước/sau: số liệu, fingerprint khớp hay khác; thiếu before thì ghi rõ

Fixture riêng: người tạo / thời gian / nhãn
Course ID:
Student ID:
Module / lesson / video / quiz / attempt IDs liên quan:

Từng ca kiểm tra: bước thao tác / expected / actual / PASS-FAIL-NOT RUN / link ảnh-log
Player: phát/tua, lưu/mở lại, ngưỡng 90%, giữ hoàn thành, pause, mất mạng/retry
Quiz/Editor/Dashboard: ghi từng ca đã chạy; các ca chưa chạy ghi riêng
Nếu lỗi API: HTTP status / requestId / bước tái hiện (đã che secrets)
```

Mẫu này là hồ sơ còn cần thu, không phải evidence đã có. Tú lưu IDs mới và đối
chiếu baseline; An/Tài thực hiện nghiệm thu UI/Player theo phân công. Tài còn
chịu trách nhiệm các ca QA thiếu; Quân quyết định nghiệm thu tổng thể.
