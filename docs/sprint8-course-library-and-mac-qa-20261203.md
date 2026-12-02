# Thư viện khóa học và QA Mac 03/12/2026

**Cập nhật sau phát hành:** [trạng thái final 03/12](sprint8-final-status-20261203.md) ghi artifact final, Gate50 owner exception, recovery và chuỗi deploy/rollback đã hoàn tất. Nội dung bên dưới giữ nguồn V2/preview tại thời điểm chạy.

Refs #16 #47 #50 #51. Giờ thuyết trình hiện hành: **13:00 ngày 03/12/2026**.

Năm khóa học mới đã được tạo bằng API thật và xuất bản trên DB demo Mac. Mỗi khóa có một module và một quiz published gồm **5 câu single, 4 lựa chọn/câu, 1 điểm/câu, tối đa 3 lượt**. Nội dung nằm trong `scripts/fixtures/course-library-vi.json`:

1. Lập trình Web với HTML, CSS và JavaScript.
2. React từ Cơ bản đến Ứng dụng Thực tế.
3. Python cho Phân tích Dữ liệu.
4. Thiết kế Giao diện UI/UX với Figma.
5. Cơ sở Dữ liệu PostgreSQL và SQL.

Khóa cũ được đổi tên thành “Học Chủ động cùng EduTrack”; chỉ title/description/category thay đổi, không sửa câu hỏi hoặc bài nộp cũ. Quiz lịch sử có bài nộp giữ nguyên số câu và nguồn chấm điểm của nó. Yêu cầu 5 câu được áp dụng cho cả 5 quiz mới.

`CourseCover` hiển thị ảnh bìa SVG theo tên/danh mục đã lưu, không phụ thuộc dịch vụ ảnh ngoài mạng. Dùng chung ở catalog và detail. Nếu có `image` riêng thì ưu tiên ảnh đó; ảnh lỗi có fallback. Ảnh bìa là delta frontend mới, **không nằm trong artifact v2 đã nghiệm thu trước đó**.

## Kiểm tra đã chạy

- Chrome thật trên Mac, origin `http://127.0.0.1:5174`, application `b8898364a5fcc1c71862f9cc10942f38b3a27046`, manifest `044e4daf06f27a207e27b4f5e8498e6a1c4834adb07b1e40dc952472c61b9322`.
- 36 case riêng biệt đạt: guest return, enroll 3 click ở 5 viewport, quiz pass/failed-retake giữ completion, video play/pause/resume/phát hết 120 giây, quyền owner/admin/foreign instructor/student và responsive 360/375/768/1440/1920. 17 case ở attempt 2 + 22 case ở attempt 3, có 3 case lặp; không cộng thành 39 case riêng biệt.
- Hai lỗi runner trước đó được giữ nguyên: chọn thiếu đáp án multiple và locator exact bị thêm chữ tiến độ. Không nhận đây là lỗi chấm điểm/resume của sản phẩm.
- Browser giải mã audio, không mute; Quân xác nhận nghe rõ trong chat. Không dùng waveform/decoded bytes thay cho xác nhận người nghe.
- Cả 5 quiz mới có kiểm API thật: chưa enroll bị 403, chưa lộ đáp án, chọn đúng 3/5 đạt 60% PASS và hoàn thành quiz.
- Sau QA/khởi tạo thư viện, 16 bảng giữ mọi dòng cũ, catalog/role/ACL giữ nguyên. Các lượt kiểm quiz bổ sung và đổi metadata khóa cũ là delta dữ liệu có chủ đích sau ledger đó.
- Preview ảnh bìa mới ở `http://127.0.0.1:5175/courses`, API thật; 5 ảnh/card + detail và 5 viewport đạt. Preview dùng dist mount, **không phải deploy artifact qua pipeline hoặc Gate50 mới**. Origin 5174 vẫn phục vụ artifact v2 cũ.

Bằng chứng: `docs/evidence/sprint8-quan-mac-browser-20261203/`. Không có token/password/config/dump/key trong Git. Tài khoản QA đánh dấu riêng; outsider dành trình diễn vẫn chưa enroll/làm bài/xem video.

## Tái tạo thư viện trên DB demo mới

Không chạy lại trên Mac hiện tại: 5 khóa đã có. Công cụ tạo mới có trạng thái riêng, không reset/delete và không tự retry thao tác HTTP có kết quả chưa rõ.

Chuẩn bị thư mục private 0700 ngoài repository, config 0600 gồm `origin` (HTTP loopback), `instructorEmail`, `credentialFile` (tệp private 0600). Sau đó:

```sh
node scripts/seed-course-library.cjs /absolute/private/config.json /absolute/private/new-state.json --execute
```

Cùng thư mục config/state; nếu state đã tồn tại thì từ chối. Khi lỗi, kiểm state trước mọi thao tác khôi phục. Không đưa state/config thật vào Git hoặc nhóm.

## Gate còn mở

Cần peer độc lập và CI đúng head trước merge delta ảnh bìa; sau đó cắt/promote artifact mới, bind checkpoint/receipt đúng dữ liệu và kiểm delta frontend trên Mac. Backup cũ giữ nguyên đến khi Quân yêu cầu xóa. Snapshot mới của thư viện không được tự nhận là recovery đã chạy hoặc Gate50 đã ký.

NFR-01 login vẫn FAIL với bcrypt 12, 500 request đồng thời, P95 < 500 ms. #46 campaign vẫn 0/6; NFR-05 NOT_EVALUATED. Các kết quả browser/quiz mới không đổi kết luận này và không đủ để ghi toàn Sprint PASS. #51 bao gồm cả nghiệm thu/Test Report, nên không đóng chỉ từ pipeline hoặc ảnh bìa.

## Delta recovery của thư viện mới

Snapshot mới đã được drill trên DB/volume riêng. Attempt 1 FAIL: verifier hardcode tổng audit = 2 dù baseline mới đã có 5 dòng. Đã sửa `scripts/recovery/verify-restored.cjs` và helper `audit-ledger.cjs`: giữ chính xác mọi dòng cũ; chỉ thêm đúng hai status transition của owner/course; từ chối sửa/xóa, sai actor/course, thừa dòng hoặc trùng ID. 9/9 controls đạt.

Attempt 2 PASS đầy đủ 16 bảng/catalog/ACL/preflight và mutation ledger Snapshot+6/Audit+2/Watch+1, 13 bảng khác giữ nguyên. Verification-ready 12.584344583796337 giây; toàn operator 13.456941875163466 giây, same-Mac/cache ấm. Không cộng lượt lỗi thành PASS. Dump/source/image/runtime env giữ nguyên giữa hai attempt; chỉ verifier + helper thay đổi. DB demo gốc không được join hoặc mutate trong drill. Media gốc được bật lại và kiểm hash sau drill.

`library-checkpoint.json` giữ nguyên trạng thái NOT_RUN tại thời điểm chụp; kết quả mới nằm trong `library-recovery/summary.json`. Chưa ký lại receipt cho dữ liệu mới; Tú cần peer đúng head mới trước acceptance. Không thay bằng chứng/receipt lịch sử.
