# An — C/D theo nguồn đã merge b3173bb

22/11/2026 · Refs #14, #15, #47, #48.

## Đã có

Đã đồng bộ main `b3173bbb8a45d72801d581851742b26e8f87049e`, chứa nguồn #163 head `93e69a2`. Delta so với `d476741` chỉ đổi tên COV-07 thành “Hardest Question từ awarded_points”; hai payload C và payload D không đổi.

Gói C giữ nguyên bytes của candidate đã cập nhật Câu 1/FK và 7 tracking timestamps. Gói D được chuẩn bị từ bảng raw 6.2.1, không dùng expected để tạo progress:

- Hai bài required là video và Quiz 1; Quiz D2 optional, giữ đúng lesson/quiz UUID nguồn.
- Ma trận có 12 tổ hợp, chỉ **10 row tồn tại**. Không tạo row `std_d4/les_d_v1` và `std_d5/les_d_q1`.
- Giữ nguyên percent/completed/last_position/updated_at từ từng hàng nguồn, kể cả timestamp 6 chữ số phần giây. Các row ID quiz progress còn thiếu trong prose dùng UUID candidate ổn định và được liệt kê trong manifest để Quân peer.
- Projection D mới không còn omission progress, sẵn sàng kiểm **20 trường API + 5 dòng UI** ở lượt mới. Đây là chuẩn bị assertion, không phải kết quả PASS.

| Gói | Raw SHA-256 candidate | Clock |
| --- | --- | --- |
| C | `fe0447ff52fb74009f878d6dfeb5b5bbe495fc988e9fafa697593ec4af85b9ef` | `2026-11-18T14:00:00.000Z` |
| D | `866747fa294808264df3dcfbd187479ae9f2db642b664f0d0192718b545c6ced` | `2026-11-18T12:00:00.000Z` |

Kiểm offline đạt **3/3**: đủ/không trùng tổ hợp nguồn; hai row vắng được giữ vắng; protocol technical hợp lệ và official vẫn từ chối candidate chưa chốt; progress tính từ raw của 5 học viên active khớp bốn trường expected mỗi học viên; học viên completed nằm ngoài cohort. Không có DB hoặc API nào được mở cho các kiểm này.

## Còn thiếu

**PREPARED_NOT_EXECUTED, officialPass=0.** Trong các nguồn GitHub đã kiểm, chưa có gói official API/DB/view mới được bàn giao cho An. Quân phụ trách loader/official API/DB, An chạy UI trên đúng bytes/hash/clock khi nhận gói đó.

Raw vẫn có `independentFromImplementation=false`, vì đây là bản chuyển đổi candidate có một số UUID/default metadata cần peer chốt. Khi Quân chốt metadata hoặc UUID khác, phải tính hash raw cuối cùng và bind lại expected/view; không dùng hash candidate để gắn cho bytes đã sửa.

Các **20 API + 5 UI SKIP cũ giữ nguyên** trong report lịch sử. Preview D trong [gói #16](../sprint8-an-ui-polish-20261122/README.md) là API giả lập để kiểm render/responsive, không thay thế official API/DB/UI. C chỉ nhận aggregate từ awarded_points, chưa bao phủ grading all-or-nothing theo selected options. COV-04/11/12 và nghiệm thu SEC/NFR tiếp tục theo dõi riêng.

## SHA và evidence

- Expected/source: `b3173bbb8a45d72801d581851742b26e8f87049e`, [snapshot LF](source.md), SHA-256 `07ef924240f8f5edc7b47341c8bf553e5e293e84feab2623d163cfc828b90bc6`. Bytes Git nguồn, canonical source và artifact công bố khớp; không đổi wire timestamp để so sánh.
- Candidate C gốc được đọc từ commit `a49e8e1baae213782967f573a8d2782ccb96b181`; raw C không sửa. D lấy baseline từ evidence căn chỉnh đã merge và thay đúng required flags/progress theo nguồn.
- Checkout chuẩn bị: `b3173bb`; script mới chưa commit tại thời điểm chuẩn bị, hash bytes nằm trong [manifest](manifest.json). Mã UI sản phẩm thay đổi cho #16 được ghi riêng theo working-tree/build manifest.
- [C raw](C/raw.json), [C projection](C/projection.json), [D raw](D/raw.json), [D projection](D/projection.json), [ma trận và UUID candidate mới](manifest.json), [kiểm offline](offline-verification.json).
- Evidence cũ, Vite11/11 và Compose3/3 giữ nguyên nguồn. Verifier EOL cũ vẫn PASS cho 18 artifact và bốn runner lịch sử.

## Bước tiếp theo

1. Quân đối chiếu candidate raw C/D với nguồn Linh, chốt hash/UUID/metadata và chuyển đổi expected assertions để chạy official API/DB.
2. Bàn giao An raw chính xác, clock, expected source/hash, source/runtime SHA, actual/comparison và read-only access/view private. Không gửi token/connection string vào Git/nhóm.
3. An chạy UI cùng hash/clock, bật đủ progress D và so strict, ghi report mới. Candidate cũ không tự đổi thành official PASS; giữ Refs #14/#15/#47/#48.

Tái tạo vào thư mục mới:

```powershell
node tests/sprint7/official/prepare-main-cd.cjs D:/my_webside/edutrack-lms/frontend/node_modules/.cache/s7-cd-new
node --test tests/sprint7/official/prepare-main-cd.test.cjs
```

Cần có git objects `b3173bb` và `a49e8e1` từ nhánh An đã push. Tái tạo raw/projection cùng hash; checkoutSha trong manifest phản ánh checkout thực thi.
