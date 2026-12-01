# An — checklist release/demo 01–03/12/2026

Refs #16 #47 #51. Nguồn phân công: sheet `Phân công` A42:J48 và `Mốc bàn giao` A14:F17 của workbook01–03/12. **Target thực Mac Quân, Quân vận hành, không có máy dự phòng**, theo cập nhật user/Quân01/12. Lượt38/38 local của An là precheck riêng; các ô dưới đây để trống tới khi chạy đúng target.

## Trước A04/A05 trên Mac

- [ ] Quân/Tài bàn giao Q08/T07: full application SHA, source/tooling SHA, artifact/image digest từng service, target alias, CI/run/job thật và người vận hành. Hiện candidate được cung cấp là `94b3f4127e9e34a51236275013eb861c8b98e12f`, chưa phải final freeze.
- [ ] Người vận hành xác minh image/runtime bytes/config/ports/volume khớp nguồn đã review; không dùng mutable tag làm định danh duy nhất, không rebuild trong bước deploy release.
- [ ] Frontend/Backend/DB healthy qua origin **trên Mac** `http://127.0.0.1:5173`. Không copy loopback hoặc access file máy khác.
- [ ] Tài khoản instructor/other instructor/admin/student hợp lệ được login/API xác minh. Có student chưa enroll khóa demo. Không tạo role qua localStorage.
- [ ] Course published, video ready120s hoặc media demo đã review, quiz published với mapping/trọng số rõ; media phát và Range/hash đúng. Fixture riêng hoặc nguồn demo đã freeze có chủ đích; không reset accepted dataset/evidence cũ.
- [ ] Password/token/config/dump/key chỉ trong kênh private. Backup/recovery gate #50 do Quân/Tú/Tài chốt trước thao tác deploy/recovery; An không restore hoặc sửa dataset đã freeze.

## A02/A04 — student

- [ ] Guest mở course → Đăng nhập để đăng ký → login → quay lại đúng course, chưa tự enroll.
- [ ] Student bắt đầu Dashboard → Khám phá khóa học → Xem chi tiết → ENROLL NOW, ≤3click và một POST enroll. Có cách nhận biết course demo rõ ràng.
- [ ] Video phát ≥3giây → pause → progress save200 → reload/mở lại resume đúng vị trí; UI không ghi đè về0 khi mới mount.
- [ ] Quiz student không thấy đáp án trước reveal; submit đúng câu3đ/sai câu2đ → score60, passed, quiz completed/course50% khi video còn chưa complete. Dữ liệu khác phải có expected tương ứng, không dùng expected của fixture An cho course khác.
- [ ] Failed retake không xóa completion đã đạt. History/attempt limit/reveal theo contract; không dùng kết quả lần fail để làm giảm best-progress.
- [ ] Nếu cần kiểm retry, trên fixture test riêng: POST201/409 thật + abort một GET detail → TẢI LẠI chỉ GET, không POST lại. Ghi đây là transport control, không lỗi mạng tự nhiên.
- [ ] Học viên không enroll/khác role không xem nội dung cấm hoặc submit/watch thay người khác.

## A05 — instructor/admin và responsive

- [ ] Instructor owner thấy dữ liệu khóa mình; instructor khác bị403 với Analytics/Risk, không có course không thuộc quyền trong selector. Admin truy cập đúng phạm vi.
- [ ] KPI core và các advanced panels hoạt động theo flag. Flag-off trả lỗi safe cho advanced nhưng core/student không hỏng. Chỉ toggle trên target test được operator cho phép, trả lại cấu hình đã freeze sau kiểm.
- [ ] 360/375/768/1440/1920: nav, enroll/start/submit/retry controls không bị che; page không tràn ngang, bảng cuộn riêng. Rà role student/instructor/admin theo các route thực chạy.
- [ ] Cùng source/raw/expected/hash/clock nếu đối chiếu số liệu official. Không chạy lại accepted A/B/C/D chỉ để đổi ngày hoặc nhận số liệu local/demo là official.

## A03/A06 — finding và kiểm lại

```text
Mã việc/case:
Target/origin, route, role, viewport/browser:
Application SHA + tooling SHA + artifact/digest:
Fixture/expected source + hash/clock:
Bước tái tạo và input:
Expected:
Actual:
Ảnh/trace đã loại secret:
Owner sửa, PR/head/CI:
Phạm vi kiểm lại và kết quả:
```

Sửa lỗi chặn flow/quyền/dữ liệu trước. Mỗi sửa có peer và checks phù hợp; chỉ chạy lại phần ảnh hưởng. Nếu không có finding thì bàn giao checklist/evidence, không tạo chỉnh sửa sản phẩm không cần thiết.

## A07 và các mốc 02–03/12

- [ ] 01/12 19:00–21:00: bàn giao Mac demo đúng nguồn, student fresh/media/tài khoản sẵn sàng; ghi pending thực tế cho Tài/Quân. Chỉ chốt release sau Q11/T11/Q12.
- [ ] 02/12 09:00–11:00: diễn tập toàn bài trên **Mac chính**, đủ vai/thời lượng. Phần An: guest/enroll/student → video/quiz/progress → Analytics/Risk và giải thích giới hạn.
- [ ] 02/12 14:00–17:00: phối hợp slide/hỏi đáp và video demo dự phòng nếu nhóm cần; ghi source của video. Không ghi đã kiểm máy thứ hai vì quyết định hiện hành là không có máy dự phòng.
- [ ] 03/12 09:00–11:30: smoke Mac, source/artifact, media/tài khoản, nguồn điện/trình chiếu. Không đổi config/code sát giờ mà không đánh giá phần cần kiểm lại.
- [ ] 03/12 12:00: thuyết trình theo mốc đã giao.

Mac-only backup và RTO≤15phút không tương đương có máy dự phòng hoặc recovery khi mấtMac. Không tự đổi policy hay tuyên bố toàn Sprint/NFR PASS khi các gate còn mở.
