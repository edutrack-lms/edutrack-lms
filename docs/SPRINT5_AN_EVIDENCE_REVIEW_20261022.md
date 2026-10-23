# Tú — Kết quả review gói evidence Neon của An, 22/10/2026

Đã tải artifact qua Git, đọc đủ **18 JSON**, mở và xem đủ **23 PNG**, đối chiếu
checksum và nội dung. Gói nhất quán với phạm vi báo cáo của An; chưa có điểm
chặn về tính toàn vẹn artifact hoặc mâu thuẫn ở các kết quả được kiểm tra.
Đây là review bằng chứng đã cung cấp, không phải lượt chạy browser/API/Neon mới.

**Cập nhật nhận ngày 23/10:** An đã báo runtime mới có DATABASE_URL tự động,
db:check/health thành công và quyền schema/13 bảng phù hợp; tin tiếp theo báo
login demo đã hoàn tất. Tài cũng báo db:check/health/login ở 49af414. Quân
đã ghi nhận review gói và phần quyền/login bổ sung; xem
[trạng thái sau review Quân](SPRINT5_TU_REVIEW_FOLLOWUP_20261023.md).
Không giữ các mục chờ cũ thành yêu cầu chạy lại khi đã có kết quả mới.
Đó là comment mới được tiếp nhận, chưa nằm trong ZIP ngày 22/10 được review
bên dưới; không sửa kết quả lịch sử hoặc gán SHA của gói cũ cho runtime mới.

## 1. Nguồn được ghim và tính toàn vẹn

| Mục | Kết quả |
| --- | --- |
| Nhánh của An | `codex/an-neon-evidence-20261022` |
| Evidence commit | `3043276e48395d0793bd9f2d22212d61bc465312` |
| Application SHA do An ghi | `bae1560667f6001d898e219c8d8ebfd56fccdce4` |
| Main chung khi đối chiếu | `1c2e0463696925bdf0f5b254ed81725f5cea5eb6` |
| ZIP | 3.199.322 byte; SHA-256 khớp chính xác email của An |
| Manifest | **41/41 tệp khớp**, không thiếu/thừa JSON/PNG: 18 JSON, 23 PNG |
| Bản manifest ngoài/trong ZIP | Giống nhau từng byte |
| Bản report ngoài/trong ZIP | Giống nhau từng byte |
| Thay đổi nhánh An so với main | Chỉ thêm ZIP, manifest và report; chưa merge |

SHA-256 ZIP:

```text
5247def66ab7c94dc32f9ee7dd9cc42bb6a72cf864df3d92718f82f8f9f37848
```

Nguồn để reviewer tải/xem:

- [ZIP](https://github.com/edutrack-lms/edutrack-lms/raw/3043276e48395d0793bd9f2d22212d61bc465312/evidence/an-neon-20261022/evidence.zip).
- [Manifest](https://github.com/edutrack-lms/edutrack-lms/blob/3043276e48395d0793bd9f2d22212d61bc465312/evidence/an-neon-20261022/manifest.sha256).
- [Report của An](https://github.com/edutrack-lms/edutrack-lms/blob/3043276e48395d0793bd9f2d22212d61bc465312/evidence/an-neon-20261022/report.md).
- [Bản ghi kiểm tra, checksum từng tệp và phạm vi](evidence/sprint5-tu-an-review-20261022/verification.json).

ZIP có 43 tệp: 41 JSON/PNG được manifest liệt kê, manifest nội bộ và bản report.
Không diễn giải số tệp thành số test CI. Không cần An gửi lại artifact này.

Đã rà text/JSON theo pattern URL DB, JWT/Bearer/API token/private key và các
trường nhạy cảm; không có phát hiện. Đã xem 23 ảnh và không thấy credentials
hiển thị trong nội dung. Kết luận này giới hạn ở các tệp đã review.

## 2. Đính chính và hoàn thiện fixture của An

ID student trong bản tiếp nhận từ ảnh ở commit `09cb596` được chép sai một
đoạn. Đã sửa theo `fixture.json`, `student-browser.json`, Player và API JSON;
đây là sửa hồ sơ, không phải sửa dữ liệu Neon.

| Đối tượng | ID đúng theo JSON |
| --- | --- |
| Course | `dbabcfa8-6bc8-4586-9231-b37800b31e75` |
| Module | `010221b4-20f4-41ad-ae46-c974acad3f97` |
| Student | **`cc1f72ef-ba4e-47d2-ac49-6e2a3927c666`** |
| Student email | `s5.an.verify.20261022.001@example.test` |
| Video lesson bắt buộc | `f47a81b8-e0cc-4bbb-b6fc-c4278a63729d` |
| Video asset 120 giây | `f8d0ec72-6a5a-450b-8f5c-a64051256a87` |
| Quiz lesson | `e681d35e-9941-41b9-869c-6616e59f9869` |
| Quiz | `d6643743-cc1c-4fad-865f-12b31bcbad48` |
| Lesson CDN tùy chọn | `48b9beab-5aba-4d2e-a76e-b78c308ad67b` |
| Video asset CDN | `71181abb-4e7f-483b-a45b-610b7a580b48` |
| Attempt 1 — 50 điểm | `072b3d4a-aa39-4e08-816a-12876e348172` |
| Attempt 2 — 100 điểm | `9367b531-4edc-4647-af06-ceff7ff02c01` |
| Attempt 3 — 0 điểm | `e3250d67-6bdf-4721-b164-25635dd463ce` |

Nhãn: `AN-NEON-20261022`. `fixture.createdAt` là
`2026-10-21T17:17:45.368Z` = **00:17:45.368 ngày 22/10/2026 UTC+07**.
Giữ nguyên fixture để nhóm review; không reset hoặc nộp thêm lên fixture này.

## 3. Kết quả đối chiếu nội dung

| Phạm vi | Kết quả review | Nguồn chính |
| --- | --- | --- |
| Kết nối | DB `edutrack_integration`, role `edutrack_backend_an`, không CREATE schema; health HTTP 200/OK | `connection-check.json`, `db-role.json` |
| Login/quyền ghi qua API | Identity instructor/student và các thao tác tạo course/module/lesson/student/quiz, submit/progress có kết quả phù hợp | `baseline-api.json`, `fixture.json`, `student-browser.json`, Player JSON |
| Baseline trước/sau | Toàn bộ body analytics gồm năm học viên giống nhau ở trước thử, sau quiz, sau Player và sau CDN; metrics/progress khớp tham chiếu #124 | `baseline-api.json`, `after-quiz-api.json`, `final-api.json`, `post-cdn-api.json` |
| Editor | Ảnh draft/published/locked phù hợp log API tạo/lưu/publish và HTTP 409 sau có bài nộp | `editor-browser-api.json`, `dashboard-lock.json`, 4 ảnh Editor |
| Quiz | Single + multiple; ba lượt 50/100/0, reveal false/true/true; History mới nhất trước 0/100/50, đúng ba submission IDs | `student-browser.json`, `final-api.json`, 4 ảnh Quiz |
| Pause/resume/retry | Lưu 2 giây, pause >10 giây không POST mới; reload về 2; chặn request 30 rồi lưu vị trí mới nhất 60 | `player-browser-partial.json`, các ảnh pause/retry |
| Ngưỡng/sticky | 107/120 = 89.17%, chưa completed; 108/120 = 90%, completed; tua 20/reload vẫn completed và lastPosition=20 | `player-threshold.json`, ảnh below/sticky/final |
| Dashboard | Student từ 50 lên 100%, latest score vẫn 0; Instructor 1 học viên, 1 cặp nộp, average/pass=100% theo best score | `after-quiz-api.json`, `post-cdn-api.json`, ảnh dashboard |
| CDN | Video phát/tua, lưu 25 giây và reload về 25; metadata 46.613333 giây, asset DB 46 giây nên percent=25/46×100=54.35% là nhất quán | `cdn-direct-review.json`, `cdn-player.json`, `post-cdn-api.json`, 3 ảnh CDN |

Baseline tham chiếu: 5 học viên, 3 cặp đã nộp, averageScore=83.33,
passRate=66.67%; progress new/active/failed/passed/sticky=0/0/50/100/100.
Thời điểm before: **00:15:28.308**, after CDN: **00:41:23.604**, ngày
22/10/2026 UTC+07. Chỉ kết luận body analytics và số liệu/tiến độ được đo khớp;
không có fingerprint đầy đủ của DB hay lượt đọc lại mọi tài khoản/attempt sau thử.

31 phép đối chiếu nội dung/metadata/artifact trong bản ghi đều đạt. Đây là các
phép kiểm tra review, không phải 31 test ứng dụng mới, không cộng vào CI 111/4
hoặc các lượt backend local 202/204.

Các cây backend/frontend/migrations/scripts của SHA An chạy giống main chung
1c2e046; một số test E2E/tài liệu khác nhau. Giữ nguyên application SHA trong
evidence, không đổi nhãn thành đã chạy main hay yêu cầu chạy lại toàn bộ chỉ
vì SHA khác nhau. Nếu Quân chốt SHA mới, đối chiếu diff rồi kiểm tra phần ảnh hưởng.

## 4. Những gì gói này chưa xác minh

| Phần còn thiếu | Vì sao chưa đủ | Việc tiếp theo / người thực hiện |
| --- | --- | --- |
| URL video dùng chung | MP4 120 giây ở `localhost:4174`; CDN chỉ smoke phát/tua/lưu/khôi phục, chưa có ca CDN 90%/retry | An/Tài/Quân chốt media dùng chung; dùng fixture riêng khi bổ sung ca |
| Cấp DATABASE_URL ở runtime mới | `runtimeDatabaseUrlInjected=false`; run thành công dùng URI từ tệp riêng | An/Quân cấu hình secret/env trong môi trường chạy mới rồi xác minh lại DB/role/health/login; không in URL |
| Ma trận quyền đầy đủ | `db-role.json` có danh tính và CREATE schema=false; không có toàn bộ admin flags, inherited ownership, bốn quyền trên 13 bảng | An/Tài chạy checker read-only bằng cấu hình backend và đính kèm JSON |
| QZ-REV-05 còn quota | Fixture maxAttempts=3; chuỗi 50/100/0 đã hết lượt ở lần trượt sau khi đạt, nên chưa phân biệt được điều kiện còn quota | Tài dùng fixture mới: lượt 1 đạt, lượt 2 trượt, còn lượt 3, kiểm tra reveal=true |
| Bốn skip QA | Duration 100/1000/7/11/333; dropped enrollment; processing/failed giữ progress và ẩn URL; course draft theo vai trò chưa có đủ trong gói | Tài đối chiếu test hiện có rồi bổ sung; không đổi skip thành pass |
| Browser E2E tự động / Dashboard đủ mẫu số | Evidence thủ công hỗ trợ hành vi nhưng không thay thế test/CI trên các tập dữ liệu theo phân công | Tài/Linh cập nhật matrix theo đúng nguồn và SHA |
| Ngày seed gốc / rotation | Không có log seed gốc hoặc bằng chứng thu hồi password cũ/kết thúc session | Tú ghi riêng theo log thực tế; không tạo lại seed hay đổi lại password chỉ để có log |

Ảnh video processing lúc mới tạo chưa chứng minh ca giữ progress đã có hoặc
video failed. Không đánh dấu ca đó hoàn tất dựa trên ảnh processing này.

`postgres_ssl=false` trong db-role không tự kết luận WSS không mã hóa: cần
phân biệt lớp PostgreSQL/backend với TLS của WebSocket/proxy. Gói mô tả kết
nối WSS/TLS; review này không quan sát lại socket live và không tắt kiểm tra TLS.

Đã thử GET Range CDN từ môi trường reviewer; request không thực hiện được
(`URLError`). Đây là giới hạn mạng của lượt review, không ghi CDN đã chết hoặc
đã xác minh truy cập từ mọi máy. Playback được đánh giá theo JSON/ảnh của An.

## 5. Cách An/Quân xác minh phần môi trường còn thiếu

Trong môi trường của người chạy, cấu hình `DATABASE_URL` qua chức năng secret/env
riêng của nền tảng. Sau đó mở **runtime mới** và kiểm tra có biến, không in URL:

```sh
node -e 'console.log({hasDatabaseUrl: Boolean(process.env.DATABASE_URL)})'
```

Mong đợi `hasDatabaseUrl: true` mà không phải export/dán URI thủ công lại từ
tệp tạm. Nếu false, kiểm tra cấu hình cấp biến/runtime của nền tảng; không đưa
URI vào setup script được commit hoặc tài liệu công khai.

Trong cùng môi trường khởi động backend, chạy `npm run db:check` ở `backend/`,
khởi động backend và kiểm tra health/login. Main 1c2e046 chưa in role trong
db:check; dùng [checker read-only của #129](../scripts/verify-sprint5-runtime.cjs)
theo [hướng dẫn](SPRINT5_TU_FINISH_STEPS.md#3-gửi-lại-riêng-và-lấy-xác-nhận-từ-cả-an-và-tài)
để bổ sung danh tính/quyền đầy đủ. Một snapshot mới sau lượt thử ghi là snapshot
**after**; không đặt tên thành before của lượt thử đã qua. Báo SHA, thời gian,
runtime mới/cũ và kết quả thực tế; giữ URL/password/token ngoài evidence.

Không thể hoàn tất thao tác tạo runtime/cấp secret của môi trường An từ quyền
truy cập reviewer hiện tại. Đây là bước môi trường của An/Quân, không phải lý
do chạy lại seed/migration hoặc tăng quyền role backend.

## 6. Phần Tú đã hoàn tất trong lượt này

- Lấy gói theo commit, kiểm checksum, đọc JSON, xem ảnh, đối chiếu baseline #124.
- Ghi đúng/bổ sung đủ các fixture IDs có trong gói; sửa ID student chép sai từ ảnh.
- Cập nhật hồ sơ runtime/dữ liệu và bổ sung mapping evidence thủ công vào matrix.
- Soạn comment kết quả cho #116 tại
  [mục 9 của mẫu tin nhắn](SPRINT5_TU_MESSAGES_20261022.md#9-comment-116-sau-khi-review-gói-zip-của-an).

Không thay đổi DB Neon, không merge nhánh An, chưa đăng comment/đóng issue từ
cloud vì GitHub API chưa truy cập được. **Giữ #116 mở** cho các mục còn thiếu;
Quân chốt nghiệm thu tổng thể. Không có thay đổi source sản phẩm trong lượt review.
