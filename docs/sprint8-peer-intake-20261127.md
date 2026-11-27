# Tiếp nhận Tú/Tài sau merge #172 — 27/11/2026

Refs #46 #49 #50 #51. Đây là review hồ sơ và trạng thái GitHub; không chạy load, restore, migration hoặc gửi tin nhắn nhóm.

## Nguồn đã xác minh

- #172 đã merge; main `7d67f35ebb909b28de36bac568e6e3e094ba7158`, parent merge gồm head đã review `34abe8833899b41adcdc4374d8e50ff270864cb7`. Review Tú [6083222003](https://github.com/edutrack-lms/edutrack-lms/pull/172#pullrequestreview-6083222003) và CI cũ giữ nguồn head; không nhận thành lượt push-main mới.
- Lần intake này GitHub chưa có PR mở và chưa có comment mới trên #46/#49/#50/#51 cung cấp host/qualification hoặc pipeline mới. Tin nhắn nhóm bên ngoài GitHub không được connector này quan sát; chỉ dùng nội dung Quân đã cung cấp.
- ZIP Tú gửi: `Tu_DB_Load_Handoff_20261127_v2.zip`, 30.760 bytes, SHA-256 `ad8e80c2ab2a26b3f2e240c832b7373e216e0446101abb8dc9cb1cb4dee7a163`. Manifest 10/10 entries đúng size/hash. Năm bản nguồn lịch sử khớp nguyên bytes với repo tại `b521e7f676bf465a30ca0bcf47df2c0992fd1701`.

## Kết luận peer phần hiện có

| Hạng mục | Nhận được / đối chiếu | Kết luận |
| --- | --- | --- |
| #50 checklist | Target/release/version; owner/runtime/snapshot/backup roles; effective grants/PUBLIC/membership/NOINHERIT/quyền cột; bảo vệ dump/config/hash; restore DB mới; data/catalog/ACL/app smoke; RPO/RTO và recovery owner/gate | Phần chuẩn bị đủ nội dung để tiếp tục review theo target; không phải nghiệm thu execution |
| Drill 09/11 | README/guards/report lịch sử khớp repo, source app `adacf731a6e9a1c0638415d0905e7d710a761d1c`; không sửa nguồn/ngày | Reuse đúng phạm vi synthetic local; không phải restore mới hoặc bằng chứng RPO/RTO target |
| 11 unit controls checker | verification.json của Tú ghi historical snapshot, không mở DB | Ghi nhận nguồn Tú báo; không có log 11 controls mới trong ZIP, không gọi đây là regression main hoặc integration mới |
| Smoke 10 VU, 59/59, 69 HTTP, 0 lỗi tại b521e7f | Quân cung cấp tin nhắn của Tú; ZIP không có summary/raw/launch trace/monitor mới của lượt này | Chờ artifact gắn exact SHA/hash/time/host để peer; không suy nguồn từ các con số, không yêu cầu rerun khi evidence còn đủ |
| #46 host candidate | Máy cá nhân Tú có Docker, chưa có thông số/khả năng quan sát đã xác minh | HOST_PREFLIGHT_PENDING; qualification và sáu campaign run vẫn NOT_RUN theo bàn giao |
| #51 pipeline/runbook | Chưa có PR mở hoặc artifact mới trong gói được nhận | Chưa có đầu ra để review; không tự ghi pipeline/deploy đã xong |

## Phiếu nhận preflight #46

Quân đã gửi nhóm nguồn campaign Sprint 7: `b521e7f676bf465a30ca0bcf47df2c0992fd1701`. Main sau #172 khác runtime; không dùng tên `main` trôi nổi hoặc nâng nguồn campaign theo main mới. Nếu nhóm đổi SHA trước campaign, cần freeze lại và qualification phù hợp trước sáu run.

Tú gửi alias host và evidence đã lọc secret, không cần gửi quyền truy cập/credential trong nhóm:

| Phần cần nhận | Tiêu chí review |
| --- | --- |
| OS/topology/namespace | Linux nơi SUT/generator/DB/collector được quan sát đúng; Docker engine Linux đơn lẻ chưa chứng minh Node SUT/collector trên Windows/macOS cùng phạm vi `/proc` |
| CPU/RAM/limits/background | Quota/cpuset/cgroup ancestors/memory/swap/FD và giới hạn thực thi; không gán 2CPU/8GiB lịch sử cho host mới; declaration HostConfig không thay actual enforced limits |
| Versions và provenance | Node22, PG14, k6/version/image digest, lock hashes; trusted Go/compiler và helper hash, Python/tooling; source/runtime sạch và launch trace |
| Role identities | Generator/SUT/DB PID/start/container IDs/namespace; PostgreSQL workers/PSS và background; PID/config alias không đủ chứng minh role thực |
| Monitoring | Span/gaps so với lifetime/boundaries, VU/pool points mới, observer overhead; missing samples là unknown, không thay bằng 0 |
| Reset/baseline | Fresh schema/fixture, seed/asOf/fingerprint/default fields/index/pool cùng profile; before/after inventory/invariants; cờ baselineClean/monitoringValid chỉ đặt sau peer |
| Qualification | Lượt nhỏ theo plan, source/hash/result/raw/monitor đầy đủ; reviewer nhận evidence trước ba cặp 100→1.000 VU |

Không chạy lại 10 VU cũ chỉ để đổi ngày. Qualification trên host ứng viên khi có preflight là lượt xác minh môi trường mới, không dùng smoke ở host/source khác thay bằng chứng. Workload #46 giữ 60s warmup/300s steady/30s cooldown, think-time3s, comparator hiện hữu; NFR-05 vẫn NOT_EVALUATED tới khi đủ sáu valid run và peer.

## Phiếu review chuẩn bị #51 của Tài

Tài có thể đưa thiết kế lên PR trước khi có target: build/test → artifact/image digest gắn SHA → deploy gate → health/smoke → rollback/recovery. Review cần thấy:

1. Trigger/branch/environment policy, nguồn artifact và checksum/digest; phân biệt PR CI hiện hữu với deployment pipeline mới.
2. Chỉ kê tên biến cấu hình; secret qua kênh private, không log/config credential trong Git. Runtime/migration/operator tách theo policy #50.
3. Target/version/persistence/backups và owner là inputs PENDING nếu chưa được chọn; không tạo dịch vụ hoặc deploy thật chỉ từ template.
4. Preflight trước migration/deploy, gate dừng, health/smoke 11 AC/3 E2E theo phạm vi; không coi health xanh là mọi AC PASS.
5. Rollback artifact theo digest, recovery decision và trách nhiệm Tú/Tài/Quân; không tự restore đè DB hoặc DROP data để lùi app.
6. Test Report có nguồn SHA, expected/actual/evidence và các mục Pending; không đổi evidence lịch sử thành lượt deploy/restore/load mới.

Khi có đầu ra mới, chỉ review delta liên quan; không yêu cầu làm lại UI/official API-DB đã được nhận. #46/#49/#50/#51 giữ mở đúng gate riêng. [Phương án API-01 có thể peer ngay](sprint8-api01-contract-proposal-20261127.md).
