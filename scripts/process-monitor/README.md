# Shared-host process qualification

Read-only Linux `/proc` telemetry for a **small qualification**, before the
separately reviewed Sprint 7 load campaign. This does not start a workload,
seed/reset a database, change Docker/cgroups, or certify NFR-05. Production and
shared Neon targets are outside this tool's scope.

`probe.go` captures a root process and all visible descendants, or a host process
census. It reads stat/status/smaps_rollup/cgroup metadata; it never reads process
environment, command arguments or memory contents. Running the same static
binary as `postgres` inside the test DB namespace makes worker PSS observable
without granting the host user extra permissions.

`monitor.py` captures the generator, SUT and DB trees, a host census, visible
cgroup ancestors, fresh k6 VU points and pool samples. It joins namespace roots
to host processes by comm/start ticks/NSpid and checks every observed worker,
container ID/start time and SUT PID/start ticks. Ambiguous joins, changed process
sets, unavailable PSS, stale points and counter regressions remain omissions.
No successful capture automatically permits a full campaign.

## Build and controls

Use a trusted local Go toolchain, Python 3.10+ and local Docker CLI. No external
Go/Python packages are required. Keep the output binary and cache outside Git.
For the recorded run, Go 1.27.4's official archive SHA-256 is in the dated report.

```bash
CGO_ENABLED=0 GO111MODULE=off go test -v ./scripts/process-monitor
CGO_ENABLED=0 GO111MODULE=off go build -trimpath -o "$PRIVATE_DIR/tu-proc-probe" ./scripts/process-monitor
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/process-monitor -p 'test_*.py' -v
```

`PRIVATE_DIR` must be an absolute, owner-only `0700` directory outside the repo.
Configuration and k6/pool inputs must be owned regular `0600` files; symlinks are
refused. Existing output files are never overwritten. Keep raw k6 exports
private because fixture credentials or tokens can appear in other export fields.

Only copy the newly built metadata helper into a scoped test DB's `/tmp`, as
`/tmp/tu-proc-probe-<unique-suffix>`, and make that **helper file alone** readable
and executable. Verify its SHA-256 as `postgres`. Mount the same binary read-only
as `/tu-proc-probe` in the scoped k6 container. Leave source, secrets and existing
data permissions unchanged. The monitored DB and generator names must match
`edutrack-s7-*`; both must already be running.

## Private configuration

Create a new private JSON file with these fields (replace placeholders with the
actual, verified values; do not copy a PID from an old run):

```json
{
  "version": 1,
  "purpose": "qualification",
  "durationSeconds": 20,
  "intervalMs": 2000,
  "binaryPath": "/absolute/private/tu-proc-probe",
  "binarySha256": "SHA256_OF_THAT_BINARY",
  "sutPid": 123,
  "sutStartTicks": 123456,
  "db": {
    "container": "edutrack-s7-example-db",
    "probePath": "/tmp/tu-proc-probe-unique-suffix",
    "containerId": "FULL_CONTAINER_ID",
    "startedAt": "EXACT_DOCKER_STARTED_AT"
  },
  "generator": {
    "container": "edutrack-s7-example-generator",
    "probePath": "/tu-proc-probe",
    "containerId": "FULL_CONTAINER_ID",
    "startedAt": "EXACT_DOCKER_STARTED_AT"
  },
  "k6JsonFile": "/absolute/private/k6.jsonl",
  "poolSampleFile": "/absolute/private/pool.jsonl"
}
```

Run while the bounded generator and SUT are alive:

```bash
python3 scripts/process-monitor/monitor.py "$PRIVATE_CONFIG" "$NEW_PRIVATE_OUTPUT"
```

The monitor explicitly uses the local Unix Docker socket and clears only Docker
endpoint/TLS selectors in its subprocess environment. It preserves proxy and
Docker configuration. It never uses full Docker inspect output or reads container
environment. Duration is capped at 30 seconds; individual subprocesses time out
after five seconds. Actual capture spans/gaps, rather than an assumed cadence,
are recorded. Failed captures preserve already collected private samples.

## Interpretation

- CPU is cumulative USER_HZ ticks for the process group (including threads).
  Whole-tree lifetime counters include waited children to retain reaped-worker
  CPU. Intervals require the same root PID/start instance. Non-atomic reads and
  births/exits between samples remain a limitation; no sampler proves coverage
  of every transient process. Do not add the host census's waited-child counters
  to role CPU, or treat a background cumulative sum as a continuous interval.
- RSS sums can count shared PostgreSQL pages repeatedly. PSS attributes shared
  pages proportionally; it is not private/exclusive RAM. Missing PSS is unknown,
  never zero. The report includes coverage for each tree and for background.
- Host cgroup memory includes background/kernel/cache. It is not DB memory.
  Host and per-process measurements are different views, not additive totals.
  Background includes monitoring overhead. No host-minus-role residual is used.
- CPU/memory minima are **upper bounds over visible ancestors**, not guaranteed
  free resources. Ancestors outside the cgroup namespace are unobservable.
  A rootless Docker driver of `none` does not enforce HostConfig declarations.
  Do not call a declared DB 2 GiB limit an observed DB limit.
- Pool depth is instantaneous and is not connection-wait latency. k6 VU and pool
  points must be at most five seconds old. Monitoring a 20-second window does not
  establish coverage of the entire 30-second qualification or a future campaign.
- `CAPTURED_PEER_REVIEW_REQUIRED` and `omissions: []` describe capture only. They
  do not mean performance acceptance, resource reservation or permission to run
  three baseline/load pairs. Review raw spans, role identities, cgroup scope,
  source hashes and the declared seed/asOf/profile first.
