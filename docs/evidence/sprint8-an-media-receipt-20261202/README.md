# An — tiếp nhận media demo, 02/12/2026

Refs #16 #47 #50 #51.

Đã tiếp nhận ZIP Quân gửi và kiểm độc lập trên PC của An. Đây là bằng chứng nhận file/giải mã offline; chưa thực thi browser, deploy hay rollback trên Mac. Giờ thuyết trình cập nhật: **13:00 ngày 03/12/2026, UTC+07**.

| Kiểm tra tại máy An | Actual | Kết quả |
| --- | --- | --- |
| ZIP | 1.962.580 bytes; đủ 10 tệp | Đạt |
| Checksum theo package | 9/9 tệp khớp, bao gồm MP4 | Đạt |
| MP4 đối chiếu trực tiếp thông báo Quân | 2.047.778 bytes; SHA-256 bên dưới | Đạt |
| Container/stream | 120 s; 320×240; 24 fps; H.264; AAC stereo 48 kHz | Đạt |
| Giải mã toàn bộ | 2.880 video frames; 5.625 audio frames; 5.760.000 samples/channel = 120 s | Đạt |
| Tín hiệu âm thanh | Không rỗng; peak −2,915 dB; RMS −21,303 dB; không quan sát clipping | Đạt trong phạm vi tín hiệu |
| Xem ảnh trích độc lập | 10/30/50/70/90/110 s; nội dung phù hợp, không thấy khung hỏng | Đạt tại sáu mốc |
| Nghe thực tế / browser Mac / UI | Chưa chạy | Pending |

MP4 `edutrack-hoc-chu-dong-120s.mp4`:

```text
198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245
```

Nguồn ZIP:

```text
bff35ce4a524b449a002eefb736b1b671d56cabb63fb2a19146a714f1bf33e5d
```

`receipt.json` giữ checksum từng tệp; `decode-report.json` ghi Python 3.14.7/PyAV 18.1.0 và hash hai script thực chạy. `sender-source/` chứa nguyên bytes hai manifest gửi kèm, được đặt `-text` để giữ hash. Không chạy `create_video.py` trong ZIP. ZIP/MP4 đã nhận giữ trong cache bị Git ignore; không thêm video hay bộ tạo video vào repository.

## Binding Mac đã nhận

`mac-binding-received.json` dẫn đúng bytes các nguồn tại **PR #187, head 319487411da7dec387183a63c991596ca9f0ac6b**. Đây là thông tin nhận từ Quân, không phải lượt chạy Mac của An:

- Application trong image: `7a0547a80015e29e88ba60edba7c86dd97e0cf7c`.
- Manifest promoted Mac: `97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965`.
- Media đã được Quân kiểm: `http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4`.
- Quân đã có full GET 200/hash/bytes/MIME, Range 206/prefix/Content-Range; HEAD 200, POST 405, `/fixtures/` 404. Tái sử dụng đúng nguồn khi cấu hình/bytes không đổi.
- App origin `http://127.0.0.1:5174` là **kế hoạch, chưa deploy** tại head nguồn. Không mở URL loopback này trên PC để coi là target Mac.
- `gate50Approved=false`, `releaseAppStarted=false`, peer target còn chờ. DB preflight PASS không đồng nghĩa Gate50 PASS.
- Chỉ hai `video_assets.storage_url` của release DB riêng đã đổi theo ledger của Quân; có baseline freeze mới. An không ghi DB hoặc thay checkpoint.

Base checkout chuẩn bị của An: `b8898364a5fcc1c71862f9cc10942f38b3a27046`; hai script mới được định danh bằng hash trong report. Không dùng base này làm nhãn application của image. `executionTooling` của lượt Mac tiếp theo phải do người thực thi ghi đúng thực tế.

## Tái tạo offline

Từ repository root, dùng Python có PyAV và Pillow. Receiver chỉ cần thư viện chuẩn; decoder không cần NumPy. Chọn thư mục output mới ở mỗi lần chạy:

```powershell
python tests/sprint8/receive-demo-media.py 'C:/Users/PC/Downloads/EduTrack_Video_120s_320x240_VI.zip' 'frontend/node_modules/.cache/an-media-replay-new/received'
python tests/sprint8/inspect-demo-media.py 'frontend/node_modules/.cache/an-media-replay-new/received/edutrack-hoc-chu-dong-120s.mp4' 'frontend/node_modules/.cache/an-media-replay-new/decoded'
```

Lượt thực tế trong hồ sơ này dùng cache `s8-an-media-receipt-20261202`, không phải thư mục ví dụ `an-media-replay-new`.

Xem [checklist lượt Mac](mac-checklist.md), [mẫu nhắn Quân/Tài](handoff.md) và [mô tả PR](pr-description.md). Không cộng kết quả nhận file vào 38 UI precheck hoặc 17 synthetic helper checks; không chạy lại AB/C/D hay evidence cũ để đổi ngày/SHA. NFR-01 vẫn FAIL, #46 vẫn 0/6 và NFR-05 NOT_EVALUATED theo đầu vào đã nhận.
