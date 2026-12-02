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
environment. Qualification captures are capped at 30 seconds; campaign captures
are capped at 600 seconds. Individual subprocesses time out after five seconds.
Actual capture spans/gaps, rather than an assumed cadence,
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

## Campaign telemetry follow-up

After peer qualification, `purpose: "campaign"` permits an explicitly bounded
1–600 second capture; `purpose: "qualification"` remains capped at 30 seconds.
The report records its measurement purpose and a distinct campaign-capture kind.
It still never starts a load, sets monitoringValid/fixtureResetVerified, or grants
performance acceptance. All private-file, role identity, local Docker and binary
hash checks remain active.

Plan the capture window against the actual generator lifetime: start monitoring
while all roles are alive and cover the steady window with surrounding samples.
Keep setup/warmup/cooldown boundaries and any missing coverage explicit. A stopped
or replaced role still fails capture and preserves collected samples; do not
weaken identity checks to extend a report after the target has stopped.

Changing mode alone does not qualify a 390-second run. Prove coverage, sampling
gaps, stable bindings, fresh VU/pool points and a clean reset on the actual host.

## Proposed multi-container cgroup-v2 qualification layout

The default `legacy-shared-membership` layout retains the exact-equality guard.
An explicit `layout: "per-role-cgroup-v1"` opts into a separate, qualification-only
proof. It does not permit campaign mode and does not remove existing omissions.
Keep the application candidate clean and pin diagnostic tooling independently.

In this proposed layout **all three roles are containers in the same local Docker
Engine context**: `postgres`, `k6`, and `node` must be their respective PID 1.
The collector must see the Docker Engine host PID namespace and the full cgroup2
mount root, with a working local Unix Docker socket. Running it directly in the
separate Ubuntu namespace observed on 1 December does not meet this layout.
Host PID access, socket access and PSS permissions require target-owner review;
do not use `--privileged`, grant broad process-memory access, or disable isolation
on existing containers as a shortcut. Missing access remains an error/omission.

Keep the existing config fields except native `sutPid`/`sutStartTicks`. Add a
`sut` container section with the same id/start fields as `generator` and
`probePath: "/tu-proc-probe"`. All role names must match `edutrack-s7-*`.
The same newly built Go metadata helper must be available in each role; hash it
as `postgres` in DB and as the actual exec user in the other two containers.
The monitor verifies all three helper hashes before creating the output.

Add `topology` containing the actual collector `collectorBootId`,
`collectorPidNamespace`, `collectorCgroupNamespace`, plus `memberships` for `db`,
`generator`, `sut`: canonical `0::/absolute/host/cgroup/path` values obtained from
a reviewed preflight. Every role leaf must contain its full pinned Docker ID;
leaves must be disjoint. Do not infer these paths from the tag or PID number.
Do not copy namespace IDs or paths from another attempt or the test fixtures.

For every sample, PID/start/NSpid joins must still be complete and unambiguous.
Docker host PID must agree with the joined root; role snapshots must share the
collector boot ID. Root process instances and container id/image/start/PID stay
stable. Each worker's host membership must be the pinned role leaf or a child;
the worker must also appear in that group's observed `cgroup.procs`.

Every observed worker group, collector group and shared ancestor is recorded
through the full visible mount root, including quotas, cpuset, CPU/throttle,
memory/events/pressure and directory identities. Missing/unreadable non-root
limits remain unknown. At the visible root only, ENOENT for `cpu.max`,
`memory.max`, `memory.current` or `memory.events` is labelled a non-root interface absence; it is never
rewritten to an observed `max`. Permission failures remain unknown at root too.
See https://docs.kernel.org/6.6/admin-guide/cgroup-v2.html for these interfaces.

Role limits and shared-envelope limits are separate upper bounds, not guaranteed
free or dedicated resources. Physical VM/host samples and background/PSS remain
separate from role memory. Outside-VM ancestors are still unobservable. Review
the actual capture spans, VU/pool freshness, source hashes, fixture reset and
resource headroom independently; the report never grants acceptance.

Controls: `python3 -m unittest discover -s scripts/process-monitor -p 'test_*.py' -v`.
The new controls use fake cgroup files and mocked subprocesses; they are not
live Docker qualification evidence. Go probe source is unchanged. Build/control
it using the trusted toolchain separately, then submit the proposed layout and
delta for peer before running a qualification on the actual host.
