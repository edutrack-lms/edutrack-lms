# Login CPU/threadpool diagnostics

Refs #49. These commands are **separate diagnostics**, not official NFR-01 campaign reports. They keep 500 distinct users, 500 concurrent HTTP requests, P95 < 500 ms, the 30-second request deadline and bcrypt cost 12. The product/harness source is supplied explicitly; reports always keep `fullNfr01Accepted=false`.

Run against an already prepared **private, isolated loopback test fixture**, never a shared/demo DB. A frozen login fixture may be reused for this explicitly read-only comparison after verifying its data/grants. Preserve original consumed markers and previous evidence; do not copy a fixture to rearm the official campaign. No seed, reset, migration, role or table writes are performed here. Snapshot all 16 tables/grants/roles before and after each arm and wait for bcrypt work to drain after client deadlines.

On a qualified Linux context with Node 22, PostgreSQL 14 and the application dependencies, set `SOURCE_ROOT` to the clean, exact application checkout. `DIAGNOSTICS` points to this directory at the independently recorded tooling commit. Private files and output directories must be outside the source repository, directories 0700 and files 0600. Use new output paths for each command.

```sh
# Actual stored hashes, correct/wrong/overlong password controls; no HTTP gate.
node "$DIAGNOSTICS/bcrypt-cost.cjs" "$SOURCE_ROOT" "$FIXTURE" "$PRIVATE_OUTPUT/bcrypt-cost.json"

# Instrument only a dedicated SUT. Set before Node starts; 8 is an experiment for an 8 CPU envelope, not a universal default.
UV_THREADPOOL_SIZE=8 \
NFR01_PROFILE_SOURCE_ROOT="$SOURCE_ROOT" \
NFR01_PROFILE_OUTPUT="$PRIVATE_OUTPUT/profile.jsonl" \
node --require "$DIAGNOSTICS/login-profile.cjs" \
  "$SOURCE_ROOT/tests/sprint8/nfr01/start-local.cjs" \
  "$FIXTURE" "$PRIVATE_OUTPUT/sut.json" "$PRIVATE_OUTPUT/pool.jsonl"

# In a separate generator process/container in the same isolated loopback network:
node "$DIAGNOSTICS/login-wave.cjs" "$SOURCE_ROOT" "$FIXTURE" \
  "$PRIVATE_OUTPUT/sut.json" "$PRIVATE_OUTPUT/result" --execute
```

The generator exits 2 for failed metrics, 1 for refused setup, 0 only for metrics pending environment review. One wave has no warmup and does not satisfy the 20-wave/3-replica protocol. Never add its JSON to `aggregate.cjs`. Identity and token response checks remain active, and timeout/error samples stay in the latency population.

`login-profile.cjs` is a test-only preload: it preserves bcrypt's Promise result/rejection and callback behavior, database query results, JWT creation and claims. It records only duration/counters, process CPU and Linux thread CPU ticks. Passwords, stored hashes, SQL/parameters and tokens are never written. Its timings include queue wait; libuv thread CPU attribution is not a native symbol/stack profile. The canonical pool sampler remains unchanged. Send SIGTERM after draining to flush the final profile; the product launcher handles shutdown.

Compare 4 versus 8 workers on the same 8 CPU SUT, memory, image, DB, fixture bytes, pool, source and generator limits. Observe actual cgroup settings and retained background workloads. Increasing workers on 2/4 CPU is not established by this comparison. A production setting requires target qualification and peer review; this PR does not change production/Docker defaults.

Local controls (backend dependencies required):

```sh
node --test backend/tests/password.service.test.js tests/sprint8/nfr01/diagnostics/login-profile.test.cjs
```

CI runs the observer controls without application/DB load. Completed measurements and limitations are in [the 1 December report](../../../../docs/evidence/sprint8-nfr01-login-profiling-20261201/README.md).

Upstream references: [Node UV_THREADPOOL_SIZE](https://nodejs.org/api/cli.html#uv_threadpool_sizesize) documents the fixed libuv worker pool and environment setting; [bcrypt's async API](https://github.com/kelektiv/node.bcrypt.js#why-is-async-mode-recommended-over-sync-mode) uses that pool. A larger pool supplies worker capacity, not extra CPU capacity.
