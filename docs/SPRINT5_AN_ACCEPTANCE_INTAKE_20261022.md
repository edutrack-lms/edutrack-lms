# Tú — Tiếp nhận báo cáo nghiệm thu Neon của An, 22/10/2026

Nguồn: ba ảnh email GitHub do Tú cung cấp, hiển thị comment của `Vanan1507`
trên [#116](https://github.com/edutrack-lms/edutrack-lms/issues/116), tiêu đề
“An — nghiệm thu UI độc lập trên Neon, 22/10/2026 (Asia/Ho_Chi_Minh)”.
Đây là bản tiếp nhận báo cáo của An, không phải lượt chạy live của Tú/Codex.

**Đã nhận và review gói ZIP:** nhánh `codex/an-neon-evidence-20261022` tại
`3043276e48395d0793bd9f2d22212d61bc465312`. ZIP khớp SHA email, manifest
41/41 tệp khớp; đã đọc 18 JSON và xem 23 PNG. Xem
[kết quả review đầy đủ](SPRINT5_AN_EVIDENCE_REVIEW_20261022.md) và
[bản ghi kiểm tra](evidence/sprint5-tu-an-review-20261022/verification.json).
Các trạng thái dưới đã cập nhật theo JSON gốc; không còn chờ An gửi lại ZIP.

## Bổ sung nhận ngày 23/10/2026 — cloud runtime mới

**Tin tiếp theo An được Tú chuyển tiếp:** đã hoàn tất đăng nhập demo, cập
nhật kết quả vào #116 và xóa biến tạm DEMO_LOGIN_PASSWORD. Chưa đọc được
comment/log mới qua API; trạng thái là An báo hoàn tất. Không tiếp tục yêu
cầu bàn giao lại credential demo theo bảng lịch sử dưới đây. Việc tiếp theo
là rotation password DB do URL cũ xuất hiện trong chat, cập nhật DATABASE_URL
qua Environment settings/kênh chia sẻ bí mật và An kiểm tra db:check/health
trên runtime mới. Không gửi URL mới qua chat, kể cả tin nhắn riêng. Xem
[quy trình hiện tại](SPRINT5_NEON_SECURE_ROTATION_20261023.md).

**Bổ sung tiếp:** An xác nhận đã dừng backend; môi trường `edutrack-lms`
để Chỉ mình tôi nên An tự cập nhật DATABASE_URL. Tin bổ sung 21:37 ngày 23/10:
Tài xác nhận đã dừng backend Neon, chỉ chạy QA local lúc chờ. An nhắc lại
21:40 cả hai đã dừng, Tú có thể đổi password và bàn giao qua kênh đã thống
nhất. Không còn chờ Tài xác nhận dừng. Reviewer chưa biết tên công cụ cụ thể;
dùng kênh hai bên đã chốt, không bắt chọn lại vì thiếu tên trong hồ sơ.
Không yêu cầu Tú truy cập môi trường riêng của An hoặc gửi URL qua chat.

Nguồn: ảnh email thông báo comment mới của `Vanan1507` trên #116 do Tú cung
cấp, hiển thị giờ gửi 00:00. Đây là báo cáo bổ sung của An; chưa có SHA code,
JSON/log của lượt runtime này để reviewer kiểm tra độc lập. Không dùng SHA
hoặc kết quả login của lượt 22/10 thay cho lượt runtime mới.

| Phạm vi | Theo comment mới của An | Trạng thái hồ sơ |
| --- | --- | --- |
| Cấp cấu hình | `DATABASE_URL` được cấp tự động trong cloud runtime mới | An đã báo thành công; chờ evidence/SHA của lượt mới |
| Kết nối/health | `db:check` thành công, `/health` HTTP 200 | An đã báo thành công; không cần yêu cầu lặp lại chỉ vì thiếu login demo |
| Schema public | `USAGE=true`, `CREATE=false` | Truy vấn chỉ đọc theo An |
| 13 bảng ứng dụng | `SELECT/INSERT/UPDATE/DELETE=true` trên 13/13 bảng | Kiểm tra quyền bằng truy vấn chỉ đọc; không phải thử ghi dữ liệu trên 13 bảng |
| Login student/instructor | Chưa chạy vì runtime mới chưa được bàn giao credential demo an toàn | NOT RUN / chờ bàn giao tài khoản đăng nhập ứng dụng |

Tú gửi riêng **email và mật khẩu đăng nhập EduTrack** của student/instructor
đã được nhóm bàn giao; không lưu credentials vào repo/issue. File
`03-DATABASE_URL-PRIVATE.txt` là cấu hình DB, không cung cấp mật khẩu đăng nhập
ứng dụng. Nếu Tú không còn thông tin demo, nhờ Quân/người giữ bản bàn giao gửi
lại qua kênh riêng; không đoán password, seed lại hoặc reset các tài khoản demo.

Sau khi nhận credentials, An thử login hai vai trò trên runtime mới, báo SHA
thực tế, thời gian/môi trường và kết quả đã che password/token; lỗi API kèm
HTTP status/requestId. Nhờ kèm evidence quyền/kết nối của chính lượt mới nếu
chưa đính kèm. Các admin flags/ownership chưa được mô tả trong comment này.
Không suy báo cáo kết nối thành xác nhận thu hồi password cũ hoặc đóng session.
Giữ #116 mở cho login mới, evidence còn thiếu, media dùng chung và QA của Tài.

Các mục đánh số bên dưới giữ phạm vi báo cáo/gói evidence ngày 22/10; phần
chờ cấp biến và grants trong các mục đó đã có tiến triển theo bảng mới ở trên.

## 1. Kết nối và mốc code được báo cáo

| Mục | Theo báo cáo của An |
| --- | --- |
| Backend/frontend SHA | `bae1560667f6001d898e219c8d8ebfd56fccdce4` — head PR #125 |
| Database / PostgreSQL | `edutrack_integration` / Neon PostgreSQL 17.11 |
| Role backend | `edutrack_backend_an` |
| Kết nối | WSS/TLS qua HTTPS proxy của cloud environment |
| Smoke | `db:check`, `/health`, đăng nhập và các API cần dùng thành công |
| Phạm vi | Browser và API local kết nối Neon; không phải số liệu CI |
| Source trong lượt chạy | An ghi repo không thay đổi source |

Đã kiểm tra độc lập qua Git: SHA An báo là ancestor của main chung
`1c2e0463696925bdf0f5b254ed81725f5cea5eb6`. Các cây `backend`, `frontend`,
`migrations`, `scripts`, `.github` tại hai SHA **giống nhau**:

| Cây | Git tree ID chung |
| --- | --- |
| backend | `bccaccb220aa5f06d1d65bb710b6ba5599f1a3c9` |
| frontend | `66d95e30e919474bc0bc6370b8753ff438f73a7b` |
| migrations | `91efb09f0c35397fb07aa8fd48eb6396c7d9609f` |
| scripts | `ca7232c8b9a47af2d0538153bbeeef308d64c057` |
| .github | `d447c12b3b053cbb84fc35b61a8aa93362b6f42e` |

Lệnh đối chiếu đã chạy, không có diff ở các đường dẫn này:

```sh
git diff --name-status bae1560667f6001d898e219c8d8ebfd56fccdce4 1c2e0463696925bdf0f5b254ed81725f5cea5eb6 -- backend frontend migrations scripts .github
```

Ngoài các đường dẫn đó, tài liệu/evidence, `.gitignore` và một số test E2E có
thay đổi. Vì vậy ghi đúng SHA An đã chạy; không đổi nhãn thành chạy main/CI.
Không có căn cứ yêu cầu chạy lại toàn bộ ứng dụng chỉ vì hai SHA khác nhau;
nếu mốc chung được cập nhật tiếp, đối chiếu diff và chạy lại các ca bị ảnh hưởng.

## 2. Baseline trước/sau được An báo cáo

- Course baseline: `1ad2af83-de44-5cd8-a5f0-63ec34066177`.
- Trước khi ghi: 5 học viên, 3 cặp student/quiz đã nộp, averageScore=83.33,
  passRate=66.67%; progress new/active/failed/passed/sticky=0/0/50/100/100%.
- Sau các thao tác: An báo baseline khớp nguyên vẹn với trước khi ghi; không
  nộp bài hoặc thay đổi progress của tám tài khoản demo gốc.

Đã đọc các JSON: body analytics của baseline giống nhau ở trước thử và ba
lượt đọc sau; metrics/progress khớp tham chiếu #124. Không có fingerprint DB
đầy đủ hoặc lượt đọc lại mọi tài khoản/attempt sau thử, nên không gọi đây là
xác minh toàn bộ database không đổi.

## 3. Fixture riêng mới — ghi nhận IDs, giữ nguyên để review

Nhãn: `[AN-NEON-20261022]`. Đã đọc timestamp JSON: before 00:15:28.308, fixture
createdAt 00:17:45.368, after CDN 00:41:23.604 ngày 22/10/2026, UTC+07:00.

| Đối tượng | ID/giá trị theo ảnh báo cáo |
| --- | --- |
| course | `dbabcfa8-6bc8-4586-9231-b37800b31e75` |
| module | `010221b4-20f4-41ad-ae46-c974acad3f97` |
| student | `cc1f72ef-ba4e-47d2-ac49-6e2a3927c666` |
| student email | `s5.an.verify.20261022.001@example.test` |
| lesson video 120 giây | `f47a81b8-e0cc-4bbb-b6fc-c4278a63729d` |
| quiz | `d6643743-cc1c-4fad-865f-12b31bcbad48` |
| quiz lesson | `e681d35e-9941-41b9-869c-6616e59f9869` |
| video CDN tùy chọn — lesson ID | `48b9beab-5aba-4d2e-a76e-b78c308ad67b` |

Đã xác minh ID CDN là lesson ID. Các video_asset/attempt IDs đầy đủ nằm trong
bản review mới. ID student ở bản chép ảnh trước đã được sửa theo JSON gốc;
không có thay đổi dữ liệu Neon để thực hiện đính chính này.

Trạng thái course riêng An báo sau kiểm tra: 1 học viên, 1 cặp đã nộp,
averageScore=100, passRate=100%, course progress=100%; lịch sử 3 lần nộp,
latest quiz score=0. Không reset/xóa fixture để tái chạy; lượt thử khác dùng
fixture mới có nhãn người chạy.

## 4. Kết quả theo luồng — nguồn là báo cáo của An

| Luồng | Kết quả đã được báo cáo | Giới hạn/chờ review |
| --- | --- | --- |
| Editor | Tạo UI, lưu draft, reload, sửa, lưu, publish giữ dữ liệu; sau có bài nộp thì sửa bị khóa HTTP 409 | Đã đối chiếu JSON/ảnh và requestId |
| Quiz/Result/History | Tiếp tục cùng attempt giữ đáp án; ba lượt 50 → 100 → 0, History đủ ba lượt; trạng thái hoàn thành đã đạt vẫn giữ | Chưa suy thành đủ toàn bộ quota/review cases của Tài |
| Player MP4 120 giây | Pause/lưu 2 giây; pause >10 giây không POST thêm; reload khôi phục; một request progress ở giây 30 bị chặn, UI retry và lần sau lưu vị trí 60 giây | Lỗi mạng mô phỏng bằng chặn một request, không phải toàn bộ tình huống mất mạng |
| Ngưỡng/sticky | 107/120=89.17% chưa hoàn thành; 108/120=90% hoàn thành; tua về 20 giây rồi reload vẫn completed, vị trí 20 giây | Video thật được phục vụ ở localhost:4174 của máy thử |
| MP4 CDN | `https://vjs.zencdn.net/v/oceans.mp4` phát/tua được trong Chromium; Player lưu 25 giây/54.35%, reload khôi phục 25 giây | Đã đọc JSON: asset DB 46 giây nên 54.35% là nhất quán; chưa chạy riêng ngưỡng 90%/mất mạng với CDN |
| Dashboard | Student 50% khi chỉ quiz hoàn thành, 100% khi video bắt buộc đạt ngưỡng; latest score=0 dù từng đạt 100. Instructor: 1 học viên, 1 cặp nộp, average/pass=100% | Không gộp các số này với baseline demo hoặc course #124 |

Đây là các ca An đã báo cáo đạt, không phải tuyên bố tất cả Sprint 5/QA/CI đạt.

## 5. Evidence đã được bàn giao và review

An nêu thư mục `/workspace/an-acceptance/neon-evidence-20261022/`, gồm:

- JSON: `connection-check.json`, `baseline-api.json`, `post-cdn-api.json`,
  `student-browser.json`, `player-browser-partial.json`, `player-threshold.json`,
  `cdn-direct-review.json`, `cdn-player.json`, `dashboard-lock.json`,
  `editor-browser-api.json`.
- Ảnh: `editor-draft.png`, `editor-published.png`, `quiz-result-50.png`,
  `quiz-result-100.png`, `quiz-result-0-sticky.png`, `quiz-history-3.png`,
  `player-pause-resume.png`, `player-retry-visible.png`,
  `player-retry-recovered.png`, `player-107-below.png`,
  `player-threshold-sticky.png`, `cdn-player-progress.png`,
  `cdn-player-resume.png`, `student-dashboard-final.png`,
  `instructor-dashboard-final.png`.
- `manifest.sha256` chứa checksum JSON/PNG; An báo đã rà soát không có password
  hoặc URL DB trong evidence.

Đường dẫn workspace ban đầu không dùng trực tiếp từ môi trường reviewer.
An đã cung cấp ZIP/manifest/report qua nhánh riêng; đã lấy đúng commit và
kiểm 41/41 checksum, đọc toàn bộ JSON, xem toàn bộ ảnh, rà credentials trong
nội dung đã review. Các link tải ghim và giới hạn nằm trong bản review mới;
không cần An gửi lại ZIP và không đổi nhãn review thành chạy Neon live.

## 6. Phần còn cần chốt

1. Review checksum/IDs/baseline của gói đã hoàn tất. Còn ma trận
   grants/ownership/admin flags đầy đủ chưa có trong JSON; chỉ có danh tính
   DB/role và CREATE schema=false. An/Tài bổ sung checker bằng cấu hình backend.
2. Nhóm xác nhận URL video dùng chung. `localhost:4174` chỉ dùng trên máy phục
   vụ fixture; kết quả đó không làm URL localhost thành URL media dùng chung.
   CDN đã có smoke phát/tua/lưu/khôi phục; phạm vi CDN 90%/retry còn chưa chạy.
3. An/Tài/Quân kiểm tra cấp `DATABASE_URL` trong **cloud runtime mới**. An báo
   biến chưa tự xuất hiện trong shell sau publish environment; lượt chạy dùng
   URI từ tệp riêng. Smoke thủ công đạt chưa chứng minh khởi động tự động đạt.
   Chỉ kiểm tra biến có tồn tại, không in giá trị; sau cấp cấu hình riêng thì
   kiểm tra DB/role/health/login lại trong runtime mới.
4. Tài tiếp tục các ca QA thiếu theo phân công; không lấy báo cáo của An thay
   cho lượt chạy độc lập hoặc toàn bộ ca skip của Tài. Ngày seed gốc vẫn chưa
   có log xác minh.
5. Kết nối runtime thành công không tự chứng minh password cũ đã bị thu hồi
   hoặc các phiên cũ đã đóng. Ghi trạng thái rotation theo thao tác/log riêng
   của Tú; không yêu cầu đổi lại password chỉ để tạo evidence.

Giữ #116 mở theo đề nghị của An. Quân chốt nghiệm thu khi evidence đủ; report
này không thay đổi schema, quyền hoặc dữ liệu Neon.
