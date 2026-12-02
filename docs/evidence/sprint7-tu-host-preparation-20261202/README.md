# Tú: actual host preparation packet — 02/12/2026

Refs #46 and #183. This evidence-only update publishes the raw public packet
requested by Quân. It does not run or approve the actual Engine-host diagnostic
launcher, qualification or a campaign. Keep PR Draft for plan/permission peer.

Application remains `49013ec4c7a17a85c030f6bd6998a26a2b4297cd`.
Executed collector/launcher tooling and the original code approval remain pinned
to `7ceb1b3dd0e46c83f5c85c4f67748204569858bf`; the new evidence commit is not a
replacement execution SHA. No files outside this evidence directory are changed.

## Original operator packet

`packet/` contains all **42 original UTF-8 files**, copied without normalizing
their bytes. `packet/packet-manifest.json` verifies the other **41 payloads**.
The ZIP itself is not committed. Its received identity is:

- File: `Tu_PR183_Host_Peer_Packet_1d693ff22cf0461bba2756f50522fcfc.zip`
- Bytes: `159036`
- SHA-256: `f082332e5b434699233eecb7efad2689574aff0ff2ee00bdbf28152444093e59`
- Own-role capture window: `2026-12-02T13:36:55.576669+00:00` through
  `2026-12-02T13:36:57.543418+00:00` (20:36:55–20:36:57 Vietnam time).

These are operator-captured records subsequently uploaded for independent
byte/code/evidence checks. The reviewer did not remotely execute the Windows/WSL
host or rerun its historical builds to change dates or hashes.

## What is now available for peer

| Evidence | Location | Result and boundary |
| --- | --- | --- |
| Native helper build | `packet/receipts/helper-build.json` | Native Go1.27.4/linux-amd64; official archive/compiler/source/binary hashes recorded. |
| Raw host controls | `packet/controls/` | Python55 tests/OK; Go10PASS/0FAIL/0SKIP. Historical host runs, not new product tests. |
| Collector build | `packet/receipts/collector-build.json` | Actual collector `sha256:f91912c719de8a0bdde1d4dc78e797a108280d07c543e8602bd266817160dcb1`; local image ID, not an invented registry digest. |
| Original role image builds | `packet/receipts/role-image-plan.json` | Public99-file map, base IDs, recipes and build flags; not startup acceptance. |
| Failed SUT preparation | `packet/receipts/failed-role-stack-plan.json` | Original failure retained. DB became ready; old SUT did not remain running; generator had not yet been created. |
| Packaging repair | `packet/receipts/repair-role-stack-plan.json`, `packet/recipes/` | New image/public directory-mode fix; old image/container/receipt retained. File bytes/helper unchanged. |
| Actual own-role snapshots | `packet/role-only/` | Hash-verified helper ran in each role's own PID namespace, using postgres for DB and default role users for SUT/generator. UID/PSS/raw census results preserved. |
| Running SUT source | `packet/role-only/sut-public-source-hashes.json` | All99 public backend/migrations files match candidate49013ec4 and the build manifest. Does not read env or prove installed-package equivalence to an old benchmark. |
| Proposed diagnostic input | `packet/plan/launcher.json` | Exact image/role names/UID/group paths. Still requires Quân's actual plan/permission peer before launch. |
| Actual bootstrap sources | `packet/bootstrap/` | Five exact-hash Windows bootstraps plus the actual exporter source; copied as data, not executed during review. No optional bootstrap warnings. |
| Executed tooling sources | `packet/tooling/` |13 files independently match Git blobs at7ceb1b3. Included for transparent source/hash peer. |

Helper SHA-256 in the host receipt and in all three running roles:
`57ea03ab2c77bbe7bc707dc43656b1c90da885fbcc2a279abe184ebc882846c9`.
This is separate from the old CI helper binary hash.

## Actual role bindings at capture

| Role | Container name | Actual image ID | Engine-reported PID | Actual helper exec/root UID | Observed PSS bytes |
| --- | --- | --- | --- | --- | --- |
| DB | `edutrack-s7-tu-986f511c8261-db` | `sha256:e683974984cc297ae452bc3e0a485338378d8fd576d85e80fd27425fbd8a3263` |1073 |70 /70 |29955072 (7/7 processes) |
| SUT | `edutrack-s7-tu-986f511c8261-sut-rc4f486b5` | `sha256:297a8b0ad2c99a74b57713cc421ba154574a57f09b2be21d9e68aa8f70217379` |22920 |1000 /1000 |61366272 (1/1 process) |
| Generator | `edutrack-s7-tu-986f511c8261-generator-rc4f486b5` | `sha256:5ba76ae54168b742215cf4a1750b420e78d1a0b9207f5fc3a6192d78d872443d` |22999 |12345 /12345 |37224448 (1/1 process) |

All helper hashes match; root instances are stable and sampler-excluded;
`pssComplete=true` and `censusErrors=[]` in each snapshot. Container IDs,
image/PID/start and security metadata are unchanged before/after capture and
match the repaired plan. DB default Docker exec/entrypoint user0:0 is not confused
with the observed postgres/helper UID70. See full IDs, startTicks, timestamps,
namespace IDs and per-process observations in the original JSON.

Each role has its **own** PID/cgroup namespace. Its private-view membership is
`0::/`; this is not evidence that the three Engine-host cgroups are equal.
Generator shares only SUT's network namespace and remains paused on a
topology-only safety script. It is not a qualification workload or VU reading.

## Permission/layout boundary still to verify

The future witness/collector plan uses owner1000:1000, network none, readonly
root, host PID/cgroup namespaces, cap-drop ALL, no-new-privileges, recursive
readonly Engine `/proc` and `/sys/fs/cgroup`, bounded `/tmp` tmpfs, and a new
private writable evidence directory. Only the collector gets the readonly
Docker socket bind and supplementary GID1001. Witness has no socket.

GID1001 is currently the **WSL-side socket observation**; actual Engine-host
socket/mount/group access is not proven by this packet. A readonly socket bind
does not make the Docker API readonly. The actual launcher must retain every
error/omission and fresh witness/evidence-binding checks. Do not add privileged,
capabilities, alternate groups or relaxed guards to force PASS.

The Docker-reported host PIDs above have **not** yet been independently joined
with Engine-host `/proc` PID/start/NSpid/container/cgroup/ancestor evidence.
Own-role snapshots do not provide the collector's enforced resource envelope.
HostConfig limits are declarations, not free/reserved headroom. CPU counters are
cumulative, not interval utilization. RSS and PSS are separate non-atomic reads;
their raw values and limitations are preserved without correcting them to fit a
preferred relationship or inferring capacity from them.

## Independent checks and next gate

`verification.json` records95 offline byte/schema/evidence-chain checks,
including all packet hashes,13 tooling Git blobs,99 running SUT hashes against
candidate Git blobs, bootstrap embedded hashes, receipt/recipe chaining,
before/after instances and per-process PSS/counter sums. These checks are not a
new host build, Mac run, integration suite, qualification or NFR test.

No env/key/password/dump/binary payload files are included. Only expected-hash
public files and the bounded helper metadata format were exported. A static
token/private-key marker scan found no such markers; this does not claim to
rescan private host secret values or files that were never uploaded.

Quân can now peer the original source/receipts and concrete role/layout plan.
Only after that peer may the actual witness/collector launcher run; its actual
Engine-host mapping/permissions/omissions then need peer before fixture,
baseline/reset, pool/background/workload binding and qualification at most30s.
Campaign support needs a separate delta/peer; the current profile refuses it.

**Actual preflight NOT_RUN; qualification NOT_RUN; campaign0/6;
NFR-05 NOT_EVALUATED; canLaunchPreflight=false.** #49/NFR-01 and Mac Gate50/
#50/#51 remain separate. Do not modify historical receipts/flags to imply a gate
was accepted or a run occurred.
