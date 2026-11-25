## 1. Linked Issue
Refs #14 #15 #47 #48

## 2. Description of Changes
- Bổ sung runner nhận ZIP và ràng buộc exact bytes/hash/clock của bộ canonical #168, replay trên PostgreSQL test riêng rồi kiểm UI qua ba API view chỉ đọc.
- Lượt local mới 25/11: 298/298 assertions API/DB, 28 SQL, 41/41 UI (32 số liệu + 9 responsive), gồm đủ 5 dòng progress D và phần C dùng mapping/timestamps chung.
- Giữ nguồn candidate/evidence cũ và manifest Pending nguyên bytes. Comment Linh nhận transcription được dẫn riêng; `officialPass=0`, chờ quy trình official API/DB và nghiệm thu cuối. Đây chưa phải lượt Compose/official UI mới; C chưa kiểm grading.
- Báo cáo, full input/source SHA, expected/actual, ảnh và lệnh tái tạo: `docs/evidence/sprint7-an-canonical-ui-20261125/README.md`.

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

Frontend 82/82 và build đạt; lint 0 errors / 11 warnings hiện hữu nên không tick mục không-warning. Không đổi business logic; bổ sung 8 controls provenance/clock, đều đạt; 4 controls adapter #168 đạt. Không đo lại coverage trong lượt này. Report: `ui-comparison.json`, `local-api-db-replay.json`, `verification.json`; ảnh nằm trong AB/C/D.

UI source `5b4198a81bb556893ad02cfa7d78a45df03208de`, Backend/QA runtime `7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86`, expected source `b3173bbb8a45d72801d581851742b26e8f87049e`. Không công bố config/connection/token. Chưa có CI cho head evidence cho tới khi push; không dẫn CI #168 thay cho CI PR này.

## 5. Peer Review Request
@minhquan006 Please review canonical source binding, C mapping/timestamps, D progress UI và cách phân biệt kết quả local mới với official acceptance còn Pending.
