# NFR-01 login: CPU controls and worker comparison — 01/12/2026

Refs #49; coordinated separately from #46. **NFR-01 login remains NOT_ACCEPTED/FAIL.** No password cost reduction, authentication caching/coalescing, validation bypass, endpoint exclusion or latency/deadline relaxation was introduced.

## Observed outcome

| Diagnostic | SUT | libuv workers | HTTP 200 | Errors/deadlines | P95, including error samples | Under 500 ms | Gate |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Instrumented baseline | 8 CPU / 768 MiB | 4 | 480/500 | 20/500 | 29,688.60 ms | 4/500 | FAIL |
| Instrumented tuning | Same 8 CPU / 768 MiB | 8 | 500/500 | 0/500 | 20,045.71 ms | 2/500 | FAIL |
| Uninstrumented confirmation | 8 CPU / 768 MiB | 8 | 500/500 | 0/500 | 20,303.42 ms | 7/500 | FAIL |

Both comparison arms used 500 different student identities and exactly 500 bcrypt verification calls/500 JWT pairs. The first arm completed 20 requests' server work after their 30-second client deadlines; these remain errors. Its tail is deadline-censored. No errors were removed from percentiles. All three waves had wirePeak 500 and positive overlap at 500; see `analysis.json` for exact counters, generator event-loop delay and wave windows.

The single instrumented pair observed a **32.48% P95 reduction** with 8 workers. This is an experiment on this host, not a statistically replicated performance claim or proof of acceptance. The separate uninstrumented run confirms the order of magnitude without the bcrypt/SQL/JWT preload; it also omitted the extra DB monitor/docker-stats sampler and restarted the test DB, so it is not a controlled measurement of observer overhead or another paired replicate. Three runs are not the three replicas of the official campaign.

## CPU diagnosis

- Checked all 500 actual stored password hashes: every hash has bcrypt cost 12. This historical synthetic fixture has one shared stored hash; no coalescing/cache was used, and the two instrumented runs each made 500 independent compares. No stored hash or password is published.
- Sixteen sequential password-service controls used a mean **228.92 ms process CPU/check**, median 227.08 ms wall time. A wrong password and an input exceeding 72 UTF-8 bytes were rejected.
- Observed libuv workers accounted for **98.57% /98.85% of thread CPU-tick deltas** in the 4/8 worker arms. Native bcrypt completion timing includes queue wait: P95≈29.51s /19.81s. No native symbol/stack profiler was collected; the isolated bcrypt controls and per-thread attribution support the CPU/hash diagnosis together.
- DB query timing (503 calls including 3 startup queries) had P95≈104.63ms /140.55ms; JWT-pair issue time had P95≈0.98ms /1.57ms. Pool settings stay max 5/connect 20 s/idle 10 s. More DB connections are not supported as the primary remedy by these observations.
- SUT CPU consumed approximately 126.21 / 153.71 CPU-seconds including observation/start/drain. Eight workers reduced elapsed queueing but increased aggregate CPU consumption on this host; do not assume linear scaling or identical logical cores.

For scale only, 475 checks at 228.92 ms CPU each would require approximately 108.74 CPU-seconds. Even perfect division over 8 equivalent cores gives approximately 13.59 s, before HTTP/DB/JWT overhead. Reaching 500 ms with that measured per-check cost would imply approximately 217.5 such CPU equivalents. This is illustrative arithmetic from 16 sequential observations, **not a hardware sizing recommendation, a measured lower bound for every platform, or authorization to provision infrastructure**. It explains why ordinary pool/index/worker changes have not demonstrated this SLA on the current Mac envelope.

## Source, fixture and environment

- **Actual application:** clean checkout `94b3f4127e9e34a51236275013eb861c8b98e12f` from #176, still unmerged when measured. Runtime SHA-256 `86e96eb02d1e4bbbbf54fea9ccededef8c9da60f589ad98d68f3961bf63835d7`; original NFR tooling SHA-256 `5262f96833fa355cdd46896fbc57e776bce3c7ed4e138ff22444f42d4ae3c3bb`. Full runtime/tooling file lists are in each HTTP report. This is not a run of the later report commit or floating main.
- **New diagnostic tools:** commit `56525db` (full SHA in `operator.json`); observer/wave/micro source bytes are separate from the clean application checkout. Operators have their own SHA-256 records. Their executed source is retained as `operator-executed.py`; the failed earlier readiness attempt used a prior operator and is classified separately.
- Docker Linux/arm64 Engine 29.2.0, 8 logical CPUs, approximately 7.65 GiB visible memory; Node 22.23.5, PostgreSQL 14.24. Fixed measurement image ID `sha256:9a576b3272d19527ab4e7d644660e0da6ba630e2acb36ecd552e45d1b4989360`.
- SUT actual cgroup `cpu.max=800000 100000`, effective cpuset 0–7, memory 805306368 bytes; generator 2 CPU/768 MiB, DB 2 CPU/1536 MiB. Background stacks were observed and retained, never stopped. Limits do not prove reserved/exclusive CPU or official environment qualification. The confirmation's sanitized topology records its configured limits; the two instrumented arms also record direct cgroup observations.
- Reused exactly the frozen read-only `s7_tu_nfr01_q_auth4_qual` fixture; seed `s8-nfr01-v1`, clock `2026-11-25T00:00:00.000Z`, logical fingerprint `4e4b2cd731680a2045e0fce819102bff9952b5e9a50839a259a28e15743aed81`. **All six before/after snapshots match all-column hashes for16 tables plus grants/roles across all three runs.** Unlike the historical fresh2 CPU/4 CPU fixtures, these runs preserve the exact stored hash bytes across arms. No consumed marker was deleted or copied to rearm a campaign.
- Both requests and authentication results are real. No token/password response bodies are written; JWT correctness remains covered by tests and HTTP shape/identity checks. No target/demo/Neon data was used or reset. The dedicated test DB was returned to stopped state; the Mac demo services remained healthy.

## Validation and attempt history

Local security/observer controls: **9/9 PASS**, using precommit working-tree bytes subsequently committed as 56525db. Tests verify exact cost 12, wrong/overlong password rejection, JWT subject/role/freshness, callback compatibility, private permissions, no secret output and overwrite/path refusal. These are controls, not a new backend regression/coverage run. CI at the final PR head is recorded separately once available.

Attempt 0 stopped because the operator expected Docker `Health.Status` on the historical test container, which has no Healthcheck. **Zero HTTP runs** occurred. The operator was corrected to use `pg_isready`, and the dedicated DB was returned to stopped state. `setup-failure.json` keeps the distinction; this setup failure is not a product result. The following instrumented pair and separate confirmation completed with their own folders/raw samples.

## Action for Quân/Tú

1. Peer the source/hash, frozen fixture, 500 concurrency proof, cgroup/background observations and CPU/DB/JWT attribution. Preserve all FAIL results and the unchanged acceptance threshold.
2. Treat `UV_THREADPOOL_SIZE=8`, set **before Node starts**, as a candidate setting only on an 8 CPU-or-better environment after actual qualification. Do not set it globally or deploy it to the Mac from this evidence alone; do not assume it helps a 2/4 CPU limit.
3. On Tú's qualified host, run the same cost/control probe and a small qualification with the agreed envelope/source before attempting a larger login campaign. Send actual CPU cost/capacity evidence for peer; Docker's declared 12 logical CPUs alone cannot establish 500 ms compliance. Quân/Tú must identify materially sufficient approved capacity or an independently validated optimization preserving all 500 password checks. No new cloud/service cost is authorized here.
4. Keep the official 19 profiles × 3 replicas / 20 measured waves and #46's separate 100/1,000 VU campaign behind their own source/environment gates. These diagnostic JSONs do not change 57-report coverage or turn 4 historical read reports into full NFR acceptance.

Commands and privacy constraints: [diagnostic tooling README](../../../tests/sprint8/nfr01/diagnostics/README.md). `SHA256SUMS.json` covers the published evidence. `analysis.json`, individual report/samples/profile/pool snapshots and sanitized topology provide the numbers behind this report. Credentials/config/fixture/password/hash/token bodies and private generator logs are excluded.
