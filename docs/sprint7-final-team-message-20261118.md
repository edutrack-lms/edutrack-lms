Mọi người ơi, các PR trước đã vào main `530ae6e`. Mình đã hoàn tất thêm phần QA/tooling có thể làm độc lập: loader expected + API/DB fixed clock + view UI chỉ đọc; Backend375/375, coverage94,53%; Compose API on/off, gateway quyền/audit và persistence16 bảng đều đạt trên DB riêng. Đây là kết quả kỹ thuật, chưa thay expected chính thức hoặc full load. Hồ sơ: `docs/sprint7-quan-final-qa-20261118.md`; hướng dẫn dữ liệu: `docs/sprint7-official-intake.md`.

Để đóng Sprint7, mình chốt thứ tự như sau; mọi người có thể bắt đầu các phần song song:

**1. Linh — ưu tiên raw và expected #48.**

- Bàn giao S7-A/B trước, sau đó C/D. Mỗi gói cần raw nguồn, alias→UUID, phép tính tay/công thức, fixed asOf, raw rows và expected JSON theo intake. A/B bao gồm empty/null/module/histogram; C video/watch/quiz/raw boundary; D risk/time/grace/cohort/filter/sort.
- Hash đúng byte raw rows sau khi thống nhất ánh xạ; expected cùng hash/asOf. Không lấy output Backend hay fixture kỹ thuật làm oracle. Nếu nguồn đang là CSV/alias, gửi nguyên nguồn và mapping, mình chuyển adapter rồi nhờ Linh đối chiếu.
- Ghi assertion→case matrix và cập nhật glossary/proxy disclaimer; xử lý discrepancy theo nguồn tính độc lập. PR152 là backlog đã merge, chưa thay cho gói dữ liệu này. Giữ `Refs #48` đến khi đủ AC.

**2. An — review tooling UI, rồi đối chiếu official theo từng gói nhận được.**

- Review hướng dẫn view chỉ đọc; mình cung cấp access private trên môi trường test, không đưa token/password vào Git hoặc nhóm. Dùng cùng fixture/hash/asOf để đối chiếu module/histogram/video/quiz/risk, ghi expected/actual từng assertion UI.
- Giữ nguyên source của evidence11/11 và Compose3/3 trong #160; không đổi chúng thành lượt chạy mới. Mã sản phẩm chưa đổi nên chưa cần chạy lại toàn bộ. Nếu có fix UI/Backend ảnh hưởng flow, chạy lại phần liên quan trên SHA tích hợp mới.
- Bàn giao report mới có UI/Backend/runner SHA, raw hash/clock, ảnh/log đã lọc và finding còn mở. Giữ `Refs #14, #15, #47` tới khi đối chiếu đủ.

**3. Tú — peer QA/SEC và qualification tải, không chờ Linh.**

- Review PR QA mới của mình, nhất là new-schema/READ ONLY, fixed clock, report provenance và audit inspector owner chỉ đọc. CI đạt và nội dung phù hợp thì gửi Approve chính thức; comment thông thường chưa thay Approve.
- Chốt report SEC-01–08 theo target nghiệm thu **Compose local riêng**. Reuse126probes, SEC03 body isolation và browserCORS12+1 đúng source; ghép gatewayJWT/audit/inventory mới. Không cần làm lại toàn bộ bộ kiểm đã được chấp nhận. Production/Neon vẫn ngoài phạm vi lượt local.
- #46: release530ae6e, seed `s7-final-20261118`, asOf `2026-11-18T00:00:00.000Z`, workload/ngưỡng hiện có; chi tiết/hash trong hồ sơ. Mỗi run schema mới cùng dữ liệu/passwordHash private, runtime harness pool5, connection5s, statement30s; ghi rõ khác default app.
- Dùng máy QA hiện có làm candidate cho qualification nhỏ: xác minh topology/CPU/RAM/limits, PID/container, monitor generator/SUT/DB/VU/pool và reset trace. Gửi envelope + kết quả qualification để mình cùng kiểm trước6fullruns. Chưa gọi máy đã đạt1.000VU, không tự tăng pool/thêm007.
- Sau gate đó, chạy3cặp100/1.000 đúng390s, giữ raw/summary/monitoring/reset/config hashes đầy đủ; review INVALID trước khi so P95. Nếu thiếu tài nguyên hoặc có finding, báo rõ bottleneck/evidence để mình phối hợp; không hạ ngưỡng.
- Raw6run cũ chưa tìm được thì ghi đúng giới hạn và tiếp nhận bổ sung sau, không chặn qualification mới. Không sửa số lịch sử. #50/#51 vẫn theo rollout gate riêng, chưa thao tác Neon.

**4. Phần mình — Quân, phụ trách QA #47 thay Tài.**

- Đưa PR QA mới lên để peer/CI, xử lý review và tích hợp.
- Nhận A/B rồi C/D là chạy API/DB ngay, phối hợp An đối chiếu UI và Linh review discrepancy; sửa Backend nếu finding có bằng chứng. Phối hợp Tú đọc monitoring/load và đo lại sau fix.
- Ghép đủ11AC,3E2E, SEC và NFR; lập biên bản nghiệm thu/Review/retro và cập nhật từng issue sau peer chốt. Chưa đóng Sprint7 trong lúc official expected hoặc NFR-05 còn thiếu.

Mỗi lượt bàn giao giúp mình ghi: **đã có / còn thiếu / source SHA và evidence / bước tiếp theo**. Các issue hiện giữ `Refs`; chỉ dùng `Closes` khi đủ AC của chính issue đó. Credential, raw token và connection URI chỉ giữ private.
