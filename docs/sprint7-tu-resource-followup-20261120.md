# Tú — bổ sung đường đo tài nguyên sau PR #164

Refs #45, #46, #47, #48. #50/#51 giữ gate rollout riêng.

## Kết quả và giới hạn

PR #164 đã merge tại `640cb76f1c677379838b7bdbb9c8644de87d737f`. Review delta #162 tại `e2e483f` đã được Tú Approve; không mở lại finding đã xử lý hoặc sửa proof D2/E2.

Gói này bổ sung **collector tài nguyên chỉ đọc** để chuẩn bị đáp ứng review của Quân: process tree đầy đủ từng role, cgroup v2 cấp cha, declared/effective, host/background, PID/start identity và timing. Không sửa application, SQL, pool, index, workload, comparator hoặc expected của Linh. Không chỉnh daemon, thêm migration007 hoặc thao tác Neon.

**Chưa qualification lại trên host cũ.** Session mới không có Docker/socket, PostgreSQL, k6, hoặc cây cgroup gắn tại `/sys/fs/cgroup`. Ba role chưa được cấu hình vì không có tiến trình chạy đúng vai trò. Không thay bằng PID collector hoặc tiến trình giả. Lượt kiểm prerequisite 2 giây/3 samples ghi `BLOCKED_RESOURCE_EVIDENCE_INCOMPLETE`; đây không phải lượt tải và không thay blocker `BLOCKED_RESOURCE_ENVELOPE_MISMATCH` lịch sử của #164.

Source nền được lấy qua kết nối GitHub cá nhân `vantu242006-wq`, xác minh đúng149 Git blob hashes và nhập nguyên commit upstream ký sẵn `640cb76` vào sparse checkout. Đây không phải tạo commit mới. Git CLI chưa có đăng nhập để clone/push; kết nối GitHub đọc repo đã xác minh đúng tài khoản. Mọi commit và push cần Tú duyệt riêng trước khi thực hiện.

## Dùng trên host kiểm tải thật

1. Giữ nguyên nguồn workload/seed/asOf/fingerprint/config đã được chốt. Xác minh generator/SUT/DB cùng host; chọn PID gốc thực của từng cây (DB phải là postmaster chứa workers). Không chỉ định PID một connection worker. Với container, dùng đúng tên test đã có; công cụ không tự start/stop/pull/build.
2. Tạo thư mục private0700 ngoài repo, CONFIG mới0600. Ví dụ dưới đây là **mẫu**, phải thay PID bằng tiến trình thực đang giữ đúng role; không dùng nguyên các số mẫu.

```json
{
  "runId": "tu-shared-host-qualification-001",
  "durationSeconds": 30,
  "intervalMs": 1000,
  "expectedEnvelope": {"cpuCores": 2, "memoryBytes": 8589934592},
  "participants": {
    "generator": {"kind": "pid", "pid": 12345},
    "sut": {"kind": "pid", "pid": 12346},
    "db": {"kind": "docker", "container": "edutrack-s7-test-db"}
  }
}
```

Run ID thật chỉ dùng chữ thường, số, gạch ngang/gạch dưới, tối đa64 ký tự. Không thêm credential vào config này.

3. Chạy cùng cửa sổ qualification nhỏ với collector PG/VU/pool hiện có:

```sh
node scripts/sprint7-resource-tree.cjs /absolute/private/resource-config.json /absolute/private/resource-NEW.json
```

Công cụ chỉ đọc `/proc`, cgroup và Docker inspect allowlist, ghi output mới0600. Nó không kết nối DB. Tiếp tục dùng `scripts/sprint7-load-evidence.cjs monitor` để thu PG, VU từ k6 JSON thật và pool JSONL từ chính SUT. Dùng cùng runId và giữ toàn bộ timestamp UTC; không dùng file cũ/stale hoặc chạy collector trên máy khác rồi ghép số liệu.

4. Giữ trace launch, PID/container ID/start time, host alias/topology, source SHA và hashes, snapshot trước/sau và invariants. PID start UTC có thể đối chiếu từ `bootTimeUnixSeconds + startTimeTicks / userHz`; đây là thời điểm theo uptime/kernel, cần xem biến động clock/suspend. CPU cần delta **từng PID có cùng startTimeTicks**, không trừ tổng cây khi thành viên thay đổi. Worker exit giữa hai samples có thể làm mất counters; ghi thiếu nếu cần độ phủ chặt hơn.
5. Quân/Tú review role coverage, quota2CPU/8GiB thực, ancestor/namespace và gap đo. Collector **không phát monitoringValid/fixtureResetVerified** và không tự ký qualification. Nếu thiếu quyền `/proc`, cgroup hoặc không chứng minh được role/envelope thì giữ BLOCKED, bàn giao phần thiếu. Không mở quyền daemon hoặc sửa limits chung để che blocker.
6. Sau khi qualification được peer chấp nhận mới chạy3cặp100/1.000VU với kế hoạch cũ390s, steady300s và các ngưỡng giữ nguyên. Tạo fixture sạch mới từng run; companion hỗ trợ monitor tối đa600s. Sáu run chưa được thực hiện trong gói này.

## Đọc đúng số liệu

| Nguồn | Ý nghĩa | Giới hạn |
| --- | --- | --- |
| Docker `declaredLimits` | Cấu hình Memory/NanoCpus/Quota/Period đã khai báo | Không chứng minh enforcement; không gọi DB2GiB là effective |
| `cgroups[].ancestors` | cpu.max, memory.max, cpuset, counters các cấp nhìn thấy | Cgroup namespace có thể giấu cấp ngoài; cần operator xác nhận |
| `commonEnvelope` | Trần nhìn thấy ở ancestor chung các role | Quota là ceiling, không phải tài nguyên dành riêng; khác expected giữ blocker |
| `members` | PID/PPID/start ticks, user/system ticks, RSS, PSS nếu đọc được | Cây tại thời điểm sample; short-lived/reparented processes có thể bị bỏ lỡ |
| `rssSumBytes` | Tổng RSS của các thành viên đọc được | Double-count shared pages, đặc biệt PostgreSQL; không phải RAM riêng DB |
| `pssSumBytes` | Tổng PSS nếu tất cả thành viên đọc được | Phân bổ shared pages theo tỷ lệ; không phải giới hạn RAM |
| `host`/`background` | Host CPU/memory và process ngoài các role nhìn thấy | Không gán host RAM thành DB RAM; RSS nền cũng double-count và ghi số PID thiếu |
| `maxObservedGapMs`/`sampleDurationMs` | Nhịp và thời gian đo thực | interval1000ms không bảo đảm1Hz; inspect/proc có overhead |

Nếu container init PID không liên kết được cgroup chứa đúng container ID, hoặc container thay đổi khi sample, dữ liệu role được giữ INCOMPLETE. Nếu hai cây chồng PID, không cộng thành hai role độc lập. Mount cgroup v1 hoặc mount v2 root không đầy đủ giữ UNAVAILABLE. Công cụ cố ý không suy đoán enforcement từ Docker stats.

## Kiểm thử và evidence

- `node --test tests/sprint7/load/resource-tree.test.cjs tests/sprint7/load/evidence.test.cjs tests/sprint7/load/compare.test.cjs tests/sprint7/load/dataset.test.cjs`:30/30 tests đạt trên mã cuối; có11 tests mới cho resource companion. Output và exit code nằm trong `tests.txt`.
- Test mới bao gồm PostgreSQL-style worker tree, ancestor quota/cpuset, PID reuse, overlap giữa roles, container namespace/restart, private file/overwrite và smoke cây tiến trình con thật. Smoke này không phải SUT/DB/generator hoặc tải.
- Public evidence chỉ công bố excerpt prerequisite đã lọc, test output và manifest nguồn. Raw `/proc` report giữ private. Xem [evidence](evidence/sprint7-tu-resource-followup-20261120/README.md).
- Không có official S7-A/B/C/D API/DB/UI passes, sáu full load runs, NFR-05 PASS hay rollout trong gói này. Chưa đóng issue nghiệm thu.

## Phần còn phụ thuộc nhóm

| Việc | Điều kiện còn thiếu | Người phối hợp |
| --- | --- | --- |
| #46 | Host kiểm tải thật, đúng role/namespace, quota/ancestor hiệu lực, qualification được review | Tú + Quân |
| #47/#48 và #163 | Raw rows/FK/clock/mapping/completion D được xác nhận, patch timestamp được Linh duyệt; mới chạy official DB/API/UI theo từng gói | Linh cung cấp/duyệt; Quân adapter/API; Tú DB; An UI |
| #50/#51 | Target DB/release, owner/runtime/operator, backup/restore/RPO/RTO và cửa sổ/phạm vi rollout được chỉ định | Tú + owner + Quân |

Mẫu cập nhật nhóm (chỉ là bản nháp, chưa gửi):

> @Quân mình đã tiếp tục phần #46 sau #164: bổ sung collector cây tiến trình đầy đủ generator/SUT/DB và ancestor cgroup, tách declared/effective; có PID/start identity, host/background, RSS/PSS và timing/gaps. Đã kiểm thử các ca thiếu worker/PID reuse/overlap/container restart. Session mới chưa có stack/host tải cũ nên lượt prerequisite vẫn BLOCKED, chưa có qualification mới hay3cặp100/1.000VU. Review delta #162 mình đã Approve, không cần làm lại. Mình giữ gate official expected theo Linh và rollout #50/#51 riêng; cần chạy companion cùng PG/VU/pool trên đúng host để Quân/Tú review trước campaign.
