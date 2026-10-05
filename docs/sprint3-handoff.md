# Bàn giao Sprint 2 và kế hoạch thực thi Sprint 3

**Dự án:** EduTrack LMS  
**Phạm vi tài liệu:** chỉ tài liệu và quy ước phối hợp; không thay đổi application code, migration, workflow hoặc implementation.  
**Nguồn chuẩn:** `docs/SRS_Topic_16.md`, `docs/ERD_Topic16.md`, `docs/openapi-spec.yaml`, `docs/backlog.md`, và bằng chứng đã merge trên `main`.

## 1. Bàn giao Sprint 2: Auth/RBAC

### 1.1 Kết quả đã merge và nguồn đối chiếu

| Thành viên / trách nhiệm | Kết quả đã bàn giao | Nguồn sự thật và bằng chứng |
|---|---|---|
| **Quân — Backend Auth/API** | Register, Login, `/auth/me`; phát JWT; authentication/RBAC middleware; response lỗi `{code, message, requestId}` và correlation `requestId`. RBAC helper đã sẵn sàng cho ownership check ở các domain sau. | PR **#68**; `backend/routes/auth.routes.js`, `backend/services/`, `backend/middleware/auth.middleware.js`, `backend/middleware/rbac.middleware.js`; `docs/openapi-spec.yaml`. |
| **Tú — User schema và hardening** | Bcrypt cost tối thiểu 10; chuẩn hóa email và lookup; unique email index; migration `002_auth_hardening.sql`; seed/security cho ba role chữ thường `student`, `instructor`, `admin`; không log password/secret. | PR **#69**; `migrations/001_init_schema.sql`, `migrations/002_auth_hardening.sql`, `backend/config/db.js`, `backend/services/user.service.js`, `backend/.env.example`; `docs/security-review-DB-AUTH-01.md`. |
| **An — Frontend Auth** | Login/Register; Zustand persisted auth; `AuthInitializer`; route theo role; logout xóa token/trạng thái phía client và điều hướng về Login. | PR **#65**; `frontend/src/store/authStore.ts`, `frontend/src/components/AuthInitializer.tsx`, `frontend/src/components/ProtectedRoute.tsx`, `frontend/src/pages/auth/`, `frontend/src/hooks/useAuthActions.ts`. |
| **Tài — CI/QA** | CI chạy migration `001 → 002`, PostgreSQL service, backend tests; coverage backend **86,96%**; frontend lint/build. | PR **#71**; `.github/workflows/ci.yml`, `backend/tests/`, `frontend/package.json`; `docs/sprint2-review.md`. |
| **Linh — PO/BA** | Đối chiếu SRS, OpenAPI và DB; ghi nhận nghiệm thu và các phụ thuộc chuyển tiếp. | `docs/sprint2-review.md`, `docs/backlog.md`, PR **#67**. |

**Trạng thái cần phân biệt:** Các PR và file nêu trên là bằng chứng đã có trên `main`. Các kết quả chỉ xuất hiện trên nhánh QA/feature phải được ghi rõ là *branch-only* trong PR tương ứng, không dùng làm bằng chứng đã merge. Sprint 2 đạt mục tiêu Auth/RBAC, nhưng không được diễn đạt là “100% mọi test nghiệp vụ”.

### 1.2 Giới hạn và phụ thuộc chuyển tiếp

| Hạng mục | Trạng thái trên `main` | Cách xử lý Sprint 3 |
|---|---|---|
| 23 test Auth/RBAC | Đã pass trong CI; coverage backend 86,96%, vượt NFR-08 ≥ 60%. | Giữ làm baseline, không sửa lại nếu không liên quan Course/Enrollment. |
| 4 ownership cases | **Pending/skipped**, không tính là pass: giảng viên sửa Course của mình và sinh viên đọc Submission của mình. | Kích hoạt phần Course ownership trong Sprint 3; Submission chuyển tiếp Sprint 5 vì endpoint chưa tồn tại. |
| Course/Submission API | Chưa có endpoint nghiệp vụ thật trên `main`; RBAC helper chưa được endpoint domain sử dụng. | Quân phải bổ sung Course/Enrollment API trong Sprint 3; không giả định helper đã chứng minh ownership. |
| Migration | CI chạy tuần tự `001 → 002`; migration auth đã merge. | Tú thêm migration Course/Enrollment mới theo thứ tự, chỉ sau contract DB được ghi nhận. |
| Docker services | Docker/Compose vẫn là khung hoặc placeholder nếu chưa có bằng chứng runtime tương ứng; không tuyên bố `docker-compose up` đạt. | Tài ghi evidence thực tế; không mở rộng scope Sprint 3 ngoài dependency cần thiết. |
| CI | PR #71 là baseline cho PostgreSQL, migration, backend test, frontend lint/build. | Tài chỉ thay workflow/test path sau khi dependency tồn tại và phải lưu log CI. |

## 2. Phạm vi Sprint 3 và ranh giới ownership

Sprint 3 bám `docs/backlog.md` (FE-COURSE-01/02/03, BE-COURSE-01/02, DB-COURSE-01, QA-COURSE-01, PM-AC-01), SRS FR-05/FR-06/FR-08/FR-09, BR-01/BR-02/BR-07, AC-02/AC-03/AC-09/AC-10 và các quan hệ trong `docs/ERD_Topic16.md`.

**Mục tiêu:** catalog khóa học và course detail; content editor; CRUD Course/Module/Lesson; enrollment; constraint và ownership ở DB/backend; test QA/CI; acceptance và burndown.

| Vai trò | Được sở hữu | Không sở hữu |
|---|---|---|
| **An — Frontend** | UI-02 catalog, UI-03 detail, UI-07 editor/enroll flow; `frontend/src/**`; mock/client theo OpenAPI. | Backend routes/services, migrations/schema, CI/workflow, OpenAPI contract. |
| **Quân — Backend/API** | Route/service/controller production cho Course/Module/Lesson/Enrollment; ownership/RBAC; `docs/openapi-spec.yaml` (Linh review). | `frontend/src/**`, `migrations/**`, test/CI paths. |
| **Tú — Database** | Migration, schema, FK/UNIQUE/CHECK/index, DB config/seed liên quan Course/Enrollment. | Backend production routes/services, frontend, tests/workflows. |
| **Tài — QA/DevOps** | Test cases/unit/integration/E2E và CI evidence; test/CI paths. | Production route/service, schema/migration, frontend, OpenAPI semantics. |
| **Linh — PO/BA** | `docs/backlog.md`, AC, PM docs/burndown/review; quyết định scope và review contract. | Không sửa implementation, migration, workflow hoặc OpenAPI thay Quân. |

## 3. Kế hoạch thực thi theo thứ tự

1. **Linh đóng băng contract/AC và gán issue owner.** Không code trước khi scope, field, status, response và AC được ghi nhận.
2. **Quân + Tú thống nhất API/DB contract** dựa trên ERD/OpenAPI hiện tại; Linh ghi quyết định và thay đổi được chấp thuận.
3. **Tú triển khai migration/schema trước.** Quân chỉ code theo schema contract đã duyệt, không suy đoán field hoặc status.
4. **Quân triển khai Course/Enrollment API** và cập nhật OpenAPI; không sửa frontend.
5. **Tài viết test theo contract** và chỉ cập nhật CI sau khi migration/API dependency tồn tại.
6. **An triển khai frontend theo OpenAPI/mock contract**, sau đó tích hợp backend; không sửa backend/schema.
7. **Linh review acceptance/evidence và đóng Sprint 3**, ghi rõ pass, deferred và burndown.

## 4. Quy tắc chống conflict

- Mỗi file/path có **một owner**; không parallel edit cùng file. Việc review không chuyển ownership.
- Branch dùng dạng `feature/<ISSUE-ID>-<mô tả ngắn>` (ví dụ `feature/BE-VIDEO-01-create-video-asset`), áp dụng từ Sprint 4 — thay cho quy tắc `<member>-s<sprint>-<scope>` dùng ở Sprint 3. PR nhỏ, một mục tiêu, không trộn refactor.
- Trước khi code và trước khi mở PR: cập nhật từ `main`/integration branch, rebase an toàn, xử lý conflict trên branch của owner.
- Thứ tự dependency bắt buộc: **AC/contract → migration → API → test/CI → frontend → integration/acceptance**.
- API/schema thay đổi phải mở PR/decision note, nêu field/status/error/compatibility, link các PR phụ thuộc và được Linh review; không đổi âm thầm.
- Conflict thuộc file/path nào thì owner của file đó giải quyết; nếu ảnh hưởng contract, Linh quyết định nghiệp vụ, Quân quyết định API, Tú quyết định schema.
- Integration branch/QA chỉ nhận PR đã pass CI và có checklist; Tài chạy smoke/integration trên commit cụ thể, Linh nghiệm thu trên cùng commit.
- Evidence phải tái lập được: link PR/commit, lệnh chạy, thời điểm, environment, log hoặc report; phân biệt `main`, integration/QA branch và local.

**Path ownership hiện tại:**

| Path | Owner | Quy tắc |
|---|---|---|
| `docs/backlog.md`, PM docs/burndown | Linh | Quân/Tú/An/Tài chỉ đề xuất thay đổi qua comment/PR. |
| `migrations/**`, DB config/seed | Tú | Không sửa song song với backend; migration mới phải có thứ tự và rollback/impact note. |
| Backend production routes/services | Quân | Tài sở hữu `backend/tests/**`, không sửa production để làm test pass. |
| `backend/tests/**`, `.github/workflows/**`, QA evidence | Tài | Workflow chỉ thay sau khi dependency có trên branch tích hợp. |
| `frontend/src/**` | An | Chỉ gọi endpoint đã chốt; không nhúng business authorization thay backend. |
| `docs/openapi-spec.yaml` | Quân | Linh review nghiệp vụ; Tú review field/constraint; An/Tài consume/test contract. |
| `docs/**` evidence | Tài | PM docs/AC vẫn thuộc Linh; evidence phải trỏ commit/log thật. |

**Checklist bắt buộc trong mỗi PR Sprint 3:**

- [ ] Linked issue đúng backlog, owner đúng path, scope không vượt AC.
- [ ] Contract/API/DB thay đổi đã link decision và reviewer liên quan.
- [ ] Không có secret, token thật, password hoặc log nhạy cảm.
- [ ] Đã rebase/update từ base branch; PR không sửa file ngoài ownership nếu chưa có đồng thuận.
- [ ] CI/test/lint/build phù hợp đã pass; có command và evidence.
- [ ] Nêu dependency, migration order, backward compatibility và cách QA tích hợp.
- [ ] Ghi rõ phần chưa làm/deferred; không gọi pending là pass.

## 5. Ma trận công việc Sprint 3

| Thành viên / task | Input | Output | Owned paths | Phụ thuộc | Forbidden paths | Acceptance & handoff |
|---|---|---|---|---|---|---|
| **Linh — PM-AC-01**: freeze scope, AC, burndown | SRS FR/BR/AC, backlog, ERD, wireframes | AC cho catalog/detail/editor, CRUD, enrollment, ownership; decision log; burndown và review record | `docs/backlog.md`, PM docs | Không có; là gate đầu tiên | `backend/**`, `frontend/src/**`, `migrations/**`, workflow, OpenAPI implementation | 100% task Sprint 3 có owner/AC/dependency; bàn giao contract được Quân/Tú xác nhận. |
| **Tú — DB-COURSE-01**: schema/constraints | ERD course/module/lesson/enrollment, API decision | Migration tiếp theo; FK; unique `(student_id, course_id)`; status/check/index; seed tối thiểu nếu cần | `migrations/**`, DB config/seed | Linh freeze + Quân/Tú contract | Backend routes/services, frontend, tests/workflows | `001 → 002 → migration mới` chạy sạch; constraint/duplicate/ownership dữ liệu có evidence; bàn giao schema version cho Quân/Tài. |
| **Quân — BE-COURSE-01/02**: CRUD + enrollment API | OpenAPI/DB contract, auth/RBAC baseline | Catalog/detail; CRUD Course/Module/Lesson; enroll; ownership instructor; public/error/requestId responses; OpenAPI update | Backend production routes/services; `docs/openapi-spec.yaml` | Migration Tú đã merge/available; contract Linh review | `frontend/src/**`, `migrations/**`, `backend/tests/**`, workflow | API đúng AC/role/status; instructor không sửa course người khác; enroll duplicate trả lỗi chuẩn; bàn giao endpoint/commit cho Tài và An. |
| **Tài — QA-COURSE-01**: tests/CI | OpenAPI, migration, API commit | Test matrix, unit/integration ownership/enrollment, CI job/evidence, kích hoạt 4 ownership case phù hợp | `backend/tests/**`, test tooling, `.github/workflows/**`, `docs/**` evidence | API/schema có trên integration branch | Backend production, migrations, frontend, thay semantics OpenAPI | Coverage Course/Enrollment ≥60%; test BR-01/02/07 và AC-02/03/09 pass; log trên commit tích hợp bàn giao Linh. |
| **An — FE-COURSE-01/02/03**: catalog/detail/editor/enroll | OpenAPI/mock contract, wireframes UI-02/03/07, auth store | Catalog chỉ PUBLISHED; detail/module/lesson; enroll/continue; editor theo role; loading/error states | `frontend/src/**` | Contract freeze; có thể mock trước API, tích hợp sau API | Backend, migrations, tests/CI, OpenAPI | Luồng UI khớp AC, không coi ẩn nút là authorization; lint/build pass; bàn giao screenshot/video và commit cho Tài/Linh. |

**Integration/QA process:** Tài tạo branch tích hợp từ các commit đã review; thứ tự merge là Tú → Quân → Tài tests/CI → An. Mỗi bước ghi commit SHA và CI URL. An không merge theo API chưa có contract; Quân không đổi schema để phục vụ UI; Linh nghiệm thu trên đúng SHA của integration branch.

## 6. Definition of Done Sprint 3

Sprint 3 chỉ được đóng khi: AC/backlog và burndown được Linh cập nhật; migration chạy tuần tự trên PostgreSQL và constraint được chứng minh; API Course/Module/Lesson/Enrollment có OpenAPI, auth/RBAC/ownership và response lỗi chuẩn; frontend catalog/detail/editor/enroll tích hợp đúng contract; test unit/integration (bao gồm 4 ownership case liên quan Course) pass và coverage Course/Enrollment ≥60%; CI có evidence trên commit tích hợp; không có secret; các giới hạn hoặc Submission dependency vẫn chưa làm được ghi rõ là deferred.

### Conflict checklist để dán vào mọi PR Sprint 3

> **Owner/path:** Tôi là owner của path nào? Có file shared nào bị sửa không?  
> **Contract:** API/DB/AC có thay đổi không; decision và reviewer đã link chưa?  
> **Dependency:** Migration/API/test/frontend đã đúng thứ tự chưa?  
> **Safety:** Đã rebase/update, không có secret, không có behavior authorization chỉ ở frontend chưa?  
> **Evidence:** CI/test/lint/build chạy trên SHA nào, kết quả và phần deferred là gì?
