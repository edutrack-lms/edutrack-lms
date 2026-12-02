# An — chuẩn bị browser sau freeze, tối 02/12

Refs #16 #47 #50 #51.

**V1 đã deploy trên Mac; An chờ R-B và freeze candidate cuối trước khi chạy flow ghi dữ liệu.** Hồ sơ này bổ sung trạng thái mới, giữ nguyên các receipt, checksum, checklist và bằng chứng lịch sử tại #182/#187/#188.

Nguồn hiện hành: [handoff Quân tại #51](https://github.com/edutrack-lms/edutrack-lms/issues/51#issuecomment-7347700387), cập nhật `2026-12-02T13:55:56Z`. `quan-v1-handoff.md` giữ nguyên bytes UTF-8 của body comment; hash nằm trong `source-receipt.json`. Base chuẩn bị: main `55a45fd2ca0f0788b7531f6bc55e8bfc3aab94b2`.

## Đã nhận, không phải execution của An

| Mục | Trạng thái theo Quân |
| --- | --- |
| PR #188 của An | Đã merge; head `fe8d165da5ae3b5770b4618cb9b9d05a9b984fb0` |
| Gate50 v1 | Receipt private mới đã ký sau peer; receipt public lịch sử vẫn `false`, không sửa |
| App Mac | `http://127.0.0.1:5174` đã deploy v1; không còn chỉ là origin dự kiến |
| Application v1 | `7a0547a80015e29e88ba60edba7c86dd97e0cf7c` |
| Execution tooling deploy v1 | `b8898364a5fcc1c71862f9cc10942f38b3a27046` |
| Manifest Mac v1 | `97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965` |
| Deploy/smoke | Attempt 1 dừng do network metadata; attempt 2 PASS; 5/5 health/origin/API checks |
| DB hậu kiểm | 16 bảng/catalog/roles/default ACL không đổi trong lượt deploy v1 |
| Media thực | Cổng 5180; đúng 2.047.778 bytes/hash `198c3322…`; MIME/Range/prefix đạt |
| Release `/fixtures/lesson-120s.mp4` | 404 |
| Browser nghe tiếng/UI | Chưa có lượt Mac của An |

Loopback 5174/5180 thuộc **Mac Quân**. Mở cùng URL trên PC/WSL không kiểm được target này. Không dùng 5 smoke checks, 9/9 checksum offline, 38 UI precheck PC/WSL hoặc synthetic helper checks thay lượt browser Mac.

## Việc đang chờ đúng người

1. Tài build/promote v2 trên ref đã ghim `codex/release-v2-b8898364-20261202`, release `b8898364a5fcc1c71862f9cc10942f38b3a27046`, ARM64, Vite `/api/v1`. An không dispatch trùng.
2. Quân tiếp nhận bundle, xác minh identity/runtime/target và ký Gate50 v2 riêng; receipt/manifest v1 không được dùng thay cho v2.
3. Quân vận hành R-B: v1 → v2 → rollback v1, `dbAction=NONE_NO_RESTORE_OR_DROP`; đối chiếu image/state/DB/schema/ACL/ledger. Nếu đạt, deploy lại v2 và công bố freeze cuối. T08 hiện NOT_RUN theo handoff đã nhận.
4. Sau thông báo freeze/cho phép của Quân, An phối hợp kiểm browser trên chính Mac; lưu source và evidence mới riêng.

Không suy ra hai image giống/khác nhau hoặc runtime tương thích chỉ từ product tree/migrations tree. Chờ identity, runtime delta và target checks thực tế do Tài/Quân bàn giao.

## Checklist An sẵn sàng thực thi

**Trước freeze:** chuẩn bị phiếu, không enroll, mở Player/ghi watch, submit quiz, seed/reset hoặc thay baseline. Alias `outsider` có 0 enrollment/attempt/progress theo prestate Quân báo; đây không phải lần An đọc DB mới.

**Sau freeze:**

- [ ] Quân xác nhận candidate cuối, quyền thực thi flow và actor. Nhận application SHA, executionTooling, manifest và image identities thực dùng; origin, Gate50 receipt reference, fixture/media và baseline/ledger mới nhất.
- [ ] Sao chép `browser-report-template.json` thành report mới, điền phần `actualRun` trước khi kiểm. Không mặc định candidate cuối là v1 hoặc v2 khi chưa có freeze.
- [ ] Ghi browser/OS/version, viewport máy demo và các width 1440/768/375; giữ mật khẩu/token private.
- [ ] Login qua UI; mở đúng course `1ad2af83-de44-5cd8-a5f0-63ec34066177`. Sau khi Quân xác nhận prestate, enroll actor approved và ghi mutation ledger.
- [ ] Mở video lesson `71fc885f-5a86-5b4c-ad85-bae8c8b64848`; media `http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4`, 120 s/320×240. Giữ chặn `/fixtures/`.
- [ ] Play bằng thao tác người dùng; unmute/volume > 0. Người nghe xác nhận có thuyết minh tiếng Việt và nhạc nền, ghi người xác nhận. Tín hiệu AAC offline không thay bước này.
- [ ] Kiểm play/pause/resume và timestamp expected/actual theo contract; ghi route/role/input, source và evidence.
- [ ] Mở quiz `83aabc33-ad0f-51fb-a39b-0f4806f93f12`; submit theo expected fixture đã duyệt. Kiểm kết quả, progress và Analytics đúng quyền với dữ liệu post-flow; giữ null khác 0.
- [ ] Kiểm responsive tại 1440/768/375 và màn hình demo: không tràn ngang/che control; enroll/play/quiz thao tác được. Ghi cả width và height thực.
- [ ] Chỉ kiểm lại phạm vi delta; tái sử dụng accepted A/B/C/D đúng nguồn. Nếu media/config đổi sau freeze, dùng helper #182 trên target với input đã duyệt và output mới; không chạy lại HTTP chỉ để đổi ngày.
- [ ] Chụp ảnh/trace đã che thông tin nhạy cảm; điền actual và PASS/FAIL/SKIP/NOT_RUN theo từng case. Gửi finding theo route/role/viewport/input/expected/actual/SHA.

Các route dự kiến lấy từ `frontend/src/App.tsx`: `/login`, `/courses/:id`, `/student/dashboard`, `/instructor/dashboard`. Video và quiz nằm trong course detail; report vẫn cần ghi actual route lúc chạy.

## Bàn giao và giới hạn

`browser-report-template.json` có **11 case dự kiến, 0 case đã chạy**. Mọi actual/evidence và identity của candidate cuối đang để trống. Không điền PASS từ checksum hoặc kết quả của Quân.

Bàn giao sau chạy: head/SHA, executionTooling, manifest/image identities, freeze/receipt reference, expected source/clock, pass/fail/skip/not-run, ảnh/trace và remaining. An không tự chốt T07–T09 hoặc #50/#51.

NFR-01 vẫn FAIL; #46 vẫn 0/6, NFR-05 NOT_EVALUATED. Backup/checkpoint Mac-only giữ đến khi Quân yêu cầu xóa, không prune. RTO lịch sử giữ đúng điều kiện same-Mac/cache ấm, không cộng lượt sửa mạng/deploy. Thuyết trình **13:00 ngày 03/12, UTC+07**.
