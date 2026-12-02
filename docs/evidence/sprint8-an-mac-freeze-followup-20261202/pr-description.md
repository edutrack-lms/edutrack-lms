## 1. Linked Issue

Refs #16 #47 #50 #51

## 2. Description of Changes

- Bổ sung trạng thái nhận handoff v1 đã deploy thực trên Mac và Gate50 v1 đã ký riêng; giữ nguyên receipt public false và evidence media của #188.
- Chuẩn bị checklist browser sau R-B/freeze cuối, cùng phiếu 11 case NOT_RUN. Không mặc định application/manifest v1 là candidate cuối và không chuyển checksum/smoke thành browser PASS.
- Bảo toàn baseline outsider và accepted A/B/C/D. Không thay product code, release artifact, DB hoặc triển khai lên Mac.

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

Ba mục đầu không phát sinh lượt kiểm sản phẩm trong thay đổi tài liệu này. `verification.json` ghi kết quả kiểm offline JSON/source hashes, dữ liệu template và các manifest lịch sử. Không chạy lại build/UI/media/accepted A/B/C/D; browser Mac còn chờ freeze.

Nguồn và phiếu: `docs/evidence/sprint8-an-mac-freeze-followup-20261202/`. Handoff gốc: https://github.com/edutrack-lms/edutrack-lms/issues/51#issuecomment-7347700387.

## 5. Peer Review Request

Nhờ Quân/Tài review binding v1, điều kiện chờ freeze và phiếu thực thi browser. T07–T09/#50/#51 và các gate NFR vẫn giữ trạng thái theo bằng chứng thực tế.
