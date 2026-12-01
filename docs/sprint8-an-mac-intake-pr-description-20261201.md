## 1. Linked Issue
Refs #16 #47 #50 #51

## 2. Description of Changes
- Chuẩn bị delta Mac/media sau #179; giữ nguyên38/38 local và toàn bộ artifacts/runner đã review. Product trees49013ec4 bằng94b3f412; không replay UI/acceptedAB/C/D để đổi ngày/SHA.
- Thêm helper portable Node chỉ GET media, kiểm full bytes/SHA-256/MIME và Range206/prefix/deadline. Từ chối same-origin `/fixtures/` bị Nginx release chặn; không sửa Nginx, code sản phẩm, deploy/rollback hoặc DB.
- Thêm template input private, checklist origin/fixture/media và ledger đúng scope: native bundle Quân báo vẫnverification/deployable=false; #178 chờ sửa/peer và artifact binding mới. A04/A05/A07 Mac, target/recovery và NFR giữPending/gate hiện hành.
- Evidence/lệnh chạy: `docs/evidence/sprint8-an-mac-intake-20261201/README.md`; checklist: `docs/sprint8-an-mac-intake-20261201.md`.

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

17/17 helper/HTTP controls đạt (synthetic loopback, không phải video thực/Mac); Pending CLI0HTTP được kiểm riêng. Syntax checks và hash preservation cho #179 đạt. Không sửa business logic, không đo lại coverage/regression/build/38UI/NFR; các checkbox tương ứng không tự tick. CI của head mới sau push ghi riêng.

Helper không deploy/seed/restore hoặc kýGate50/release. `MEDIA_CHECK_PASS` chỉ là bytes/MIME/Range và luôn `macAcceptance=false`, `releaseAcceptance=false`; source trong config là operator declaration, actual target/decoder/playback vẫn cần kiểm riêng. Config/signed URLs giữ private, report không công bố URL query/credential.

## 5. Peer Review Request
@minhquan006 Please review scope/media checks, source/retention delta và các đầu vào chờ trước Mac. Nhờ Tài phối hợp media/artifact binding sau #178 được sửa/peer; không đóng issue từ controls.
