# Checklist An/Tài/Quân — media mới và lượt Mac

Trạng thái ban đầu: **PENDING Gate50/peer và release app**, theo #187 tại `319487411da7dec387183a63c991596ca9f0ac6b`. Các ô dưới đây chưa được đánh dấu bởi lượt offline của An.

## Đầu vào đã nhận

| Mục | Giá trị |
| --- | --- |
| Máy/người vận hành | Mac Quân / Quân; không có máy dự phòng |
| Application image | `7a0547a80015e29e88ba60edba7c86dd97e0cf7c` |
| Manifest | `97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965` |
| Media | `http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4` |
| App origin dự kiến | `http://127.0.0.1:5174`; chỉ dùng sau khi operator xác nhận deploy thực tế |
| Course | `1ad2af83-de44-5cd8-a5f0-63ec34066177` |
| Video lesson | `71fc885f-5a86-5b4c-ad85-bae8c8b64848` |
| Quiz | `83aabc33-ad0f-51fb-a39b-0f4806f93f12` |
| Student dự kiến | Alias `outsider`; kiểm prestate cùng Quân trước khi dùng |
| Frozen baseline mới | `8d56dc7b6b2c886a2f1a186497f8878e88fe005dd384723de9d09d47c0d0ba5f` |

Không seed/reset DB để ép lại flow. Quân ghi riêng mutation/delta khi enroll, watch, quiz hoặc thay fixture; không gán hash baseline cũ cho dữ liệu đã đổi.

## Trước lượt browser

- [ ] Tú peer receipt target và Quân xác nhận Gate50 được duyệt.
- [ ] Tài/Quân ghi actual application, executionTooling, manifest, image identities, origin, baseline và thời điểm. Tách SHA tooling khỏi application trong image.
- [ ] Quân deploy bằng runbook đã peer, xác nhận API/gateway khỏe và receipt target; app 5174 hiện chưa thể coi là đã deploy từ hồ sơ nhận.
- [ ] Chốt browser/version, role/alias, viewport và expected cho từng bước. Mật khẩu/token chỉ lấy private tại Mac, không đưa vào ảnh/log/nhóm.
- [ ] Nếu media URL/config/bytes không đổi, dẫn lại bằng chứng GET/Range của Quân tại #187. Nếu đổi hoặc cần kiểm đường phục vụ sau deploy, chạy helper đúng target và lưu report mới; không thay report cũ.

Mẫu input mới: `docs/examples/sprint8-an-mac-media-20261202.example.json`. Đang Pending nên helper không gọi HTTP. Operator sao chép ra file private ngoài repository (mode 0600 trên Mac), điền origin thực, tooling SHA thực, chỉ chuyển `status` thành `APPROVED_MEDIA_INPUT` sau khi binding được duyệt. Chạy từ root checkout trên **Mac**:

```sh
node tests/sprint8/mac-media-preflight.cjs /absolute/private/media-input.json /absolute/private/new-media-http-report.json
```

Helper chỉ kiểm full GET 200, `video/mp4`, đúng 2.047.778 bytes/hash, Range 206 và `Content-Range: bytes 0-31/2047778`/prefix. Helper không xác minh release identity, không phát video, không ký Gate50 và không deploy.

## Browser/UI — An phối hợp Quân vận hành

| Case | Thao tác và expected | Actual/evidence |
| --- | --- | --- |
| Login | Login qua UI bằng actor approved; đúng role và route; không lấy token từ ảnh/log | PENDING |
| Course/enroll | Course ID đúng đầu vào; kiểm prestate alias rồi enroll; trạng thái và quyền đúng sau reload | PENDING |
| Media metadata | Video lesson đúng; browser nhận 120 s và 320×240; không gọi `/fixtures/` | PENDING |
| Âm thanh | Bấm Play bằng thao tác người dùng, unmute/volume > 0; nghe được thuyết minh tiếng Việt và nhạc; ghi xác nhận của người nghe | PENDING |
| Play/pause/resume | CurrentTime tăng khi play, dừng khi pause; resume đúng state/position theo contract khi quay lại lesson | PENDING |
| Quiz | Quiz ID đúng; hiển thị câu/đáp án, submit và kết quả/progress khớp fixture đã duyệt | PENDING |
| Progress/Analytics | Student/instructor đúng quyền; kiểm actual sau watch/quiz; giữ null khác 0 và nguồn số liệu/clock rõ ràng | PENDING |
| Responsive | 1440/768/375 và viewport máy demo thực; không tràn ngang/che controls; nút play/quiz/enroll dùng được | PENDING |
| Error/retry bị ảnh hưởng | Nếu có delta sản phẩm/config, chỉ kiểm lại panel/flow liên quan; ghi route/role/input/expected/actual/SHA | PENDING |

Thời gian dừng/chuyển trang và watch/resume phải được quan sát trên target. Tín hiệu AAC offline không thay việc nghe trên browser. Ảnh sáu khung hình trong gói này là ảnh trích MP4, không phải ảnh màn hình Player trên Mac.

## T07–T09 và bàn giao

- [ ] Quân/Tài thực thi deploy → smoke → rollback theo runbook được duyệt; An hỗ trợ kiểm UI tại các mốc tương ứng.
- [ ] Ghi cả lỗi/attempt và known-good/rollback state thực tế; không tạo receipt PASS khi còn thiếu release trước đó hoặc điều kiện rollback.
- [ ] Giữ backup/checkpoint trên Mac cho tới khi Quân yêu cầu xóa; không prune. RPO theo frozen dataset, RTO mục tiêu ≤900 s; không đổi điều kiện/số đo drill cũ.
- [ ] Bàn giao case pass/fail/skip/pending, ảnh/trace đã che dữ liệu nhạy cảm, timestamps, source và remaining. T07–T09/A04/A05/A07 chỉ kết luận theo lượt Mac thực tế và peer.

Blocker hiện tại thuộc Gate50/peer, target receipt và deployment của Quân/Tài. An đã hoàn thành tiếp nhận media tại PC và có thể kiểm browser khi các đầu vào đó sẵn sàng. Hồ sơ này không chốt #50/#51 hoặc toàn Sprint PASS.
