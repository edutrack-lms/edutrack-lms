# Tú — khôi phục qualification b26efdc và đối chiếu với #166

Refs #46, #47. **RECOVERED_VERIFIED_READY_FOR_PEER_REVIEW**; chưa kết luận NFR-05 đạt.

## Đã khôi phục và kiểm chứng

- Đọc lại remote blob `5eb60072e1f422600c3b73814548572310690971` bằng Base64. Đúng84335bytes và SHA256 `a68b58e2bcbd2d24cd14d07dd75fc7a0132b47a5e7d4ecdb0d51a781d58f9aa1`; Git blob SHA cũng khớp.
- Khôi phục nguyên commit `b26efdc05247072fa789f7c0021269e1a73853ff` tại repository riêng. Parent/base `530ae6e23e70eafa4f2706423790d6c890f0657d`; tree `92ad5e1cb81d216c0e2f0b638966efa66f11ae08`; đúng23tệp mới, Author/Committer `Pham Van Tu <vantu242006@gmail.com>`.
- `git bundle verify` và `git verify-pack` đạt. Toàn bộ23tệp mới khớp Git object và giữ nguyên bytes khi đưa vào checkout bàn giao.
- 14/14artifact length/SHA256 và13/13source hashes trong manifest gốc khớp. Bốn source hashes E2 của review #162 được đọc lại từ GitHub và khớp riêng; không gộp nguồn E2 với release ứng dụng530ae6e.
- Python controls của tooling khôi phục: chạy lại9/9đạt. Go controls gốc10/10đạt có log đã kiểm hash, nhưng KHÔNG chạy lại trong phiên này vì không có Go compiler. Không gán log lịch sử thành kết quả mới.
- Khôi phục640/648blobs của base;8PNG wireframe lịch sử không đổi, mỗi tệp trên1MB, chưa materialize được qua Contents API. Không có tệp nào trong23tệp mới bị thiếu. Không tạo ảnh thay thế và không tuyên bố full-repository fsck đạt.

[Verification của lượt khôi phục](evidence/sprint7-tu-recovery-20261120/verification.json). [Báo cáo qualification gốc](sprint7-tu-process-qualification-20261119.md). [Manifest gốc](evidence/sprint7-tu-process-qualification-20261119/verification.json).

## Tính lại evidence từ raw đã khôi phục

Dùng source monitor.py nguyên bản để kiểm lại dữ liệu đã lưu, KHÔNG chạy workload mới:

-10samples: host/namespace role bindings và visible-ancestor upper bounds đều khớp dữ liệu raw;27role CPU intervals khớp phép tính lại.
- Generator/SUT/PostgreSQL được liên kết đủ bằng identity và NSpid trong từng mẫu. PostgreSQL có9–12process; PSS đủ cho ba role. PSS background không đầy đủ được giữ rõ, không biến phần thiếu thành0.
- Summary khớp qualification-result:138requests,118checks pass,0check fail,HTTP failure rate0,20iterations.
- Before seededFieldsMatch=true, baselineClean=null. After chỉ lesson_progress/watch_sessions đổi; ba invariants đều0 trước/sau; index hash không đổi. Fixture đã mutate không được tái dùng làm baseline sạch.
- Mười mẫu bao cửa sổ20.17937s trong qualification30s; không phải monitoring toàn30s hoặc steady300s. Khoảng sample lớn nhất2328.489ms.
- Visible envelope2CPU/8GiB dùng chung, cgroup driver none; không nhận DBdeclared2GiB là enforced. Ancestors ngoài namespace không quan sát được; snapshot không nguyên tử và không thấy mọi process ngắn hạn.

Trạng thái gốc đúng là **PROCESS_CAPTURE_COMPLETE_PEER_ENVELOPE_REVIEW_PENDING**, fullCampaignAllowed=false. Không sửa artifact lịch sử để đổi trạng thái này.

## Đối chiếu với PR #166

| Hạng mục | b26efdc đã khôi phục | #166 /806ae0c |
| --- | --- | --- |
| Mục đích | Qualification nhỏ trên stack thật ngày19/11 | Companion chuẩn bị đường đo ở phiên mới ngày20/11 |
| Tooling | Go probe + Python monitor, liên kết PID/start/NSpid xuyên namespace | Node companion, process tree và cgroup; container linkage chưa xác minh thì giữ INCOMPLETE |
| Dữ liệu |10mẫu, role PSS đầy đủ, VU/pool/host/background và before/after thật |3mẫu prerequisite với ba role chưa cấu hình; không có tải hoặc DBrequest |
| Tests |9Python chạy lại;10Go là nguồn log lịch sử đã xác minh |30/30local tests và hai workflow CI success ở lượt kiểm gần nhất |
| Thời lượng công cụ | Qualification tối đa30s | Capture tối đa600s; chưa chứng minh độ phủ trên host rootless thật |
| Điều kiện nghiệm thu | Chờ Quân/Tú peer review profile và giới hạn | Draft chưa review; không thay evidence qualification cũ |

Hai gói trùng một phần mục đích nhưng KHÔNG tương đương về nguồn chạy, runtime hay cách liên kết namespace. Giữ nguyên hai nguồn, không cộng số samples/tests/HTTP hoặc so hiệu năng giữa hai môi trường. Dùng gói Go/Python và raw19/11 làm căn cứ review qualification đã thực hiện; Node companion là công cụ bổ sung, chưa coi nó thay được phép đo qua namespace.

Không cần viết lại bộ đo hoặc review lại finding raw/hash đã được xử lý trong #162. Chưa xóa tooling Node, sửa threshold, tăng pool, thêm007 hoặc thao tác Neon. Chưa tự đổi trạng thái/merge #166.

## Dấu vết thao tác chuyển gói

Blob nhị phân gốc không được upload lại. Sau khi Tú duyệt riêng, tạo tree `56297266b748f5bd03134760b5ed26041a648c35` và commit chỉ phục vụ đọc `b1332d089b9fb582e7c2d177ca32f3e9c5a73dea`; tác giả/committer đúng danh tính cá nhân. Commit này không gắn nhánh, không dùng làm product/release hoặc nguồn qualification. Không sửa main hoặc nhánh #166 để đọc bundle.

## Bàn giao và bước tiếp theo

Gói sẵn sàng trình Tú duyệt commit gồm23tệp gốc giữ nguyên + báo cáo này + verification mới (25tệp). Commit/push mới vẫn cần phê duyệt riêng; chưa thực hiện trong lượt khôi phục. Không đưa bundle, base64, private fixture/config hoặc credential vào nhánh bàn giao.

Cần Quân review exact profile2CPU/8GiB cùng-host, phạm vi namespace, coverage/PSS/background, timing và cấu hình launcher (connection timeout5s khác default sản phẩm20s) trước campaign. Chỉ sau khi gate được chốt mới chuẩn bị3cặp100/1.000VU với baseline sạch và monitoring phù hợp workload390s/steady300s.

Official raw/mapping/expected vẫn theo #163/#47/#48; rollout #50/#51 vẫn gate riêng. Lượt khôi phục này không mở DB, seed/reset, migration, chạy HTTP hoặc load, và không cấp phép rollout.

### Bản nháp cập nhật nhóm — chưa gửi

> @Quân mình đã khôi phục nguyên gói b26efdc gồm23tệp, kiểm remote bundle checksum,14artifact hashes,13source hashes và4source E2 đều khớp; Python controls chạy lại9/9. Tính lại10samples/27CPUintervals, bindings và envelope từ raw đều khớp. Qualification19/11 đúng138requests/118checks/0HTTPerrors, PostgreSQL9–12process vàPSS đủ ba role. Gói này khác #166: #166 chỉ là companion/prerequisite ở phiên mới. Mình giữ nguyên evidence cũ, chưa nhận NFR05PASS; nhờ bạn peer review envelope2CPU/8GiB dùng chung và các giới hạn trước campaign100/1.000VU. Chưa tăng pool/index007 hoặc thao tác Neon.
