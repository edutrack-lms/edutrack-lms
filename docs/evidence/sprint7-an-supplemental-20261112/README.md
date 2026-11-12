# Sprint 7 — kiểm UI bổ sung và ba luồng E2E

Lê Nguyễn Vạn An · 12/11/2026 · Refs #14, #15, #47.

- Main tích hợp `59a203cc1a3a6df8747b2493b6a577bf0540bd15`. UI được build từ checkout `cad4ac005e0df96b91d1818efdd761f0c0c62818`. Git diff xác nhận cây `frontend/` khớp main.
- Backend sản phẩm `0304f480429265034afaf2c07895f4eab33717dd`. Mã backend chạy từ bản xuất `298620c1568baa685b02550ac8a794923be7d363`. Git diff xác nhận mã sản phẩm và migrations 001–006 khớp main.
- PostgreSQL 14.24 cục bộ, schema ngẫu nhiên, Chromium 157.0.8103.51. Dashboard dùng dữ liệu kỹ thuật của runner, asOf cố định `2026-11-09T12:00:00.000Z`. Ba luồng E2E tạo dữ liệu tổng hợp riêng qua API. Log ghi input, expected, actual và hash runner. Ảnh dùng tài khoản thử nghiệm. [Kết quả chi tiết](checks.json)

## Phạm vi dùng lại

| Phạm vi | Bằng chứng trên main `59a203c` |
| --- | --- |
| Bốn DTO, module/histogram, video/quiz và null khác 0 | AN-01–04 |
| Phân trang, bốn bộ lọc risk và summary toàn lớp | AN-05–07 |
| Đổi khóa, phản hồi cũ đến muộn và khóa trống | AN-08 |
| Responsive 375/768/1440 px | AN-09 |
| Quyền, feature-off, KPI còn hoạt động và ca score NULL | AN-10–13 |
| Player · phát, resume, lưu tiến độ và ngưỡng hoàn thành | 13/13 ca Player E2E |

[Lượt A4 trên main, 28/28 ca Dashboard và 13/13 ca Player](../sprint7-an-main-20261112/README.md). [Lượt API thật đầu tiên trên UI `cbcf8e4`](../sprint7-an-live-20261110/README.md).

## Lượt bổ sung trên production build

**11/11 đạt, 0 fail, 0 skip.** Frontend build với `VITE_API_URL=/api/v1`, qua bước prebuild 76/76 test. Trình duyệt mở bản build qua Vite Preview và proxy cùng origin đến API thật.

| Ca | Actual |
| --- | --- |
| PANEL-*-EMPTY · 4 ca | Mỗi panel có thông báo rỗng riêng khi API trả dữ liệu cho khóa trống. |
| PANEL-*-RETRY · 4 ca | Tắt lần lượt đúng một endpoint để tạo 503 thật. Khi bấm thử lại, giữ request để kiểm trạng thái loading và dữ liệu cũ đã ẩn. Sau khi nhả request, panel phục hồi, ba panel còn lại và sáu KPI vẫn hiển thị. |
| E2E-01 | Giảng viên tạo và publish khóa qua API, dùng service review video để chuyển MP4 mẫu sang ready. Học viên enroll qua UI (201), phát/tạm dừng, lưu tiến độ (200) và mở lại đúng vị trí. |
| E2E-02 | Học viên nộp quiz qua UI, đạt 60/100. Tiến độ quiz là 100%, toàn khóa là 50%. Histogram có 1 điểm ở bin `[60,80)`. Bảng quiz hiển thị điểm 60 và tỷ lệ đạt 100%. |
| E2E-03 | Hai giảng viên chỉ thấy khóa của mình, API Analytics/risk chéo khóa trả 403. Admin thấy cả hai khóa. Khi tắt feature, các panel nâng cao báo 503. Sáu KPI và API khóa của học viên vẫn hoạt động. |

Ảnh [video báo lỗi](video-error.jpg), [video đang thử tải lại](video-loading.jpg), [kết quả quiz](e2e-quiz-result.jpg) và [Dashboard admin khi tắt feature](e2e-admin-feature-off.jpg).

## Chạy lại

Dùng PostgreSQL 14 cục bộ với database test `edutrack_s7_an_test`, biến `S7_TEST_DATABASE_URL` và bản xuất backend `298620c` đã cài dependencies theo [hướng dẫn A4](../sprint7-an-live-20261110/README.md#chạy-lại). Đặt `S7_CHROMIUM_PATH` nếu dùng Chrome đã cài. Chạy từ thư mục gốc, với `$handoff` trỏ đến thư mục bản xuất:

```powershell
$env:VITE_API_URL = '/api/v1'
npm --prefix frontend run build
node tests/sprint7/ui-live.cjs $handoff (Join-Path $handoff 'ui-supplemental-results') --supplemental
```

[CI của PR #153](https://github.com/edutrack-lms/edutrack-lms/pull/153/checks) và [CI của PR #157](https://github.com/edutrack-lms/edutrack-lms/pull/157/checks) là nguồn tham chiếu của các PR đã tích hợp. Lượt bổ sung ghi ở đây chạy cục bộ.

## Còn chờ nghiệm thu

- Expected của Linh. Đối chiếu A/B với module và histogram, C với video/quiz, D với risk. Mỗi finding ghi phiên bản input/expected, DTO actual, giá trị UI và ảnh hoặc trace đã che dữ liệu nhạy cảm.
- Compose AC-11. [Compose hiện tại](../../../docker-compose.yml) chỉ chạy lệnh `echo` cho frontend/backend và dùng Node 18. Build frontend cần Node 22 như CI, `VITE_API_URL=/api/v1` tại thời điểm build, phục vụ `dist/` với SPA fallback và proxy `/api/v1` đến backend. Chạy ba luồng qua Compose khi Quân bàn giao các service chạy được. Lượt Vite Preview chỉ xác nhận bản build và cấu hình API cùng origin.
- Giữ #14 và #15 ở trạng thái Refs trong lúc Quân tổng hợp #47 và nhóm chốt các kết quả còn lại.
