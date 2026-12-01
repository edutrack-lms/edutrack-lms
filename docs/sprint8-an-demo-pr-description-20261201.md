## 1. Linked Issue
Refs #16 #47 #51

## 2. Description of Changes
- Thực hiện phần chuẩn bị A01–A07 của An theo phân công01–03/12: thêm fixture/API-backed browser runner trên Compose riêng và checklist target/demo.
- **38/38 nhóm precheck local đạt**, gồm enroll3click/guest return, GET-only retry sau real POST201/409, 3flow E2E kỹ thuật, video resume, grading/reveal/sticky completion, ownership/feature-off và responsive360/375/768/1440/1920.
- Application thực chạy là candidate #176 `94b3f4127e9e34a51236275013eb861c8b98e12f`, khác base chứa runner `d8efaa3`. Kiểm49file Backend trong image và6SQL; lưu image IDs/source binding. Không đổi frontend/backend/migrations hoặc evidence cũ.
- Theo quyết định mới chỉ có Mac Quân, không máy dự phòng. Lượt này là local precheck trên PC/WSL An; Mac/Q08/T07/release peer, NFR và #50/#51 vẫn Pending đúng gate. Không replay accepted A/B/C/D.
- Evidence và lệnh tái tạo: `docs/evidence/sprint8-an-demo-20261201/README.md`. Checklist để Quân/Tài/An ký nhận Mac: `docs/sprint8-an-demo-checklist-20261201.md`.

## 3. Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [x] Documentation update

## 4. Verification & Evidence Checklist
- [ ] Code compiles cleanly without linting warnings.
- [ ] Added unit tests covering new business logic.
- [ ] Unit test coverage maintained above 60%.
- [x] Attached screenshot/log of passing automated test suite below.

Compose build/start thành công; actual browser38/38, ba services healthy, runtime/media/source checks đạt. Không đổi business logic hoặc đo lại coverage/regression/NFR. Build frontend thực hiện prebuild/test theo Dockerfile; không dùng con số Backend433 hoặc CI của Quân thay lượt này. CI của PR mới chỉ xác định sau push.

Attempt1 lỗi selector runner không phải product finding; đã sửa locator theo DOM và giữ nguồn cũ riêng, attempt2 mới đầy đủ. Credential/config/private fixture không công bố; các retry fault controls được phân biệt với mạng tự nhiên. Mọi report giữ application SHA/runner hash/scope, không đổi evidence cũ thành release PASS.

## 5. Peer Review Request
@minhquan006 Please review fixture/roles/source binding, kết quả A01–A06 local và checklist bàn giao Mac. Phối hợp Tài nhận Q08/T07 trước khi ký nhận target/A07; không đóng issue theo precheck.
