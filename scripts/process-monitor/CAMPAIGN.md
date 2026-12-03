# Capture campaign trên cùng layout nhiều container

Refs #46. Profile mới `per-role-cgroup-campaign-v1` chỉ mở **telemetry bounded tối đa600 giây**, có prerequisite kiểm bằng bytes của qualification thực. Profile cũ `per-role-cgroup-v1` giữ nguyên giới hạn qualification30 giây và từ chối campaign; legacy equality guard không đổi. Không có `valid=true`, tự nhận reset/capacity hoặc NFR PASS.

Trước khi dùng profile mới phải chạy lại qualification nhỏ bằng đúng `monitor.py`/`role_cgroups.py` mới và helper/image đã pin. Giữ failure trước đó. `qualificationEvidence` chứa đúng sáu entry `monitor`, `preflight`, `before`, `after`, `transport`, `review`; mỗi entry có `file` absolute và `sha256` của bytes thực. Các tệp owner-only0600 trong thư mục0700 ngoài repo, không symlink, không overwrite. Báo cáo monitor được đọc giới hạn16MiB; năm file khác vẫn4MiB, default private reader không đổi. Mount tệp thực vào collector bằng đường dẫn cấu hình private, không copy vào image/Git.

Validator yêu cầu actual qualification≤30 giây, source hashes đúng, không omission ngoài departure có review riêng ở mục dưới, ít nhất3 mẫu, role PID mapping/PSS và ancestor cgroup đủ, VU/pool fresh. Preflight phải pin đúng application và Engine/boot/CPU/RAM upper envelope. Mỗi role ở campaign giữ image và declared limits đúng qualification; container ID/start/cgroup của **lượt mới** vẫn phải được preflight/monitor kiểm thực, không tái dùng PID cũ. Before/after phải có source sạch,16 bảng, invariant0; before seeded-fields match, index fingerprint không đổi. Transport cần checks>0/0fail, HTTP>0/0fail.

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

## Tiến trình rời `/proc` trong lúc lấy census

Helper chỉ phân loại departure khi **ENOENT** ở stat/status và cùng PID namespace, probe `kill(pid, 0)` trả **ESRCH**. Probe cố định signal0 không gửi tín hiệu hoặc thay trạng thái tiến trình; success/EPERM/lỗi khác vẫn là unknown/error. ENOENT riêng lẻ không đủ vì procfs có thể che thông tin theo quyền. [Linux kill(2)](https://man7.org/linux/man-pages/man2/kill.2.html) và [procfs hidepid](https://www.kernel.org/doc/html/v6.9/filesystems/proc.html#mount-options) là nguồn semantics. Mọi entry vẫn nằm trong `censusErrors`; collector vẫn ghi `HOST_PROCESS_CENSUS_INCOMPLETE`. Không sửa report cũ để suy lỗi `STAT_UNAVAILABLE` là một departure. Hai qualification trước tại source71a1395 giữ NOT_ACCEPTED.

Receipt campaign có thể review riêng tối đa256 departure đã được helper phân loại rõ (tối đa64/mẫu). Điều kiện: toàn bộ role census/PID join/PSS và cgroup ancestors vẫn đủ, host CPU/memory totals đã quan sát, departure không trùng PID thuộc role đã join; không có omission khác. Không gán các PID đã mất cho background hoặc nhận memory/CPU của chúng bằng0. Memory background vẫn partial, global counters/cgroup totals giữ nguồn thực. STAT/STATUS_UNAVAILABLE, lỗi quyền, PID reuse, role gap hoặc host totals thiếu tiếp tục bị từ chối.

Khi có departure, `review.hostDepartureReview` phải bind chính xác `captureSha256`, `count`, `affectedSamples`, `recordsSha256` (SHA-256 canonical JSON của từng `{sample,pid,reason}`), `attribution=UNCLASSIFIED_DEPARTURES_NOT_ZERO_MEMORY`, `hostTotalsAndRoleCgroupsReviewed=true`. Các trường này là review của người vận hành, không được collector tự điền thành NFR PASS. Report output giữ `qualificationOmissionsPreserved` và số departure đã review. Nếu không có review riêng đúng hash thì campaign không được khởi động.

## Memory của generator và nguồn workload

RAM probe không HTTP tại Mac:100VU với fixture993,751bytes, JSON riêng mỗiVU, peak knownPSS824,156,160bytes (cap1.5GiB, khôngOOM). Không coi đây là load API hoặc NFR PASS. Generator512MiB trước đó không đủ cho baseline này.

`workload.js` mới dùng SharedArray trong init để parse accounts một lần; setup vẫn login đúng từng identity/kiểm expiry/preflight, chỉ trả tokens thay vì toàn bộ course/accounts. Default đọc account của đúngVU và token cùng index. Requests, headers, roles/course rotation, watch counters/retry,3s pacing,390s/60–360s và thresholds giữ nguyên. [k6 SharedArray](https://grafana.com/docs/k6/latest/javascript-api/k6-data/sharedarray/) giải thích mô hình bộ nhớ; không trả SharedArray qua setup.

Fixture reference `tests/sprint7/load/fixtures/workload-before-shared-array.js.txt` bind SHA2568be9f1ab… của nguồn14248550. Controls thực thi cả hai module trong transport giả, đối chiếu mọi option/auth/preflight và flow student/instructor ở100/1000VU, toàn bộ token subjects, rotation, bounds/negative/steady pacing. Đây là unit controls, không thay k6 native/campaign. Native capacity probes chia sẻ fixture kèm setup tokens giả có nguồn riêng; cả6 campaign phải dùng cùng script/wrapper hashes mới và generator envelope đã qualification lại. Application SUT vẫn14248550; không gán tooling/workloadSHA cho application.

Native capacity probes tiếp theo (không HTTP/DB): SharedArray + setup tokens giả1024bytes/token,100VU peakPSS86,896,640bytes;1000VU peakPSS1,815,375,872bytes. Mỗi probe20s, cap2CPU/4GiB, exit0/khôngOOM. Khác CPU/cap so probe unshared nên không coi là A/B sản phẩm hoặc NFR; số đo dùng để chọn generator2CPU/4GiB và qualification lại. RAM cap512MiB cũ không được gán cho campaign mới. Source/script hashes, actual images và kết quả probes giữ riêng; không công bố fixture credential/hash cấu hình private.

## Clock và độ dày output

Wrapper ghi `s7_scenario_start_epoch_ms` từ `exec.scenario.startTime`, một lần/VU. Operator dùng **giá trị clock thật đó** để căn warmup/steady/cooldown, không suy từ lúc setup kết thúc hoặc tốc độ copy setup data. Marker setup chỉ là tiến độ. Native JSON stream có nhiều metric/HTTP nên VU reader dùng tail bounded8MiB (pool64KiB); control flood>1MiB bảo đảm một VU point còn fresh không biến mất vì tail quá ngắn. Freshness5giây, input permissions và omission khi không có point vẫn giữ nguyên. Cả module/wrapper/source hashes phải cùng freeze cho6run.

Live append streams use an initial-EOF bounded snapshot, reject truncation, and skip incomplete per-line UTF-8. Each stream freshness clock is taken after its own read/parsing; future points still fail and the 5-second freshness threshold is unchanged. The first actual 100-VU run exposed append-overread and pre-read-clock defects; its raw evidence and NOT_ACCEPTED status are preserved.
