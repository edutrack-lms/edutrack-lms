# Actual qualification và generator capacity 03/12/2026

Application SUT pin `142485503ce31f8e262ff4b3761b860944af5445`; collector/tooling patch được đo khi base71a1395 còn dirty, bind bằng exact file hashes và trusted helper/image bytes. Không gán commit tạo sau thành checkout đã đo. `assessment.json` và `guard-proof.json` ghi review của Quân/Codex theo owner takeover, không nhận peer độc lập của Tú.

Actual qualification: 17 mẫu/20 giây, 0 omission, role PID/PSS/cgroup và VU/pool đủ; 59/59 checks, 69 HTTP, 0 HTTPfail; before seeded-fields match/16 bảng, after invariant0. Engine8CPU/8.2GB là upper bounds, không phải dành riêng. Background PSS vẫn partial. Hai lượt cũ bị từ chối giữ trong `prior-failures.json` và raw private; không lọc mẫu để đổi thành PASS.

Capacity probes không HTTP/DB: unshared100VU peakPSS824,156,160bytes (cap1.5GiB); SharedArray + tokens giả1024bytes,100VU86,896,640bytes,1000VU1,815,375,872bytes (cap2CPU/4GiB). Exit0/khôngOOM trong các probe20s. CPU/cap khác nên không nhận A/B sản phẩm. Chọn generator2CPU/4GiB và qualification lại; không suy 1000VU API đạt.

Payload chỉ gồm count/hash/index/cgroup/role/process metadata và host aggregates; không có credentials/raw business rows/dump/key/config hoặc hash config chứa bí mật. Original k6 summary mode0644 được giữ nguyên trong thư mục private0700; input cho receipt là bản600 đúng bytes. Manifest không liệt kê README hoặc chính nó.

75 trước delta /79 Python cuối, 15 native Go helper và37 Node harness controls giữ riêng nguồn; đây không là số test API. Full CI đúng head mới phải thành công trước merge/campaign. **0/6 official; NFR-05 NOT_EVALUATED; NFR-01 vẫn FAIL.** Sau qualification còn baseline/reset/resource/continuous-VU/threshold review của từng run, không tự gán valid=true.
