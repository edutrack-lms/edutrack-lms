# Quân — hoàn tất phần độc lập Sprint 7

Refs #47, #45, #43, #44. Bắt đầu 12/11/2026, hoàn tất kiểm local 13/11/2026, giờ Việt Nam. Giữ tên thư mục evidence ngày bắt đầu để không đổi nguồn các ảnh/lượt chạy.

## Kết quả bàn giao

Ứng dụng chạy bằng một lệnh trên PostgreSQL local riêng: Frontend production build, Nginx, Backend và DB thật. Đã kiểm Player/quiz/Dashboard qua trình duyệt, API on/off, quyền runtime/operator và bảo toàn dữ liệu qua restart. Đây là phần Quân có thể làm độc lập; **Sprint 7 chưa đủ điều kiện đóng**.

- Nhánh: `chore/QA-AC-01-sprint7-compose`, nền main `59a203cc1a3a6df8747b2493b6a577bf0540bd15` sau #157.
- Thay placeholder `docker-compose.yml`, thêm Dockerfiles/proxy/launcher/initialize, smoke/read-only DB checker và workflow CI riêng.
- Launcher tạo project/credentials riêng ngoài checkout, không đọc `.env` ứng dụng, chỉ chấp nhận Docker daemon local. Một cổng gateway bind loopback; DB/Backend không publish cổng.
- Chạy nguyên migrations 001–006 chỉ trên volume mới. Runtime không sở hữu schema, không sửa/xóa audit hoặc ghi snapshot. Snapshot operator riêng vẫn có `UPDATE(id)` thực theo policy đã chốt; Backend không giữ credential operator/owner.
- Seed tái dùng demo kỹ thuật hiện có, bảo toàn activity khi chạy lại. Video 120 giây phục vụ cùng origin, không phụ thuộc CDN. Helper duyệt video chỉ nhận đúng fixture local và gọi service lifecycle hiện có.
- Comparator offline chỉ so expected do người khác bàn giao; không tính lại oracle từ implementation. Thiếu expected vẫn PENDING với 0 pass; không tự tuyên bố Sprint 7 đạt khi các assertion đã cung cấp khớp.
- Không đổi mã nghiệp vụ Backend/Frontend, migration, scope Audit/Snapshot/Watch Time hoặc acceptance Sprint 5/6.

## Nguồn và kết quả kiểm

Các lượt chạy dùng main trên cộng source tooling chưa commit, không gán kết quả cho commit tạo sau đó. [Manifest](evidence/sprint7-quan-independent-20261112/verification.json) lưu hash nguồn thực thi và file evidence. Runtime Backend/Frontend/migration trùng Git baseline; dependencies trong image cài qua lockfile.

| Kiểm chứng mới | Actual | Giới hạn |
| --- | --- | --- |
| Guard/harness offline | 76/76, 0 fail/skip; trong đó 14 tests mới cho local launcher/comparator | Không mở DB; không phải coverage toàn app |
| Build Frontend trong image | 76/76 prebuild tests, TypeScript/Vite PASS | Còn cảnh báo chunk >500 kB hiện hữu; không nhận build sạch mọi warning |
| API on | 6 nhóm kiểm đạt: deploy/media, tạo-publish-enroll-progress, quiz, overview, RBAC 4 GET | Số nhóm không phải số HTTP request; progress POST là input tổng hợp |
| API off | 3 nhóm kiểm đạt; 4 GET owner/admin 503 đúng code, student/other 403, guest 401; basic Analytics 200 | Không giả lập error thành empty; không thay full security suite |
| Browser | 6 bước kiểm đạt; đăng nhập, video phát/pause, resume sau reload, quiz, Dashboard bật/tắt | Technical fixture; không phải expected S7-A/B/C/D hoặc ký nghiệm thu UI của An |
| Playback thực | Player resume 28 giây; DB progress 28/23,33%, 1 watch session/28,27 giây; KPI/video row 28,27 giây | Chỉ lượt local này; không tính progress POST của API smoke là playback |
| DB và restart | 16 bảng count/hash trước/sau khớp, 9 kiểm quyền đạt, role flags đúng; progress/watch giữ nguyên | Chỉ project test mới; không đọc/ghi Neon chung |
| Thiếu expected | CLI exit 2, PENDING_EXPECTED, 0 pass, thiếu đủ A/B/C/D | Chưa có official input, loader/actual adapter chưa nối |

JSON/ảnh: [README evidence](evidence/sprint7-quan-independent-20261112/README.md). API on cuối được chạy sau cặp inventory restart nên tạo thêm course/student mới; không lấy inventory cũ làm trạng thái cuối DB.

Đã rà lại ma trận SEC-01–08 và evidence Tú, [kết luận peer review theo phạm vi](sprint7-quan-sec-review-20261113.md). Không phát hiện blocker mới ở source/metadata đã kiểm; còn giới hạn student isolation, log/deployment target và nghiệm thu tổng hợp. Kết quả 126 probes của Tú giữ đúng Backend `0304f48` / runner `298620c`, không gán thành lượt HTTP mới của Quân.

Full Backend/coverage không chạy lại ở lượt này vì runtime không đổi. Nguồn CI #157 và regression tích hợp trước đó giữ nguyên, xem [review #157](sprint7-pr157-review-20261112-536251c.md). Workflow Compose mới chưa có GitHub run; cần push PR và CI thật, không lấy local PASS làm CI PASS.

## Chạy lại

Xem [hướng dẫn Compose](sprint7-local-compose.md). Sau khi Docker đang chạy, từ repo:

```sh
node scripts/sprint7-local.cjs up /absolute/path/edutrack-s7-private
```

Lệnh in URL đã chọn. Mật khẩu demo nằm trong file `demo_password` trong thư mục private, chỉ xem trên máy. Giữ thư mục này đi cùng volume. `down` giữ volume; không có lệnh reset/xóa dữ liệu.

Kiểm tooling không cần DB:

```sh
node --test backend/tests/sprint7-local-control.test.js backend/tests/sprint7-expected-comparison.test.js backend/tests/playwright-install-retry.test.js backend/tests/sprint7-tu-probe-validation.test.js backend/tests/local-test-url.test.js tests/sprint7/load/*.test.cjs
```

Comparator: [protocol và cách gọi](sprint7-expected-harness.md). File examples chỉ mô tả định dạng, cố ý không được nhận là expected chính thức.

## Các bước tiếp theo đã phân định

| Khi nào | Người/phần việc | Điều kiện hoàn tất |
| --- | --- | --- |
| Ngay khi đưa PR này lên | Quân; Tú hoặc An peer review | CI chung + Compose xanh đúng head, review launcher/role/proxy/secret boundaries; ít nhất một Approve chính thức trước merge |
| Linh phản hồi | Linh đồng bộ #152 và bàn giao A/B trước, C/D sau | Raw inputs/alias/công thức/expected độc lập, fixed asOf thực, hash/revision; giải conflict và CI |
| Có expected thật | Quân nối loader/actual adapter, chạy API/DB và phối hợp An UI | Đúng input/time/version; từng case có expected/actual, không relabel clock hoặc lấy output app làm oracle |
| Có UI evidence mới | An + Quân | Responsive, panel states/stale response/Player trên head tích hợp; đối chiếu official data |
| Có raw tải | Tú + Quân | Sáu raw run 100/1000 VU + envelope/monitoring/reset; điều tra NFR-05, sửa theo bằng chứng, đo lại đúng contract |
| Các gói trên đầy đủ | Quân, phụ trách #47 thay Tài | Tổng hợp AC-01–11, ba E2E toàn luồng, SEC map và NFR; peer chốt trước khi đóng issue/Sprint |
| Có target/quyền/backup/RPO/RTO/approval | Tú + Quân, #50 | Rollout theo gate riêng; hiện ROLLOUT_PENDING |

Không tự tạo migration 007, rollout Neon hoặc đóng issue bằng PR này. Mô tả PR dùng `Refs`, không `Closes`.

## Bảo toàn workspace

Trước checkout đã lưu danh sách/hash 176 file untracked và xác nhận không đụng tracked paths của main. Giữ nguyên các báo cáo cũ; chỉ stage tường minh file của lượt này. Kết quả đối chiếu cuối nằm trong manifest; không đưa danh sách private hoặc credentials vào repo. Nhánh local cũ vẫn tồn tại tại `298620c`.

Nội dung PR và tin nhắn nhóm để Quân tự gửi: [bản nháp](sprint7-quan-independent-pr-draft.md).
