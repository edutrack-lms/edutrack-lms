# Tú — Sprint 7 campaign preparation, 22/11/2026

Refs #46, #47. Status: PATCH_TESTED_OFFLINE_HOST_QUALIFICATION_PENDING.

## Source and scope

Reviewed Quân's `sprint7-tu-campaign-20261120.zip`; all six manifest entries
match SHA-256 and byte length. GitHub main was checked at
`d054b482a350ab62948d2d0b7a5cb96d3a243b5e`, tree
`ae52b60bdcc1cd9f40e8bc1259d9f70810594927`.
The three affected files were fetched at that exact SHA into an isolated source
snapshot. Existing checkouts and historical evidence were preserved. This is
not a complete application checkout or a new application run.

The supplied patch passes `git apply --check` against those files. It adds an
explicit campaign telemetry purpose, with a 600-second cap; qualification stays
capped at 30 seconds. Strict integer version/duration checks reject bools,
unsupported versions and unknown purposes. Reports distinguish the two purposes.
Private-file permissions, container/SUT identity guards, source hash checks,
sample omissions and failure preservation remain in place. No workload,
comparator, application, SQL, index or pool settings are changed.

Additional editorial correction: the earlier README's blanket 30-second cap now
states the separate qualification and campaign caps, consistently with the code.

## Validation

Executed against the patched snapshot:

```sh
python3 -B -m unittest discover -s scripts/process-monitor -p 'test_*.py' -v
```

Result: 15 tests passed, zero failures. This includes the nine existing controls
and six campaign controls. The mocked capture exercises report generation; it
does not establish elapsed-time coverage or host resource validity. Go controls
were not rerun: no trusted Go compiler was verified here.

Evidence: `docs/evidence/sprint7-tu-campaign-preparation-20261122/` contains the
test log, source/output hashes, ZIP manifest checks and environment blockers.

## Remaining execution gate

This environment has no Docker CLI/socket, PostgreSQL client/server, k6, or
`/sys/fs/cgroup`. Installing a binary alone would not restore the actual Linux
load host or its process/cgroup topology. No live qualification or full campaign
was executed. `fullCampaignAllowed=false`; NFR-05 is NOT_EVALUATED.

On the actual isolated host, after committing/reviewing the tooling:

1. Freeze the full actual application SHA, tooling hashes, dependencies and
   Node/k6/PostgreSQL/image versions. Compare application/migration bytes with
   the reviewed reference. Never relabel the historical qualification's source.
2. Build and test the Go probe using a trusted toolchain. Verify the same helper
   hash inside the scoped DB and generator. Use fresh PID/start/container IDs.
3. Confirm the shared visible 2 CPU/8 GiB envelope, background and limitations.
   DB declared 2 GiB is not an enforced limit when the Docker driver is `none`.
4. Use a new qualification schema and owner-only private inputs. Run bounded
   10 VU/30 s qualification and verify the campaign capture path at small load.
   Compare actual spans/gaps with generator lifetime, including scenario/steady
   boundaries; 390 seconds of configured duration alone is not proof.
5. Review all three process trees, PostgreSQL workers/PSS, namespace/cgroup
   bindings, fresh VU/pool points, generator capacity, and before/default-field
   baseline. A historical `baselineClean=null` stays unverified. Obtain peer
   agreement on the new evidence before starting the six-run campaign.
6. Run sequential pairs 100/1000 VU, three pairs total, each with a fresh schema
   and the same reviewed profile. Keep the official 60/300/30-second stages,
   think time 3 s, graceful stop 30 s, workload and comparator unchanged.
7. Retain private raw/configuration and sanitized public evidence per run.
   Verify reset, coverage, sustained VUs, invariants and indexes before marking
   the ledger valid. Missing evidence means INVALID, not a product PASS/FAIL.
8. Apply the existing comparator only to six valid runs: HTTP failures <1%,
   checks >=99%, median P95 degradation strictly <20% per endpoint and overall.
   Hand the result and hashes to Quân for #47; keep #46 open until evaluated.

Quân's templates and instructions in the verified ZIP remain preparation aids;
their static assertions are not fresh runtime evidence. #45 and #50/#51 retain
their own acceptance/rollout gates. This change does not close those issues or
claim new official API/DB/UI passes. Quân and An retain those respective roles.

No commit, push, PR, merge, schema creation, load or production change was made
while preparing this review. Commit and push require Tú's separate approvals
using `vantu242006-wq`.
