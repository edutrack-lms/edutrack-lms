# Metadata-only launcher and Engine-host preflight

Refs #46. Application remains pinned to `49013ec4c7a17a85c030f6bd6998a26a2b4297cd`.
Tooling commit/file hashes, native helper and image identities are independent.
These steps prepare topology evidence; they never start qualification or a load.
The existing shared-membership layout and campaign gate remain unchanged.

## Owner review and permissions

The launcher uses the local `unix:///var/run/docker.sock` endpoint explicitly.
Review `preflight.py plan` output before executing it. Its two containers use a
non-root UID/GID matching the private output owner, network none, readonly root,
host PID/cgroup namespaces, cap-drop ALL, no-new-privileges and default seccomp.
`/proc` and `/sys/fs/cgroup` are readonly recursive Engine-host binds. The only
writable bind is the new private evidence directory; `/tmp` is bounded tmpfs.
The witness has no Docker socket. The collector has a readonly socket bind and
only the explicitly configured supplementary socket GID, if required.

**A readonly socket bind does not make Docker API operations readonly.** The
trusted collector image still calls Docker exec/inspect/info. Use only a trusted
image on this isolated test host; no extra capabilities or privileged flag are
automatically added to make a failed preflight pass. No isolation setting on an
existing role container is modified. Missing access produces real failure or
omission evidence for Quân to review.

The launcher creates only its uniquely named diagnostic containers. They stop
after metadata collection and are retained for inspect/evidence; it does not
delete/prune existing containers/volumes, reset databases, run migrations, call
HTTP endpoints or start workloads. A prepared SUT/DB/generator must already be
running in separate `edutrack-s7-*` containers with the expected pinned image IDs
and metadata helper. Do not use production, shared/demo DBs or historical roles.

## 1. Build the helper with a trusted Go archive on Linux

Download the native Linux release archive from https://go.dev/dl/ and independently
verify its version, platform and published SHA-256. Use the same concrete version
and checksum reviewed by the owner; do not use an arbitrary checksum just because
it matches a local file. No system Go install is needed. Python3.12+ is required.

```sh
python3 /absolute/tooling/scripts/process-monitor/build_helper.py \
  /absolute/downloads/go-VERSION.linux-ARCH.tar.gz \
  OFFICIAL_ARCHIVE_SHA256 goVERSION /absolute/private/new-helper-build
```

Arguments above are placeholders to replace from the reviewed official release.
The builder verifies the archive, extracts to the new private directory, forces
its actual compiler/GOROOT and offline local toolchain, runs Go tests and builds
the static Linux metadata helper. It records archive/compiler/source/binary/log
hashes in `build.json`, plus the real control log. Existing system tools are not
replaced. Failed attempts retain the new directory; use another output for retry.
Never claim a Go build occurred from the filename `go` or Python mock success.

Mount the helper readonly as `/tu-proc-probe` in new SUT/generator containers.
For a dedicated DB role, copy only this new helper to the approved unique
`/tmp/tu-proc-probe-<suffix>` and make that file executable by postgres; do not
change data/source permissions. Actual preflight verifies SHA256 using postgres
for DB and each other container's default exec user. Role PID1 must be postgres,
k6 and node respectively; shell/sleep stand-ins do not satisfy the proof.

## 2. Build the collector image from an allowlisted context

Select reviewed official Python and Docker CLI bases, cached on the local Engine
and pinned by registry digest. Actual base OS/architecture/digests are inspected;
the helper must match the native Engine architecture. No socket/env/secret/DB
backup is copied into the build context.

```sh
python3 /absolute/tooling/scripts/process-monitor/build_collector.py \
  /absolute/private/new-helper-build/build.json \
  python@sha256:ACTUAL_BASE_DIGEST docker@sha256:ACTUAL_CLI_BASE_DIGEST \
  /absolute/private/new-collector-build
```

This invokes a real image build from that fixed context and records the immutable
local image ID, actual RepoDigests when present, base metadata, tooling/helper
hashes and exact build arguments in `collector-build.json`. No synthetic image
digest is substituted for a local-only image's absent registry manifest digest.
No role image or application configuration is changed by this step.

## 3. Prepare private launcher configuration

Create a new JSON file0600 in a directory0700 outside BOTH application and tooling
checkouts. No password, DATABASE_URL, JWT, token, key, dump path or runtime env is
accepted by the schema. Replace every placeholder using actual local image and
container identities; no unit-test IDs may be used.

```json
{
  "version": 1,
  "applicationSha": "49013ec4c7a17a85c030f6bd6998a26a2b4297cd",
  "applicationRoot": "/absolute/clean/application-checkout",
  "collectorBuildReceipt": "/absolute/private/new-collector-build/collector-build.json",
  "collectorImage": "sha256:ACTUAL_LOCAL_IMAGE_ID",
  "uid": 1000,
  "gid": 1000,
  "socketGid": null,
  "sutSourceRoot": "/source",
  "roles": {
    "db": {"container": "edutrack-s7-actual-db", "image": "sha256:ACTUAL_DB_IMAGE_ID", "probePath": "/tmp/tu-proc-probe-actual-suffix"},
    "generator": {"container": "edutrack-s7-actual-generator", "image": "sha256:ACTUAL_GENERATOR_IMAGE_ID", "probePath": "/tu-proc-probe"},
    "sut": {"container": "edutrack-s7-actual-sut", "image": "sha256:ACTUAL_SUT_IMAGE_ID", "probePath": "/tu-proc-probe"}
  }
}
```

UID/GID are examples, not permission approvals. Choose the actual owner identity.
Leave socketGid null unless the owner explicitly approves the observed group.
The clean application checkout must be exact49013ec4. SUT public backend and
migration files must be available under `/source`, `/app` or `/workspace/app`
matching that repository layout. The actual SUT hashes are checked over bounded
public code paths, including dependency lockfile bytes. This is not proof of
installed native node_modules or frontend build content; capture their actual
image/build/lock/runtime provenance separately before qualification.

## 4. Print the plan; then collect metadata after owner review

```sh
python3 /absolute/tooling/scripts/process-monitor/preflight.py plan \
  /absolute/private/launcher.json /absolute/private/new-preflight
```

Plan mode only reads the private schema and clean application checkout and prints
the exact two container-create commands. It does not build, start a container or
call Docker. The output directory must be new. Have the owner review image,
UID/GID/group, mounts, namespace flags and socket exposure first.

```sh
python3 /absolute/tooling/scripts/process-monitor/preflight.py launch \
  /absolute/private/launcher.json /absolute/private/new-preflight
```

The host launcher checks actual Engine/image/build bindings, role image/ID/start/
hostPID and actual HostConfig/mounts through allowlisted inspect output. It never
logs full inspect, Config.Env or command arguments of existing role containers.
The independent witness is created by this same local Engine with host namespaces
and no socket, then attested by Engine inspect. Its observed boot/PID/cgroup
namespace and cgroup-root device/inode are compared to the separately created
collector. A fresh private binding marker proves the actual evidence mount when
Docker Desktop translates WSL paths; the translated Source is preserved, not
guessed equal to the client's path. Engine metadata sources for proc/cgroup/socket
remain strict: a proxy rewrite or unsupported mount returns a real error rather
than silently accepting an unknown namespace root.

The collector verifies its own tooling/helper bytes and each role helper hash,
performs real PID/start/NSpid/container joins and cgroup.procs/ancestor proof,
records roles/worker PSS and all omissions, and checks public SUT source hashes.
Wider ancestors outside the Engine VM remain unobservable. Same Engine/root and
observed caps are not proof of free or dedicated capacity.

Outputs include witness.json, collect.json, actual witness/collector launch
metadata and launcher-report.json. Share only reviewed non-secret metadata;
payload.json remains private. Preserve failure/omission files and stopped
diagnostic containers for peer; do not delete findings or widen capabilities.

## Acceptance boundary

No preflight result starts monitor.py, creates a fixture, signs Gate50, sets
monitoringValid/fixtureResetVerified or permits a campaign. `captureConfigBindings`
is evidence, not a runnable/approved capture configuration: it deliberately lacks
binary/input/output paths. Keep qualification NOT_RUN until Quân accepts actual
layout/permissions evidence. Then prepare actual baseline/reset/before-after,
seed/fingerprint/index/pool/background and source/image/workload bindings and run
at most30s. VU/pool freshness, PSS, timing gaps, limits/pressure/throttling and all
omissions still need peer after that run. Campaign remains0/6/NFR05 NOT_EVALUATED;
the new profile still refuses campaign mode.

The PR workflow runs Python unit/mock controls and pinned Go probe controls/build.
Those CI results never substitute for this actual-host preflight or qualification.

## Mac Docker Desktop — delta 03/12/2026

Application pin: `142485503ce31f8e262ff4b3761b860944af5445`. Linux mặc định vẫn yêu cầu actual socket source `/var/run/docker.sock`. Trên macOS Docker Desktop, chỉ chấp nhận alias `/run/host-services/docker.proxy.sock` khi config ghi rõ `approvedDockerSocketSource`, host launcher là Darwin, Engine báo Docker Desktop và actual mount/Engine ID khớp. Alias không mở endpoint TCP, không thay quyền Docker API hoặc cho phép socket tùy ý. Bind socket read-only **không** biến Docker API thành API chỉ đọc. Witness vẫn không có socket.

Hai bind `/proc` và `/sys/fs/cgroup` có `bind-recursive=readonly,bind-propagation=rprivate`; actual mount phải read-only và `rprivate`. Python package được cài tại `/opt/edutrack/scripts/process-monitor/` để guard private-outside-repository không hiểu nhầm repository là `/`. Static helper giữ `/opt/monitor/tu-proc-probe`.

Actual Mac metadata và qualification nhỏ được ghi trong `docs/evidence/sprint8-quan-final-release-20261203/qualification/`. Giữ tất cả failure trước đó. Profile `per-role-cgroup-v1` vẫn chỉ cho qualification ≤30 giây; không dùng sửa lỗi Desktop để tự bật campaign, gán valid=true hoặc kết luận NFR-05. Chiến dịch 3 cặp 100/1.000 VU vẫn cần phạm vi campaign được review và evidence đầy đủ theo load plan.
