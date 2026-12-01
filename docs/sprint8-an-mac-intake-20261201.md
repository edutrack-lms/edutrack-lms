# An — delta nhận artifact/media và kiểm Mac

Refs #16 #47 #50 #51. Tiếp nhận [cập nhật Quân tại #51](https://github.com/edutrack-lms/edutrack-lms/issues/51#issuecomment-7311378723). Đây là checklist delta hiện hành; giữ nguyên checklist/evidence đã duyệt trong #179.

## Nguồn và trạng thái đã nhận

- #179 đã merge sau [Approve của Quân tại4bc26df](https://github.com/edutrack-lms/edutrack-lms/pull/179#pullrequestreview-6128646715). An38/38,49file Backend/6migrations vẫn là local PC/WSL tại application `94b3f4127e9e34a51236275013eb861c8b98e12f`, không đổi thành execution Mac.
- Qualification candidate mới: `49013ec4c7a17a85c030f6bd6998a26a2b4297cd`, sau merge #176. Git trees backend/frontend/migrations bằng94b3f412. Không chạy lại UI/accepted AB/C/D chỉ để đổi SHA.
- Build ARM64 Quân báo: application49013ec4 + tooling `f8336f9706277e1dd6378448b82997ac9ffe59ec`; checksum/OCI graph hai images đạt tại máy Quân. Manifest được báo có SHA-256 `7c684ab181b6a48dbe403ab1d629d2b014a0e40afadd4b54e567f8a9dc8ac10c`, **verification / deployable=false / chưa deploy**. An chưa nhận hoặc xác minh bytes bundle này; không dùng nó làm release acceptance.
- #178 còn Request changes về runtime env trong repo/parent symlink. Tài sửa, Tú peer; sau delta phải bind lại artifact/manifest và evidence thích hợp. Không bỏ guard hoặc chỉ đổi cờ deployable cho qua.
- Mac hiện có vẫn precheck94b3f412 ở loopback5173, healthy, chưa cutover. Đó không phải deployment của artifact49013ec4/f8336f9.

## Đầu vào cần Quân/Tài chốt trước A04/A05/A07

| Đầu vào | Cần có | Hiện tại |
| --- | --- | --- |
| Artifact | application/tooling SHA sau sửa, manifest checksum, image digests/platform, CI/run/job và peer đúng nguồn; artifact release hợp lệ theo tooling đã review | PENDING |
| Target | alias Mac/người vận hành, deployment receipt và actual image/source/config/DB bindings; Q08/T07/Gate50 theo đúng owner | PENDING_RELEASE_EXECUTION |
| Origin | origin sau cutover/rollback được Quân xác nhận; không dùng loopback máy khác | PENDING_CONFIRMATION |
| Fixture | course/videoLesson/quiz IDs, roles/tài khoản private, student chưa enroll, expected theo dataset đã freeze | PENDING_CONFIRMATION |
| Media | URL hoặc bundle được duyệt, SHA-256/bytes/MIME/duration và reference chấp thuận; không dùng `/fixtures/` release | PENDING_APPROVED_MEDIA |

Các trường trên là intake/reference, không thay phép xác minh của release tooling, runtime inspection hoặc peer. Không nhận report chỉ chứa boolean/nhãn SHA thành bằng chứng deployment.

## Media là delta bắt buộc

`deploy/release/nginx.conf` tại toolingf8336f9 có `location ^~ /fixtures/ { return 404; }`. URL `/fixtures/lesson-120s.mp4` chỉ dùng trong local precheck cũ. **Không mở route này, đổi Nginx hoặc mount file tùy tiện để làm smoke xanh.** Quân/Tài cần chốt media URL/bundle phù hợp, đưa vào artifact/config được review và kiểm actual bytes trước video smoke.

`tests/sprint8/mac-media-preflight.cjs` là helper portable Node22+ chỉ GET, không login/seed/deploy/restore/Docker. Nó:

- Đọc config private ngoài repo, chụp bytes/hash một lần; POSIX yêu cầu0600.
- Template Pending trả exit2, zero HTTP. `APPROVED_MEDIA_INPUT` chỉ nghĩa đầu vào media đã được operator xác nhận, không phải duyệt release hoặc Gate50.
- Kiểm full GET200, expected bytes/SHA-256/MIME; GET `Range: bytes=0-31` phải206, Content-Range đúng total và prefix bytes khớp. Deadline bao cả headers và toàn body; redirect bị từ chối.
- Từ chối `/fixtures/` cùng origin release, kể cả path encode tương đương. HTML SPA200 hoặc server bỏ Range là FAIL.
- Chỉ công bố hash URL/reference và các SHA hợp lệ; không lưu signed URL/query, credential hoặc arbitrary operator metadata. Source trong input được ghi là **declared**, chưa có runtime attestation.
- `MEDIA_CHECK_PASS` chỉ chứng minh bytes/MIME/Range ở lượt GET đó. Luôn `macAcceptance=false`, `releaseAcceptance=false`; vẫn phải kiểm browser decode/play/pause/resume, quyền và peer của A04/A05/A07.

### Quân vận hành trên Mac khi đã có đầu vào

1. Dùng tooling sau sửa/peer và artifact được chấp thuận; chạy gates/deploy theo runbook #178/#50/#51. Helper media không làm bước này.
2. Copy `docs/examples/sprint8-an-mac-media-input.example.json` ra file private ngoài checkout, mode0600 trong thư mục0700. Điền origin/fixture/source và media được duyệt, full hash/bytes/MIME/duration/reference. Không gửi file chứa signed URL/config vào nhóm. Chỉ đổi status thành `APPROVED_MEDIA_INPUT` khi đã có thông tin chấp thuận thực tế.
3. Chạy tại **Mac Quân**, đặt đường dẫn output mới trong thư mục tồn tại:

   ```sh
   node tests/sprint8/mac-media-preflight.cjs /ABS/PRIVATE/media-input.json /ABS/PRIVATE/new-media-report.json
   ```

   Exit0: media component đạt; exit1: FAIL; exit2: input còn Pending, zero HTTP. Đọc report sanitized trước khi công bố. Từ PC An không dùng URL loopback5173 của Mac.
4. Nếu media đạt, chọn đúng videoLesson dùng chính URL/bytes đã kiểm. Chạy browser video metadata/play≥3s/pause/save/resume qua origin Mac. Thay media/duration/URL hết hạn thì kiểm lại phần ảnh hưởng; không dùng video result local cũ cho media mới.
5. Kiểm delta UI/roles/feature-off/responsive khi source/config/gateway ảnh hưởng; không rerun toàn bộ38 hoặc accepted AB/C/D chỉ để đổi ngày. Ghi actual application/tooling/artifact/platform/origin/fixture/expected/actual và người chạy.
6. Gửi Quân/Tài report mới và finding theo route/role/viewport/input/expected/actual/SHA. Chờ peer trước ghi A04/A05/A07 target đạt.

## Bảo toàn backup và các gate chung

- Máy chính Mac Quân, Quân vận hành, **không máy dự phòng**.
- Backup/checkpoint chỉ trên Mac, **giữ đến khi Quân yêu cầu xóa**, không tự xóa/prune/schedule retention. Không chuyển dump/key/config vào Git/nhóm hoặc thiết bị ngoài.
- RPO đúng frozen dataset; RTO mục tiêu≤900giây. 19,4015giây chỉ thuộc warm same-Mac drill cũ, không phải lượt recovery mới hoặc khả năng mấtMac.
- Read-only preflight DB/permissions mới trên Mac không thay restore/release #50/#51. An không chạy mutation/restore trên dataset đã freeze để tự tạo PASS.
- NFR-01 còn FAIL; #46/NFR-05 chưa được đánh giá; #50/#51 còn mở. Media/preflight/health hay local38/38 không tự đóng các gate này hoặc toàn Sprint7/8.
