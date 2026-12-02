# Capture campaign trên cùng layout nhiều container

Refs #46. Profile mới `per-role-cgroup-campaign-v1` chỉ mở **telemetry bounded tối đa600 giây**, có prerequisite kiểm bằng bytes của qualification thực. Profile cũ `per-role-cgroup-v1` giữ nguyên giới hạn qualification30 giây và từ chối campaign; legacy equality guard không đổi. Không có `valid=true`, tự nhận reset/capacity hoặc NFR PASS.

Trước khi dùng profile mới phải chạy lại qualification nhỏ bằng đúng `monitor.py`/`role_cgroups.py` mới và helper/image đã pin. Giữ failure trước đó. `qualificationEvidence` chứa đúng sáu entry `monitor`, `preflight`, `before`, `after`, `transport`, `review`; mỗi entry có `file` absolute và `sha256` của bytes thực. Các tệp owner-only0600 trong thư mục0700 ngoài repo, không symlink, không overwrite. Báo cáo monitor được đọc giới hạn16MiB; năm file khác vẫn4MiB, default private reader không đổi. Mount tệp thực vào collector bằng đường dẫn cấu hình private, không copy vào image/Git.

Validator yêu cầu actual qualification≤30 giây, source hashes đúng, không omission, ít nhất3 mẫu, role PID mapping/PSS và ancestor cgroup đủ, VU/pool fresh. Preflight phải pin đúng application và Engine/boot/CPU/RAM upper envelope. Mỗi role ở campaign giữ image và declared limits đúng qualification; container ID/start/cgroup của **lượt mới** vẫn phải được preflight/monitor kiểm thực, không tái dùng PID cũ. Before/after phải có source sạch,16 bảng, invariant0; before seeded-fields match, index fingerprint không đổi. Transport cần checks>0/0fail, HTTP>0/0fail.

Review là receipt riêng, không sửa qualification gốc. Schema:

```json
{
  "kind": "OWNER_QUALIFICATION_REVIEW",
  "status": "ACCEPTED_FOR_CAMPAIGN_TELEMETRY",
  "reviewedBy": "actual reviewer identity",
  "applicationSha": "actual full 40-character source SHA",
  "engineId": "actual Engine ID",
  "evidenceSha256": {
    "monitor": "actual bytes hash",
    "preflight": "actual bytes hash",
    "before": "actual bytes hash",
    "after": "actual bytes hash",
    "transport": "actual bytes hash"
  },
  "independentPeerClaimed": false,
  "fullNfrAccepted": false
}
```

Người vận hành phải review raw spans/gaps, baseline/background/capacity/reset và ghi người review thực. Nếu chủ dự án tự điều phối theo takeover thì ghi rõ self-review, không gán thành peer của Tú hoặc nguồn máy khác. Receipt chỉ cho phép **thu telemetry** trong envelope đã review. Mỗi run vẫn cần kiểm sạch trước, mutation bounds sau, indexes/pool, source/workload/native bindings, VU steady coverage, CPU/throttling/PSS/pressure/gaps và workload thresholds. Report mới ghi `campaignCaptureAuthorized=true`, `fullNfrAccepted=false` và `reviewedQualification` của receipt đã dùng. Không phát trường legacy `fullCampaignAllowed` có nghĩa mơ hồ ở profile mới; output qualification/legacy giữ nguyên. Đây không là phép bỏ guard hoặc đổi ngưỡng.

`tests/sprint7/load/monitored-workload.js` gọi nguyên module `workload.js`: cùng options100/1000VU,390 giây, steady60–360 giây, routes/requests/pacing/thresholds. Chỉ thêm Counter `s7_setup_complete` sau setup để bắt đầu collector đúng thời gian, và teardown sleep20 giây giữ PID. Wrapper và module gốc phải ghi hash riêng; wrapper không phải phép đo login500 request của NFR-01. Chạy3 cặp100/1000VU trên fixture được reset thực, không dùng smoke10VU để thay lượt nào. NFR-05 theo tiêu chí degradation đã freeze; không thay expected để đạt.
