# Tú — review #162 và qualification theo cây tiến trình, 19/11/2026

Refs #45, #46, #47, #48, #50, #51. Tooling chưa commit tại thời điểm thực thi;
hash nguồn và trạng thái working tree lúc chạy được giữ trong verification.
Nguồn cũ ở #158/#161/#164 được giữ nguyên; không đổi nhãn thành evidence của lượt mới.

## Review delta PR #162

Đã checkout và kiểm tra đúng head `e2e483f63d26ba4fb8c92b6317c7f8d3f04fc26b`,
so với nguồn finding `d2f6c07044a028cfc45de6f34e372770212aed85`:

- Raw và expected được capture một lần qua FD có guard; parse và SHA-256 dùng cùng bytes.
  Metadata expected không đọc lại đường dẫn cuối lượt; UTF-8 không hợp lệ bị từ chối.
- 35/35 guard/unit tests, 13/13 integration controls đạt; đây là kiểm hạ tầng,
  **0 official Sprint 7 passes**.
- Chạy lại đúng preload của finding cũ: A đã capture không được chấp nhận dưới
  hash B; exit 1 trước mở DB/tạo output. Evidence lỗi tại D2 vẫn giữ nguyên nguồn.
- Bốn source hashes trong manifest của Quân khớp bytes ở E2. Manifest của Quân
  ghi base D2 và working tree chưa commit lúc chạy; Tú đã lặp kiểm thử ở checkout E2.
- Xác nhận 4/4 CI jobs success ở hai run [44437019390](https://github.com/edutrack-lms/edutrack-lms/actions/runs/44437019390)
  và [44437019391](https://github.com/edutrack-lms/edutrack-lms/actions/runs/44437019391).
  Migration, player E2E và các nhóm Compose thực sự chạy. CI merge checkout:
  `ba588c989305dde2f5047f3d40c08af4ce28010a`.

Không còn finding raw/hash đã tái hiện trong phạm vi delta này. Sau khi Tú đồng ý,
đã gửi và xác minh [Approve chính thức](https://github.com/edutrack-lms/edutrack-lms/pull/162#pullrequestreview-5974690757)
bằng tài khoản cá nhân `vantu242006-wq`, đúng head E2. Nội dung giữ tại
[review body](sprint7-tu-review162-approve-20261119.md), receipt trong evidence;
chưa thực hiện merge.

## Qualification mới theo envelope tổng cùng host

Ứng dụng chạy ở release `530ae6e23e70eafa4f2706423790d6c890f0657d`.
Nguồn backend/frontend/migrations/workload và collector Node của release được giữ nguyên.
Tool đo Go/Python mới chưa commit lúc chạy, có hash riêng trong verification.
SUT ghi `dirty: true` vì có tooling mới chưa theo dõi; không gán nó thành clean checkout.

Seed `s7-final-20261118`, asOf `2026-11-18T00:00:00.000Z`; fingerprint
`eb0ca86f2df9522b70384810150012db6df8bd234c46b391a78c2b7dec214834`.
Schema mới `s7_tu_qproc_89cc2eef` trên DB test riêng; 001–006 chỉ áp dụng khi DB test
mới còn rỗng. Không reset schema/DB cũ. Profile giữ pool 5, timeout kết nối 5 giây,
statement timeout 30 giây, UTC/TCP và Analytics bật. Timeout kết nối của launcher
synthetic khác default sản phẩm 20 giây; khác biệt này được ghi rõ, chưa sửa default.

Generator/SUT/DB cùng host, cùng membership `0::/`. Visible cgroup upper bounds
là **2 CPU / 8 GiB dùng chung**; không phải CPU/RAM dành riêng hay dung lượng rảnh.
Ancestors ngoài namespace không quan sát được. Docker rootless driver `none` không
enforce DB HostConfig khai báo 1 CPU/2 GiB. Generator mới không khai báo cap riêng;
không chỉnh daemon hoặc quyền dữ liệu để giả lập giới hạn.

Qualification 10 VU/30 giây đạt **138 requests, 118 checks, 0 lỗi**, 20 iterations.
Entrypoint nhỏ import `smoke.js`; options/hash riêng được lưu, không sửa workload
chính thức hoặc gọi các metric smoke là steady NFR.

| Tiến trình | Số process quan sát | RSS sum cao nhất | PSS sum cao nhất | CPU interval cao nhất, core-equivalent |
| --- | ---: | ---: | ---: | ---: |
| Generator | 1 | 129056768 B | 129048576 B | 0.0436 |
| Backend SUT | 1 | 59555840 B | 48135168 B | 0.5657 |
| PostgreSQL + workers | 9–12 | 194850816 B | 61138944 B | 0.0327 |

Mỗi mẫu đều đối chiếu đủ cây process qua PID/start/NSpid với host, container ID/start
và SUT PID/start không đổi; PSS đủ cho cả ba role. RSS sum có thể đếm trùng shared
pages; PSS là phân bổ tỷ lệ, không phải private RAM. Không lấy số RAM host gán cho DB.

Có **10 mẫu trong 20.179 giây** bên trong lượt 30 giây; VU thực tế luôn 10, pool max 5.
Khoảng cách start thực tế 2172–2329 ms, mỗi mẫu 172–502 ms. `omissions: []` mô tả các
kiểm tra capture, không phải công nhận toàn chiến dịch. Snapshot không nguyên tử và
không thấy mọi process ngắn hạn giữa các mẫu; CPU waited-child có giới hạn khi reaping.

Host cgroup memory cao nhất khoảng 1.02 GiB, gồm ứng dụng/background/kernel/cache.
Trong cửa sổ có thêm 10 throttle events / 801104 µs; chưa quy kết nguyên nhân NFR-05.
Background có 25–30 process; RSS sum được ghi nhưng PSS chỉ đọc được 4 process do
khác UID. Phần PSS thiếu không biến thành 0 hoặc tổng RAM nền. CPU background chỉ
tính delta của instance PID/start cùng tồn tại, kèm số process mới/rời; không gọi đó
là tổng CPU liên tục và không trừ host-minus-role để suy diễn.

Before snapshot khớp seeded fields, `baselineClean: null` giữ nguyên. Sau lượt chỉ
`lesson_progress`/`watch_sessions` đổi; ba invariants đều 0, indexes giữ nguyên.
Fixture đã mutate được giữ lại, không dùng lại làm baseline sạch. SUT/generator và
QA DB do lượt này khởi động đã dừng, giữ container/volume/dữ liệu.

## Evidence và bước tiếp theo

[Thư mục evidence](evidence/sprint7-tu-process-qualification-20261119/verification.json)
gồm raw monitor/before/after, resource assessment, transport summary, SHA nguồn,
kiểm chứng delta và log 10 Go + 9 Python controls đều đạt. Raw k6/config/fixture
chứa thông tin riêng được giữ ngoài Git; chỉ công bố hash và summary allowlist.
Binary static ngoài Git, build từ Go 1.27.4 official archive đã xác minh SHA-256;
[hướng dẫn chạy](../scripts/process-monitor/README.md) và source được bàn giao cùng gói.

- #164 đã được Quân Approve mapping SEC Compose local. Đang chờ tích hợp; không tự merge.
- #46: nhờ Quân review đúng profile và giới hạn phép đo mới. Sau khi hai bên chốt
  envelope/monitoring mới chuẩn bị ba cặp baseline 100/load 1.000 VU với reset ledger,
  raw/config/monitoring đầy đủ. **Chưa chạy sáu lượt và chưa nhận NFR-05 đạt**.
- Raw sáu lượt cũ vẫn chưa được bàn giao đủ. Không dựng lại số liệu, không đổi nguồn
  Backend `0304f48` / runner `298620c` thành nguồn mới.
- #163/#165: raw/mapping, progress D và cách biểu diễn timestamp còn chờ Linh/Quân
  xác nhận; chưa sửa oracle hoặc gọi candidate thành official expected PASS.
- Giữ Refs/các issue nghiệm thu mở; #50/#51 tiếp tục theo gate rollout, không Neon/007.
