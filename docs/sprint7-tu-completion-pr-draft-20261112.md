# Nội dung PR đã chuẩn bị, chưa tạo PR

Title: `[Tú][Sprint 7] Hoàn thiện SEC local và bộ thu evidence tải`

Base: `main`. Head: `chore/tu-s7-sec-acceptance-20261112`. Chưa commit/push code mới tại lúc soạn; head mới và link CI phải lấy từ GitHub sau các bước được chủ nhánh duyệt, không dùng CI cũ để nhận code mới đạt.

---

Refs #45, #46, #47, #50.

Bổ sung bằng chứng còn thiếu sau #157: kiểm body isolation của bốn GET Analytics/Risk qua hai chủ course/cohort, kiểm CORS bằng browser local và công cụ thu snapshot/monitoring gắn từng lượt tải. Report SEC và inventory raw tải được bàn giao cùng evidence nguồn; giữ nguyên nguồn Backend0304f48/runner298620c của126 probes lịch sử.

- SEC03: exactcourse/content/cohort assertions, owner/admin luân phiên trên cùng kết nối và negative controls bắt body bị trộn course.
- SEC07: Chromium thực kiểm origin đúng/sai, Authorization preflight/GET và harness control; privateconfig/loopback/outputwx guards.
- #46: READONLY16table inventory, seeded-field comparison/invariants/index; actual role CPU/RAM/PG/VU/pool-depth sampling, missing/stale/identity changes; smoke10VU riêng và SUT launcher/sampler có source/PID linkage. Không đổi official workload390s hoặc comparator thresholds.
- Chỉ test/tooling/tài liệu; không thay application/migration/schema production.

Validation local tại working tree chưa commit, checkout eedaa0f; runtime product/frontend bytes khớp main59a203c:

- Backend354/354,0fail/skip,94.53% line coverage.
- Targeted guard/harness/tooling76/76,0fail/skip; có overlap với Backend.
- SEC03:6 tests/32GET/1TCP connection;24success/8foreign403;4negativecontrols.
- Browser CORS:12checks+1control đạt.
- Final k6 smoke10VU×1iteration:69requests,59/59checks,0%HTTPfailure; before/after invariants0;9watchrows mới, mutation chỉ progress/watch.

Full report và evidence: `docs/sprint7-tu-independent-completion-20261112.md`. Lệnh và giới hạn collector: `docs/sprint7-load-evidence-guide.md`.

Nghiệm thu vẫn pending peer review/domain target, expected S7 độc lập và điều tra/đo NFR-05. Raw sáu run cũ chưa được tiếp nhận đủ. Smoke không thay load100/1000; monitoring omissions/timing gaps được giữ rõ. #50 ROLLOUT_PENDING; không migration007/Neon. Giữ Refs, chưa Closes issue.
