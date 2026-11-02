# PR #147 — siết kiểm thử buffering

Lượt chạy ngày **03/11/2026 (UTC+7; 02/11 UTC)**, sau review commit `cda187bed3792a0cfcf313078ff39e892b38b90f` của An. Product vẫn là Backend head **01a3c63f35b0c4ca36d8214911a712592a663925**, đã nhận main **ce7c895ce19372972ec788378278a04435bf41bb**. Không sửa mã UI/Player/Backend hoặc migration.

## Sửa khoảng trống kiểm thử

Assertion cũ chỉ kiểm DB đứng yên trong lúc waiting và tăng hơn một giây sau khi phát lại. Khoảng chờ 2,5 giây ngắn hơn heartbeat 10 giây; nếu tracker cộng nhầm phần waiting vào lần flush tiếp theo, ca đó vẫn có thể qua. Đây là thiếu sót của phép kiểm, chưa phải bằng chứng có lỗi trong Player.

Ca mới chờ đúng sample của lần pause cuối được lưu vào DB, rồi so phần counter tăng với thời gian giữa native `playing` sau buffering và native `pause`. Events phải trusted, đúng thứ tự waiting → playing → pause, không có waiting/seeking/ended chen giữa đoạn phát lại. Độ lệch tối đa **0,35 giây** dành cho scheduling/rounding; giữ cả điều kiện counter tăng và thời gian waiting ít nhất 2,5 giây.

## Bằng chứng mới

- **9/9 browser/API/DB PASS**, 0 fail, 52,4 giây. Có 11 bản ghi do ca đầu chạy ba technical datasets; không gọi thành 11 tests.
- Ca buffering: DB **4,88 → 4,88 → 6,47 giây**; native waiting **2,976 giây**, native playing sau resume **1,5899 giây**, DB tăng **1,59 giây**. Nếu cộng nhầm khoảng waiting này, độ lệch sẽ lớn hơn ngưỡng 0,35 giây.
- **24 request Watch: 6 POST / 18 PUT**, một phản hồi PUT bị cố ý làm mất sau DB commit; retry cùng session không cộng đôi. Số request có thể thay đổi theo timing, không phải số lượng cố định mà test yêu cầu.
- Node 22.23.4, Chromium 154.0.8037.57, PostgreSQL 14.24 trong container test riêng. API/browser và assertion DB dùng runtime LOGIN hạn chế; preflight PASS, không superuser. Video H.264 thực qua HTTP Range loopback, không dispatch media event giả.
- Trước full run, ca buffering được chạy riêng và đạt 1/1. Không cộng lượt lặp này vào tổng 9 ca.

Log [browser-checks.txt](browser-checks.txt), [results.json](results.json), [watch-requests.json](watch-requests.json), [role-preflight.json](role-preflight.json), [verification.json](verification.json). `results.json` lưu native timestamps và `timing` để kiểm lại phép so. Session private đã xóa khi server dừng; log/request không lưu auth headers, JWT hoặc mật khẩu.

Các kết quả frontend 54/54, lint/build và evidence ban đầu vẫn thuộc [lượt 02/11](../sprint6-an-integration-20261102/README.md) với hashes harness tại commit `cda187b`. Chúng không được ghi thành đã chạy lại trong lượt sửa assertion này. Evidence cũ #143 giữ nguyên nguồn SHA.

## Tái tạo

Dùng các bước chuẩn bị product/private DB/media trong README lượt ban đầu. Từ thư mục `tests`, thêm đường dẫn evidence tuyệt đối để tránh ghi đè kết quả cũ:

```bash
S6_PRODUCT_PATH=/workspace/an-product-01a3c63 \
S6_PRIVATE_DIR=/tmp/an-s6-private \
S6_MEDIA_FILE=/tmp/an-s6-private/tracking.mp4 \
S6_CHROMIUM_EXECUTABLE=/usr/bin/chromium \
S6_EVIDENCE_DIR=/tmp/an-s6-review-evidence \
node node_modules/playwright/cli.js test --config=sprint6/integrated/playwright.config.js
```

Để chạy riêng buffering, thêm `--grep 'real stream'`. `S6_EVIDENCE_DIR` được cả server và spec dùng chung; nếu bỏ biến này, đường dẫn mặc định cũ được giữ để tương thích.

## Phần còn PENDING

- Linh đã mở [#146](https://github.com/edutrack-lms/edutrack-lms/pull/146), head `bc8686b5931a60fb36bdf30c8a254a16c8f6b634`, cho metrics và ba expected chính thức #42. Cần chốt/review và đối chiếu các expected này với API/DB/Snapshot/UI; lượt hiện tại vẫn dùng technical fixtures, chưa nhận là đã đạt expected #146.
- QA độc lập của Tài, đối chiếu Snapshot sau activity và frozen kỳ cũ, review DB/quyền độc lập của Tú; peer approval/merge #139 theo các mục bắt buộc.
- CDN production, load/p95 và vận hành trên Neon chung chưa thực hiện. Lượt này chỉ ghi vào PostgreSQL local riêng.
- CI xanh của #147 tại `cda187b` thuộc commit cũ; sau khi An tự commit/push bản sửa, cần kiểm CI của head mới.

AI hỗ trợ sửa phép kiểm và thực thi local. Bản bàn giao chưa được AI commit/push hoặc đăng comment/review/merge GitHub; An trực tiếp review và thực hiện các bước Git.
