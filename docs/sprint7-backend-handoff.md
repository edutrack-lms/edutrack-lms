# Bàn giao Backend Sprint 7 — 09/11/2026

Refs #43, #44, #47. Phần Backend đã có code và kiểm thử local; chưa phải toàn Sprint7 đã nghiệm thu. Main vẫn giữ Sprint5/6 đóng; không đổi 001–006 hoặc công thức KPI/Watch/Snapshot/Audit cũ.

## 1. Các gói để review

| Gói | Nhánh | Mốc nguồn |
|---|---|---|
| Contract đã sửa, đồng bộ main #150 | chore/sprint7-contract / PR151 | c3480a3c168f22d74c8b533f5ce2b044501883d1 |
| Overview, video, quiz | feature/BE-ANALYTICS-01-advanced-analytics | 228853e5c1cd915b17fdb4c33279227ed2e89fc8 |
| Risk, bao gồm gói Analytics làm đầu vào | feature/BE-AI-01-risk-students | 0304f480429265034afaf2c07895f4eab33717dd |
| Runner và hồ sơ Backend | chore/QA-AC-01-sprint7-backend-evidence | Nhánh nối sau risk; code sản phẩm vẫn là 0304f48 |

Trình tự merge: contract → Analytics → risk → hồ sơ. Trong lúc các gói nền chưa merge, dùng base contract cho PR Analytics, base Analytics cho PR risk, base risk cho PR hồ sơ để diff chỉ chứa phần mới. Sau khi gói nền merge, đồng bộ main rồi chuyển base về main; không force-push hoặc xóa nhánh cần cho PR phía sau. Nếu nhóm dùng squash, cần merge main vào các nhánh phụ thuộc và kiểm lại diff trước khi retarget. Cần peer Approve và CI của đúng head trước merge. Các PR hiện chưa được tạo tự động.

## 2. API và các quyết định cụ thể

Prefix `/api/v1`, Bearer JWT owner instructor/admin:

- GET `/courses/{courseId}/analytics/overview`: module required/completed, histogram 5 bins của best stored learner/quiz pairs, độc lập pagination.
- GET `/courses/{courseId}/analytics/videos?page=1&limit=20`: video ready/duration>0, Watch counter null/0, position samples/bins, completion90%, proxy/tie sớm. Seek/open sessions không thành điểm thoát thật.
- GET `/courses/{courseId}/analytics/quizzes?page=1&limit=20`: attempted/submitted learners, attempts, best average, raw pass, hardestQuestion với missing answers trong mẫu số; không trả đề/đáp án.
- GET `/courses/{courseId}/risk-students?page=1&limit=20&riskLevel=ALL`: active-only, grace/inactive theo 168 giờ chính xác, average NUMERIC trước làm tròn, summary trước filter/page, sort ổn định.

Các request đọc course ownership, feature flag và aggregates trong một READ ONLY REPEATABLE READ transaction. Không tạo query theo từng learner; aggregate theo tập. Error500 được chuẩn hóa INTERNAL_ERROR; không đưa SQLSTATE/SQL/host vào DTO. Response mới có Cache-Control:no-store.

ADVANCED_ANALYTICS_ENABLED=false tắt bốn API sau auth/ownership, không ảnh hưởng API lõi hoặc Analytics cơ bản. Có clock injection nội bộ cho test; không có query asOf từ client. Legacy timestamps được diễn giải UTC trong SQL; không phụ thuộc timezone của Node/DB.

Đính chính contract: quizzes.title tồn tại nhưng DTO dùng lesson title. Submitted/scoreNULL là invariant nguồn không hợp lệ: overview/quizzes/risk trả500 chung, không biến NULL thành0, tự sửa dữ liệu hoặc nhận là chưa nộp; video không phụ thuộc điểm. Linh cần thêm ca âm này khi đồng bộ expected. Giữ nguồn best stored khác raw pass và MyCourses latest.

## 3. Kiểm thử đã thực hiện

[Verification JSON](evidence/sprint7-quan-backend-20261109/verification.json) và [output excerpt](evidence/sprint7-quan-backend-20261109/backend-summary.txt).

- Node24.19.0, PostgreSQL14.24 trong container mới `edutrack-s7-quan-20261109`, chỉ bind loopback. Không Neon/shared DB.
- Lượt cuối qua runner: **291/291 Backend, 0 fail, 0 skip**, line coverage94.53%, branch91.72%. Bao gồm suite official Sprint6; không nhận fixture kỹ thuật Sprint7 thành expected độc lập của Linh.
- Bộ mới overview/video/quiz/read/query:16 tests; risk:8 tests. SELECT-only role thật, READ ONLY từ chối UPDATE ngay cả owner, concurrent enrollment không chia đôi read snapshot; raw59.995/60, numeric49.995/50, timestamp1microsecond, ba timezone đều được kiểm.
- Frontend hiện hữu54/54, lint0errors/10warnings, build PASS; còn chunk warning có sẵn. Không sửa Frontend hoặc nhận đây là UI Sprint7 đã tích hợp.
- Harness load8/8 unit; chưa chạy100/1000 VU. Full load và EXPLAIN actual API của Tú vẫn cần thực hiện.
- Product source trùng commit0304f48 qua chín file hash. Runner/guard mới còn chưa commit tại lúc chạy cuối; được ghi riêng trong metadata. Không nhận kết quả local thành GitHub CI của hai feature branch.
- [CI contract151 run42576233380](https://github.com/edutrack-lms/edutrack-lms/actions/runs/42576233380) xanh hai job. Product PR chưa mở nên chưa có CI của các gói code.

## 4. Tái hiện trên máy của thành viên

1. Checkout nhánh risk để có đủ bốn API; cài dependencies Backend theo lockfile. CI dùng Node22; local lượt trên dùng Node24.19.0.
2. Tạo PostgreSQL14 **test mới riêng**, owner có quyền tạo schema/role cho fixture. Chỉ loopback; tên DB phải theo `edutrack_s7_<tên>_test`. Không dùng backend/.env đang trỏ Neon.
3. Tạo JSON private ngoài repository, mode0600, chứa key `databaseUrl` là connection string của DB test đó. Không gửi file này lên nhóm/GitHub. Runner không đọc fallback từ backend/.env, chặn remote/query overrides và ghi đè mọi biến DATABASE_URL của suite bằng DB được chọn.
4. Từ repo root, trên nhánh hồ sơ đã có runner:

```sh
# Chỉ lần đầu, DB public rỗng: áp001–006 rồi chạy toàn bộ regression.
node scripts/sprint7-backend-check.cjs /absolute/private/test-db.json --initialize-empty --regression

# Các lượt sau: không áp lại migration hoặc reset DB.
node scripts/sprint7-backend-check.cjs /absolute/private/test-db.json --regression

# Chỉ các tests chức năng mới:
node scripts/sprint7-backend-check.cjs /absolute/private/test-db.json
```

`--initialize-empty` từ chối nếu public đã có bảng. Suite tự tạo/dọn schema và role có prefix riêng. Không trỏ lệnh vào môi trường chung; không đăng raw credential/dump. Reader SELECT-only chỉ dùng kiểm API; không thay runtime role CRUD của ứng dụng.

Để chạy ứng dụng cho UI/security/load: cung cấp DATABASE_URL của runtime DB test qua shell/private env riêng; DATABASE_TRANSPORT=tcp, hai JWT secrets riêng và PORT, rồi `cd backend && npm start`. Không lấy credentials từ evidence. Seed/account/flow dùng gói Tú #149 hoặc bộ expected Linh, phân biệt mục đích hai nguồn.

Capture vẫn dùng lệnh S6 `npm run analytics:capture -- COURSE_UUID YYYY-MM-DD` với **operator connection riêng trong private shell**. Quyền FOR SHARE/UPDATE(id) giữ theo quyết định cũ; không chạy capture bằng frontend hoặc cấp thêm quyền runtime để tiện test.

## 5. Phần cần nhóm tiếp nhận

- **Linh:** sửa điểm AC ở review152, cập nhật delta contract151; bàn giao S7-A/B trước rồi S7-C/D với raw input, alias mapping và expected tính độc lập. Không import service Backend để tính expected. Refs #48 cho tới khi đủ nghiệm thu.
- **An:** nối bốn API vào UI, kiểm labels/null/0/loading/error/toggle, summary/page/filter và widths375/768/1440. Evidence ghi UI SHA và Backend0304f48 hoặc head tích hợp mới; không đổi nguồn evidence S6.
- **Tú:** review SQL/quyền trên head mới; EXPLAIN các query này, probes SEC actual, smoke harness trước rồi mới ba cặp tải100/1000 trên tài nguyên cố định. Migration007 chỉ khi có EXPLAIN chứng minh và Tú sở hữu. Chưa có kết quả load hay security PASS toàn hệ thống trong tài liệu này.
- **Quân/Q4:** nhận expected và UI/evidence mới để đối chiếu chính thức API/DB/UI, freeze head tích hợp, map đủ AC01–11 và ba E2E. Matrix chính thức tiếp tục NOT_RUN ở những mục chưa có evidence theo nguồn độc lập. #47 chưa đóng; rollout50/51 vẫn chờ target/kế hoạch.

Chưa gửi comment/review/tin nhắn, tạo PR, merge hoặc đóng issue thay Quân.
