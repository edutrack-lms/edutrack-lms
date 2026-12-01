# Checklist môi trường NFR-01 / #49

Trạng thái: **WAITING_FOR_TEST_HOST**. Chưa có hạ tầng được cấp; chưa chạy tải ứng dụng, chưa có baseline P95 và chưa có tối ưu dựa trên số đo. Quân phụ trách chuẩn bị/thực thi; một thành viên khác peer kết quả trước nghiệm thu. [Protocol](sprint8-nfr01-plan-20261125.md), [lệnh chạy](../tests/sprint8/nfr01/README.md).

## Đầu vào phải ghi trước khi đo

| Đầu vào | Điều kiện / bằng chứng | Hiện tại |
| --- | --- | --- |
| Host và topology | Linux generator + SUT, PostgreSQL 14 test riêng; ghi cùng máy hay khác máy, network hop và phần nào cùng chia CPU | PENDING |
| Quyền sử dụng | Môi trường test được cấp; không Neon chung, không target production; chỉ loopback theo runner hiện tại | PENDING |
| Tài nguyên từng thành phần | CPU model/count, quota/cpuset, RAM/limit/swap, disk, container/VM limits và tải nền; ghi số thực tế, không gán cấu hình lịch sử của #46 | PENDING |
| Runtime và dependencies | Node 22 cho generator/SUT, PG 14; ghi patch version, image digest, dependency lock hashes | PENDING |
| Socket/FD | Ghi `ulimit -n` và giới hạn process/container; tối thiểu 2.048 cho generator/SUT làm preflight, không tự chứng nhận đủ tài nguyên chỉ từ giá trị này | PENDING |
| Nguồn chạy | Commit chứa bản sửa API đã review; checkout runtime sạch, SHA thực chạy và runtime/tooling hashes từ report; kiểm không có source drift giữa prepare/start/run | PENDING |
| Cấu hình sản phẩm | Pool max=5, connect timeout=20.000 ms, idle timeout=10.000 ms; giữ logging; ghi PG settings/index hashes; advanced flag bật | PENDING |
| Dataset | `s8-nfr01-v1`, clock `2026-11-25T00:00:00.000Z`, fingerprint `4e4b2cd731680a2045e0fce819102bff9952b5e9a50839a259a28e15743aed81` | PREPARED; tạo mới trên host đo |
| Fresh baseline | Schema/fixture/output mới cho mỗi profile × replica; trace tạo mới, rows/default fields, role grants/indexes và after-state; `baselineClean` cần peer, không tự đổi true từ counts | PENDING |
| Monitoring | Generator CPU/RSS/event loop, SUT CPU/RSS/event loop và pool queue; DB CPU/RAM/I/O/locks/connections; timestamp bao trùm cửa sổ đo và SHA/hash liên kết | PENDING |
| Phạm vi ký nhận | Cập nhật01/12:19profile/18operation gồm hai GET API-01; các API ngoài phạm vi còn cần quyết định coverage trước kết luận toàn NFR-01 | PENDING |

Giới hạn FD 2.048 là điều kiện chuẩn bị cho 500 socket HTTP cộng kết nối theo dõi; vẫn phải quan sát tài nguyên thực tế. Không tự tăng cấu hình hệ thống hoặc mua host. Các lệnh runner hiện tại dùng HTTP/TCP loopback: nếu chọn nhiều host với remote URL, phải sửa guard/protocol và review trước, không bỏ guard để chạy.

## Trình tự thực hiện khi có host

1. Ghi các đầu vào trên và lưu manifest môi trường không chứa credential. Config/fixture/token giữ private ngoài repo, thư mục 0700, file 0600. Kiểm generator không nghẽn để phân biệt giới hạn bộ tạo tải với giới hạn Backend.
2. Chạy controls synthetic trên chính host. Chọn profile/replica, tạo schema và dataset mới bằng `prepare.cjs`, kiểm baseline và metadata. Không tái dùng schema smoke đã consumed.
3. Khởi động SUT bằng `start-local.cjs`, đối chiếu nguồn/cấu hình, bật monitoring cho generator/SUT/DB. Chạy `run.cjs ... --execute` theo README; không cần dựng campaign 1.000 VU của #46.
4. Đo từng endpoint riêng: 500 request mỗi wave, 1 warmup + 20 wave đo, 3 replica mới. Mỗi wave phải thực sự có 500 HTTP request chồng lấp; thiếu overlap là INVALID. TCP preconnect nằm ngoài latency; đây là burst với keep-alive, không phải 500 request giữ liên tục hay TLS/public-network benchmark.
5. Ghi P50/P95/P99/max, status/error counts, concurrency/overlap, SHA và sample hashes theo endpoint/replica. Tất cả lỗi/timeout ở trong số đo. Chỉ đạt metrics khi P95 **< 500 ms**, ít nhất 95% request dưới 500 ms và zero unexpected errors; không gộp endpoint hoặc lấy median để che fail.
6. Gộp đủ 57 report qua `aggregate.cjs`; peer tài nguyên, baseline và coverage. Bộ48report là nguồn cũ16profile, không đổi nhãn sang lượt mới. Bất kỳ phần nào chưa xác minh giữ `fullNfr01Accepted=false`.

## Tối ưu sau baseline

- Nếu latency tăng cùng pool waiting: kiểm query timings, transaction duration và lock trước khi đề xuất pool/index. Nếu CPU Backend cao: profile CPU; nếu generator bão hòa: lượt đo INVALID, qualification lại generator.
- Với endpoint chậm, thu `EXPLAIN (ANALYZE, BUFFERS)` chỉ trên DB test; lệnh này thực thi query, nên dùng SELECT hoặc transaction test được kiểm soát. Không chạy mutation benchmark trên DB chung.
- Lưu baseline trước sửa, diff tối ưu qua PR, rồi tạo baseline dữ liệu mới với cùng seed/clock/envelope. Ghi hai SHA riêng và đo lại endpoint bị ảnh hưởng cùng các luồng liên quan. Không so raw latency khác host/cấu hình như một cải thiện do code.

## Đầu ra bàn giao

Manifest môi trường + báo cáo/raw samples/monitoring đã scan secret + bảng endpoint/replica và hai SHA khi có tối ưu. Trước khi có host, chỉ bàn giao checklist và harness; giữ #49 mở. Campaign #46 có qualification/100–1.000 VU/NFR-05 riêng và không được thay bằng gói này.
