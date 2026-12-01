# An — chuẩn bị demo và kiểm candidate local, 01/12/2026

Refs #16 #47 #51. Phân công nguồn: workbook `Phan_cong_EduTrack_01-03-12-2026.xlsx`, sheet `Phân công`, A42:J48. Người thực hiện: Lê Nguyễn Vạn An.

**38/38 nhóm kiểm local đạt, 0 fail.** Đây là Compose mới riêng tại máy An chạy application candidate `94b3f4127e9e34a51236275013eb861c8b98e12f`. **Chưa chạy trên Mac Quân, chưa phải nghiệm thu release/pipeline hoặc toàn Sprint 7/8.** Không dùng kết quả của Quân làm kết quả An, không replay accepted A/B/C/D.

## A01–A07: đã làm và còn chờ

| Mã | Kết quả tại máy An | Điều kiện còn thiếu |
| --- | --- | --- |
| A01 | Fixture mới gồm course/module/video ready/quiz published, instructor/other instructor/admin và students hợp lệ; giữ một student fresh chưa enroll. Media SHA/Range đạt. | Quân xác nhận fixture/tài khoản/media của Mac; không chuyển URL hoặc credential của An sang Mac. |
| A02 | Guest login return đúng course; enroll từ Dashboard đúng 3 click trên 5 viewport; retry chỉ GET sau POST201/409 thật. | Nếu candidate/config đổi, kiểm lại phần ảnh hưởng qua origin Mac. |
| A03 | Không phát hiện lỗi sản phẩm trong local scope. Chuẩn bị checklist release và evidence; không tạo sửa app không cần thiết. | Peer của Quân/Tài và CI của PR mới sau push. |
| A04 | Precheck local đạt 3 flow kỹ thuật: video play/pause/resume, quiz/result/progress/Analytics và ownership/feature toggle. Kiểm thêm reveal và sticky completion sau failed retake. | Q08 freeze source/artifact và T07 deploy qua pipeline; chạy trên Mac để ký nhận target. |
| A05 | Instructor/admin responsive ở 360/375/768/1440/1920, ownership 403 đúng, admin 200, flag-off không phá KPI/core. | Mac actual smoke và kiểm digest/config đúng release. |
| A06 | Không có product finding cần sửa từ lượt local này. Lỗi locator runner đã sửa và giữ riêng attempt thất bại. | Finding phát sinh trên candidate/release/Mac cần sửa/peer/kiểm lại đúng phạm vi. |
| A07 | Có checklist, media local, tài khoản fresh, mẫu bàn giao và origin local để xem trước. | Mac final smoke, artifact/digest freeze, T11/Q11/Q12. Theo quyết định mới **không có máy dự phòng**; không ghi PASS hai máy. |

Mốc workbook là kế hoạch bàn giao, không phải bằng chứng đã hoàn tất trên target. Không sửa trạng thái trong workbook nguồn. `assignment-source.json` giữ cells/typed dates và hash file đã đọc.

## Source và môi trường thật của lượt này

- Nhánh chuẩn bị: `codex/s8-an-demo-20261201`, base/harness checkout `d8efaa3b6f54708bdd854228037f826182667cd9` (main sau #175). Các runner mới chưa commit tại lúc chạy; hashes nằm trong `checks.json`.
- Application **Frontend + Backend trong Compose** lấy clean checkout PR #176 `94b3f4127e9e34a51236275013eb861c8b98e12f`. Frontend tree giống checkout chuẩn bị; không dùng base SHA của harness làm application SHA.
- Backend Node22.23.5, PostgreSQL14.25, Linux x86_64/WSL2 và Chrome thực. Mac của Quân có môi trường riêng; không nhận phép đo/timing/target equivalence từ local.
- Project local riêng `edutrack-s7-ac11-d76c6738`, origin `http://127.0.0.1:5183`; volume/database mới. Không dùng cổng5173 hoặc config của Mac, không dùng Neon, không reset volumes/evidence cũ.
- `image-source-binding.json` xác minh 49 file Backend được đưa vào image và 6 migration001–006 khớp source. `.env.example` bị `.dockerignore` loại có chủ đích, được ghi rõ. Image IDs cố định được lưu bên cạnh source SHA; tag `latest` không phải định danh duy nhất. Đây là **local build**, không phải release tar/registry digest của pipeline #178.
- Compose build/start và health 3 services đạt; frontend prebuild/test nằm trong quá trình build thành công. Không chạy lại regression Backend433, coverage, NFR hoặc campaign; không gắn số liệu lịch sử vào lượt này.

## Fixture và các phép kiểm

`demo-fixture.cjs` chỉ tạo rows mới qua API; seed role nền do initializer của Compose test mới tạo. Mọi role được kiểm qua login và `/auth/me`. Browser đăng nhập bằng form thật, không nâng role hoặc tạo token giả qua localStorage. `checks.json` lưu accounts synthetic/email, input IDs và expected/actual; không lưu password/token.

Course demo chứa một video120giây ready và quiz2câu có trọng số3/2. Chọn đúng câu3đ, sai câu2đ cho score60/pass; video chưa hoàn thành nên course50%. Failed retake score0 không xóa quiz completion hoặc làm course progress tụt khỏi50%. Trước submit, DTO student không có `isCorrect`. Video play/pause/resume được kiểm trên course mới riêng do ba flow E2E kỹ thuật tạo, save/resume vị trí thật dưới ngưỡng completion.

Trong mỗi viewport360/375/768/1440/1920, dùng student mới chưa enroll: Dashboard → Khám phá khóa học → Xem chi tiết → ENROLL NOW. Bộ đếm trusted clicks đạt3, một POST enroll thật. Guest quay lại đúng course sau login và không tự POST enroll.

Hai ca retry là **controlled transport faults**: sau POST enroll thật201 hoặc409, cố ý abort đúng một GET detail rồi nhấn TẢI LẠI KHÓA HỌC. Các response còn lại đi tới API thật; không fulfill payload giả. Chỉ một POST từ browser mỗi ca. Báo cáo ghi scope riêng, không coi fault injection là lượt mạng tự nhiên trên Mac.

Ba flow dùng lại **bytes không sửa** của `tests/sprint7/ui-supplemental.cjs`, nhưng application, fixture và lượt thực thi là mới. Kết quả này là 3 nhóm kỹ thuật local, không thay 11 AC hoặc full release E2E đã ký nhận. Các cases đều ghi input/expected/actual, route/role/viewport, application SHA và runner binding ở report.

E2E quyền kiểm instructor khác bị403 với overview/risk, admin200; khi flag-off thì admin advanced503, core KPI200 và student course200. Cuối lượt bật flag lại. 10 kiểm responsive instructor/admin dùng dữ liệu thật, chart chờ resize tối đa5giây rồi đo overflow; các bảng rộng được cuộn trong panel.

`A01-FRESH-DEMO-READY` cuối lượt xác nhận account `fresh` vẫn chưa enroll, video ready/quiz published. Password nằm trong file private của Compose. Private fixture `demo-fixture-b3bf7257.json` giữ mapping/teacher question data; không đăng nó hoặc password vào nhóm.

## Target và policy mới của Quân

User bàn giao: máy chính **Mac Quân**, Quân vận hành; **không có máy dự phòng**. Origin Mac `http://127.0.0.1:5173` chỉ có ý nghĩa trên Mac đó, không phải URL để An mở từ PC. User cũng chốt backup Mac-only/noUSB/noexternal, RPO đúng frozen demo dataset và RTO mục tiêu≤15phút. `target-policy.json` ghi quyết định mới thay giả định hai máy trong A07; không tự đặt thêm target/retention hoặc chạy restore/deploy.

#176 còn peer code/contract, pipeline #178 chưa phải release đã nghiệm thu, Q08 chưa freeze SHA/artifact. Recovery19,4015giây và NFR/login findings là evidence riêng của Quân tại #177; không chạy lại, sửa nhãn hoặc nhận thành kết quả của An. Các gate raw biên/SEC/NFR/#50/#51 vẫn theo owner.

## Tái tạo local

Không dùng launcher này để seed/reset target Mac đã freeze. Dành cho WSL test riêng: clean checkout candidate tại `/home/s7an/s8-demo-candidate-20261201`, Docker daemon local, Chrome Windows và `tests/node_modules` Playwright đã cài.

```powershell
# Khởi động lại project/volume An hiện có, giữ nguyên dữ liệu:
wsl -d EduTrack-S7-An-QA -u s7an --cd /home/s7an/s8-demo-candidate-20261201 --exec node scripts/sprint7-local.cjs up /home/s7an/s8-an-demo-20261201 --advanced=true --port=5183

# Tạo fixture + account test MỚI và một output folder mới, không reset lượt cũ:
node tests/sprint8/demo-compose.cjs frontend/node_modules/.cache/s8-an-demo-20261201/new-run

# Khi không dùng, down không xóa volume:
wsl -d EduTrack-S7-An-QA -u s7an --cd /home/s7an/s8-demo-candidate-20261201 --exec node scripts/sprint7-local.cjs down /home/s7an/s8-an-demo-20261201
```

Credentials giữ tại `/home/s7an/s8-an-demo-20261201/demo_password` (0600), thư mục0700; không chụp hoặc gửi nội dung. Mỗi lượt mới ghi private fixture theo suffix, không overwrite fixture cũ. Runtime/harness phải đúng nguồn; runner từ chối dirty/wrong SHA/frontend tree lệch. Đổi source thì chốt lại nguồn kiểm, không gắn evidence này cho SHA mới.

## Lịch sử lỗi runner và giới hạn

Attempt1 dừng ở selector card sau3 kiểm đạt; đó là collection failure, không product PASS hay finding sản phẩm. Card đã dùng `bg-white` nên selector `bg-card` không khớp. Sửa locator theo heading/thẻ tổ tiên đúng DOM; attempt2 mới là lượt38/38 đầy đủ trên fixture mới. `findings.json` ghi tách hai lượt và source hash của runner lỗi, không cộng3 kiểm đầu vào tổng38.

Nhánh này không đổi frontend/backend/migrations hoặc các reports cũ. `verification.json` ghi privacy/source/hash và manifest ảnh. Bổ sung4ảnh `ready-*` bằng `demo-ready-captures.cjs` sau khi lazy chart đã tải xong; `ready-captures.json` ghi nguồn riêng, không thay18ảnh của lượt38checks hoặc cộng thêm acceptance PASS. `private-handling.json` xác minh0700/0600 và không có secret thật trong artifacts công bố.

Checklist để Quân/Tài ký nhận target thực nằm tại `docs/sprint8-an-demo-checklist-20261201.md`; mẫu gửi nhóm trong `handoff.md`.
