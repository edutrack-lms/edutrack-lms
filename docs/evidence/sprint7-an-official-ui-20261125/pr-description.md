## 1. Linked Issue
Refs #14 #15 #47 #48

## 2. Description of Changes
- Giữ nguyên lượt canonical local tại `docs/evidence/sprint7-an-canonical-ui-20261125/`: 298 API/DB, 28 SQL, 41 UI, `officialPass=0` đúng nguồn cũ.
- Bổ sung **lượt mới trên input accepted sau official API/DB của Quân** tại `docs/evidence/sprint7-an-official-ui-20261125/`. Kiểm exact ZIP/manifest/raw/expected hashes; xác minh chỉ đổi metadata, không đổi business rows/requests/clock/assertions hoặc tạo UUID mới.
- Replay PostgreSQL test mới, không dùng `--technical`: 298/298 supplied assertions (268 API + 30 DB), 28/28 SQL. Browser gọi API read-only thật: 41/41 nhóm (32 số liệu + 9 responsive), đủ C và 5 dòng progress D; 0 fail/skip.
- Report mới ghi route/role/viewport/input/expected/actual/UI SHA/Backend SHA cho finding; UI chờ peer, toàn Sprint 7/Compose/NFR vẫn chưa được nghiệm thu từ gói này. Không sửa evidence lịch sử hoặc code sản phẩm.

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

9/9 controls accepted input mới + 8/8 controls canonical cũ đạt. Lượt canonical trước có Frontend 82/82, build đạt, lint 0 errors/11 warnings; lượt accepted-input tái dùng build bằng proof tree/manifest, không tính là regression mới. Không đổi business logic hoặc đo coverage mới, nên các checkbox tương ứng để trống.

Evidence mới gồm `ui-comparison.json`, `local-api-db-replay.json`, `source-handoff/`, `verification.json` và 9 ảnh, kèm lệnh tái tạo trong README. UI checkout mới `d4eaca176efdf9169f295a423d22cc713060fbd8`, frontend tree giống `5b4198a`; Backend/QA `7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86`, expected source `b3173bbb8a45d72801d581851742b26e8f87049e`. Hash mới ghi trong report; không dùng hash canonical cũ để gắn lượt này. Config/URI/token giữ private.

CI của delta mới sẽ gắn head sau push; không dùng CI hoặc kết quả lịch sử thay lượt head mới.

## 5. Peer Review Request
@minhquan006 Please review byte/hash binding của input accepted, nguồn mode official `technical=false`, C mapping/timestamps và 5 dòng progress D. Kết quả UI supplied cases chờ peer, các gate raw biên/QA/Compose/SEC/NFR/rollout giữ riêng.
