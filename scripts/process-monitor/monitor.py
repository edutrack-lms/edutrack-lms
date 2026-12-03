"""Bounded, read-only qualification telemetry for a shared local Linux host.

Per-role trees are captured in their own PID namespaces. Host census identity
joins use PID/start ticks/comm/NSpid, never a Docker PID as an unverified host PID.
No database, application environment, command arguments, or process memory is read.
"""
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import time
import role_cgroups


def utc():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def private_path(value):
    p = Path(value)
    if not p.is_absolute():
        raise ValueError("PRIVATE_ABSOLUTE_PATH_REQUIRED")
    parent = p.parent.resolve(strict=True)
    s = parent.stat()
    if s.st_uid != os.getuid() or stat.S_IMODE(s.st_mode) != 0o700:
        raise ValueError("PRIVATE_DIRECTORY_REQUIRED")
    repo = Path(__file__).resolve().parents[2]
    if parent == repo or parent.is_relative_to(repo):
        raise ValueError("PRIVATE_OUTSIDE_REPOSITORY_REQUIRED")
    return parent / p.name


def read_private(value, tail=None, max_bytes=4 * 1024 * 1024):
    if type(max_bytes) is not int or not 1 <= max_bytes <= 16 * 1024 * 1024:
        raise ValueError("BOUNDED_PRIVATE_READ_REQUIRED")
    p = private_path(value)
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        s = os.fstat(fd)
        if not stat.S_ISREG(s.st_mode) or stat.S_IMODE(s.st_mode) != 0o600 or s.st_uid != os.getuid():
            raise ValueError("PRIVATE_FILE_REQUIRED")
        if not tail and s.st_size > max_bytes:
            raise ValueError("PRIVATE_FILE_TOO_LARGE")
        if tail:
            # Snapshot the observed EOF. A live producer may append while this
            # reader runs; appended bytes belong to the next sample, not an
            # apparent over-limit private file. Never chase a growing stream.
            start = max(0, s.st_size - tail)
            os.lseek(fd, start, os.SEEK_SET)
            remaining = s.st_size - start
            data = bytearray()
            while remaining:
                part = os.read(fd, min(65536, remaining))
                if not part:
                    raise ValueError("PRIVATE_TAIL_TRUNCATED_DURING_READ")
                data.extend(part)
                remaining -= len(part)
            return bytes(data)
        data = bytearray()
        limit = max_bytes
        while len(data) <= limit:
            part = os.read(fd, min(65536, limit + 1 - len(data)))
            if not part:
                break
            data.extend(part)
        if len(data) > limit:
            raise ValueError("PRIVATE_FILE_TOO_LARGE")
        return bytes(data)
    finally:
        os.close(fd)


def upper_bounds(ancestors):
    cpu, memory, errors = [], [], []
    for a in ancestors:
        c, m = a.get("cpuMax"), a.get("memoryMax")
        if isinstance(c, str) and re.fullmatch(r"(?:max|[1-9][0-9]*) [1-9][0-9]*", c):
            q, period = c.split()
            if q != "max":
                cpu.append(int(q) / int(period))
        else:
            errors.append("CPU_MAX_NOT_OBSERVED")
        if m == "max":
            pass
        elif isinstance(m, str) and re.fullmatch(r"[1-9][0-9]*", m):
            memory.append(int(m))
        else:
            errors.append("MEMORY_MAX_NOT_OBSERVED")
    return {"cpuQuotaUpperBoundCores": min(cpu) if cpu else None,
            "memoryUpperBoundBytes": min(memory) if memory else None,
            "completeForVisibleAncestors": bool(ancestors) and not errors,
            "errors": sorted(set(errors)),
            "scope": "Current cgroup through visible cgroup2 mount root; external ancestors are not observable."}


def cgroup_host():
    membership = Path("/proc/self/cgroup").read_text().strip()
    group = next(x[3:] for x in membership.splitlines() if x.startswith("0::"))
    line = next(x for x in Path("/proc/self/mountinfo").read_text().splitlines() if " - cgroup2 " in x)
    fields = line.split(" - ")[0].split()
    fsroot, mount = fields[3], Path(fields[4]).resolve()
    relative = group[len(fsroot):] if fsroot != "/" and group.startswith(fsroot + "/") else group
    current = (mount / relative.lstrip("/")).resolve()
    if not current.is_relative_to(mount):
        raise ValueError("CGROUP_PATH_MISMATCH")
    ancestors = []
    for _ in range(64):
        def read(name):
            try:
                return (current / name).read_text().strip()
            except OSError:
                return None
        ancestors.append({"path": str(current), "cpuMax": read("cpu.max"), "memoryMax": read("memory.max"),
                          "memoryCurrent": read("memory.current"), "cpuStat": read("cpu.stat"),
                          "memoryEvents": read("memory.events"), "cpuSetEffective": read("cpuset.cpus.effective"),
                          "cpuPressure": read("cpu.pressure"), "memoryPressure": read("memory.pressure")})
        if current == mount:
            break
        current = current.parent
    else:
        raise ValueError("CGROUP_DEPTH_LIMIT")
    mem = {}
    for l in Path("/proc/meminfo").read_text().splitlines():
        f = l.split()
        if f[0] in ["MemTotal:", "MemAvailable:"]:
            mem[f[0][:-1] + "Bytes"] = int(f[1]) * 1024
    return {"membership": membership, "mountRoot": fsroot, "mountPoint": str(mount),
            "ancestors": ancestors, "effectiveVisibleUpperBounds": upper_bounds(ancestors),
            "outsideNamespaceAncestorsUnobservable": True, "physicalProcMeminfo": mem,
            "physicalProcCpuTicks": Path("/proc/stat").read_text().splitlines()[0],
            "clockTicksPerSecond": os.sysconf("SC_CLK_TCK"), "pageBytes": os.sysconf("SC_PAGESIZE"),
            "memoryScope": "Host/cgroup totals include roles, background, kernel/cache; never assigned to a single role."}


def descendants(items, root):
    by_id = {p["pid"]: p for p in items}
    selected, todo = set(), [root]
    while todo:
        pid = todo.pop()
        if pid in selected or pid not in by_id:
            continue
        selected.add(pid)
        todo.extend(p["pid"] for p in items if p["ppid"] == pid and p["pid"] != pid)
    return selected


def bind_roles(host, roles):
    items = host["processes"]
    sets, binding, errors = {}, {}, []
    for role, snapshot in roles.items():
        root = next((p for p in snapshot["processes"] if p["pid"] == snapshot["rootPid"]), None)
        if not root or not snapshot["rootInstanceStable"]:
            errors.append(role + ":ROOT_NOT_STABLE")
            continue
        matches = [p for p in items if p["name"] == root["name"] and p["startTicks"] == root["startTicks"]
                   and p["namespacePids"] and root["namespacePids"]
                   and p["namespacePids"][-1] == root["namespacePids"][-1]]
        if len(matches) != 1:
            errors.append(role + ":HOST_ROOT_MAPPING_UNAVAILABLE_OR_AMBIGUOUS")
            continue
        root_pid = matches[0]["pid"]
        tree = descendants(items, root_pid)
        sets[role] = tree
        missing = []
        for p in snapshot["processes"]:
            candidates = [h for h in items if h["pid"] in tree and h["name"] == p["name"]
                          and h["startTicks"] == p["startTicks"] and h["namespacePids"] and p["namespacePids"]
                          and h["namespacePids"][-1] == p["namespacePids"][-1]]
            if len(candidates) != 1:
                missing.append({"pid": p["pid"], "startTicks": p["startTicks"]})
        binding[role] = {"hostRootPid": root_pid, "namespaceRootPid": root["pid"], "startTicks": root["startTicks"],
                         "hostTreePids": sorted(tree), "roleProcessCount": len(snapshot["processes"]),
                         "hostProcessCount": len(tree), "unmappedNamespaceProcesses": missing,
                         "sameObservedProcessSet": not missing and len(tree) == len(snapshot["processes"])}
        if not binding[role]["sameObservedProcessSet"]:
            errors.append(role + ":PROCESS_SET_CHANGED_BETWEEN_SOURCES")
    used = set()
    for role, group in sets.items():
        if used & group:
            errors.append(role + ":ROLE_TREES_OVERLAP")
        used |= group
    background = [p for p in items if p["pid"] not in used]
    pss = [p["pssBytes"] for p in background if p["pssBytes"] is not None]
    return {"bindings": binding, "errors": errors, "background": {
        "processCount": len(background), "pids": [p["pid"] for p in background],
        "rssSumBytes": sum(p["rssBytes"] for p in background), "pssKnownSumBytes": sum(pss),
        "pssObservedProcesses": len(pss), "pssComplete": len(pss) == len(background),
        "selfTicks": sum(p["userTicks"] + p["systemTicks"] for p in background),
        "memoryNote": "RSS can double-count shared pages; partial PSS is not total background RAM. No host-minus-role memory residual is computed."}}


def role_delta(before, after, hz):
    b = next(p for p in before["processes"] if p["pid"] == before["rootPid"])
    a = next(p for p in after["processes"] if p["pid"] == after["rootPid"])
    if (b["pid"], b["startTicks"]) != (a["pid"], a["startTicks"]):
        return {"status": "ROOT_INSTANCE_CHANGED", "cpuTicksDelta": None}
    delta = after["summary"]["lifetimeTicksWithWaitedChildren"] - before["summary"]["lifetimeTicksWithWaitedChildren"]
    seconds = (dt.datetime.fromisoformat(after["finishedAt"]) - dt.datetime.fromisoformat(before["finishedAt"])).total_seconds()
    if delta < 0 or seconds <= 0:
        return {"status": "NON_ATOMIC_COUNTER_OR_CLOCK", "cpuTicksDelta": None}
    return {"status": "OBSERVED", "cpuTicksDelta": delta, "elapsedSeconds": seconds,
            "cpuCoreEquivalent": delta / hz / seconds,
            "scope": "Whole observed process tree self+waited-child lifetime CPU; review reaping races and transient/unseen processes."}


def jsonl_point(path, kind, now=None):
    try:
        # The native k6 stream contains all HTTP/custom metrics. At 1,000 VUs a
        # fresh once-per-second VU point can be pushed beyond a 1 MiB tail.
        # Read a bounded 8 MiB for that stream; the tiny pool file needs 64 KiB.
        tail_bytes = 8 * 1024 * 1024 if kind == "vus" else 65536
        lines = read_private(path, tail_bytes).splitlines()
        best = None
        for line in lines:
            try:
                p = json.loads(line)
                if kind == "vus":
                    if p.get("type") != "Point" or p.get("metric") != "vus":
                        continue
                    stamp, value = p["data"]["time"], p["data"]["value"]
                    if not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
                        continue
                    candidate = {"time": stamp, "value": value}
                else:
                    stamp = p["capturedAt"]
                    if any(type(p.get(k)) is not int or p[k] < 0 for k in ["totalCount", "idleCount", "waitingCount", "poolMax"]):
                        continue
                    candidate = {k: p[k] for k in ["totalCount", "idleCount", "waitingCount", "poolMax"]}
                    candidate["time"] = stamp
                if not isinstance(stamp, str) or not stamp.endswith("Z"):
                    continue
                millis = dt.datetime.fromisoformat(stamp).timestamp() * 1000
                if best is None or millis > best[0]:
                    best = (millis, candidate)
            except (KeyError, TypeError, ValueError, UnicodeError):
                continue
        if best is None:
            return {"status": "UNAVAILABLE", "reason": "NO_POINT_IN_TAIL"}
        # Compare against observation completion, not a timestamp captured
        # before reading/parsing the other live stream. Explicit now is a
        # deterministic offline-control clock only. Future points still fail.
        observed_at = time.time() * 1000 if now is None else now
        age = observed_at - best[0]
        return {"status": "OBSERVED" if 0 <= age <= 5000 else "STALE_OR_FUTURE", "ageMs": age, **best[1]}
    except (OSError, ValueError, UnicodeError):
        return {"status": "UNAVAILABLE", "reason": "PRIVATE_POINT_NOT_READABLE"}


DOCKER_FORMAT = ('{"id":{{json .Id}},"image":{{json .Image}},"pid":{{json .State.Pid}},'
                 '"startedAt":{{json .State.StartedAt}},"running":{{json .State.Running}},'
                 '"oomKilled":{{json .State.OOMKilled}},"declaredMemoryBytes":{{json .HostConfig.Memory}},'
                 '"declaredNanoCpus":{{json .HostConfig.NanoCpus}}}')


def capture_profile(config):
    purpose = config.get("purpose")
    maximum = {"qualification": 30, "campaign": 600}.get(purpose) if isinstance(purpose, str) else None
    duration = config.get("durationSeconds")
    if (type(config.get("version")) is not int or config["version"] != 1
            or maximum is None or type(duration) is not int or not 1 <= duration <= maximum):
        raise ValueError("BOUNDED_CAPTURE_PROFILE_REQUIRED")
    return {"purpose": purpose, "maximumDurationSeconds": maximum,
            "kind": "SHARED_HOST_PROCESS_TREE_QUALIFICATION" if purpose == "qualification"
                    else "SHARED_HOST_PROCESS_TREE_CAMPAIGN_CAPTURE"}


def host_departures(report):
    """Keep census gaps explicit; only ENOENT-typed departures are reviewable.

    No missing process is assigned zero CPU/PSS or labelled background. Role
    mapping and whole-role cgroup/host counters must separately be complete.
    Permission failures, unknown errors and PID reuse cannot use this review.
    """
    allowed = {"PROCESS_DEPARTED_BEFORE_STAT", "PROCESS_DEPARTED_DURING_STATUS", "PROCESS_DEPARTED_DURING_SAMPLE"}
    records = []
    for index, sample in enumerate(report.get("samples", [])):
        errors = sample.get("hostProcesses", {}).get("censusErrors", [])
        if not isinstance(errors, list) or len(errors) > 64:
            raise ValueError("UNBOUNDED_HOST_CENSUS_GAP")
        if not errors:
            continue
        observed_role_pids = set()
        for value in sample.get("partition", {}).get("bindings", {}).values():
            observed_role_pids.update(value.get("hostTreePids", []))
        physical = sample.get("host", {}).get("physicalProcMeminfo", {})
        if (not isinstance(sample.get("host", {}).get("physicalProcCpuTicks"), str)
                or not sample["host"]["physicalProcCpuTicks"].startswith("cpu ")
                or type(physical.get("MemTotalBytes")) is not int or physical["MemTotalBytes"] <= 0
                or type(physical.get("MemAvailableBytes")) is not int or physical["MemAvailableBytes"] < 0):
            raise ValueError("HOST_TOTALS_REQUIRED_WITH_DEPARTURE_GAP")
        for error in errors:
            if (type(error.get("pid")) is not int or error["pid"] < 1
                    or error.get("reason") not in allowed or error["pid"] in observed_role_pids):
                raise ValueError("UNKNOWN_OR_ROLE_HOST_CENSUS_GAP")
            records.append({"sample": index, "pid": error["pid"], "reason": error["reason"]})
    if len(records) > 256:
        raise ValueError("UNBOUNDED_HOST_CENSUS_GAP")
    omissions = report.get("omissions")
    if omissions != (["HOST_PROCESS_CENSUS_INCOMPLETE"] if records else []):
        raise ValueError("NON_DEPARTURE_QUALIFICATION_OMISSION")
    raw = json.dumps(records, sort_keys=True, separators=(",", ":")).encode()
    return {"count": len(records), "affectedSamples": len({r["sample"] for r in records}),
            "recordsSha256": hashlib.sha256(raw).hexdigest(),
            "attribution": "UNCLASSIFIED_DEPARTURES_NOT_ZERO_MEMORY"}


def campaign_evidence(config, source_hashes, engine, identities):
    """Verify private actual qualification and a separately recorded owner review.

    This authorizes telemetry capture, not reset/resource/NFR acceptance. The
    old qualification layout still cannot be used for a campaign. All evidence
    bytes are read once with the same owner/mode/symlink/size guards as config.
    """
    if config.get("layout") != role_cgroups.CAMPAIGN_LAYOUT:
        return None
    specs = config.get("qualificationEvidence", {})
    names = {"monitor", "preflight", "before", "after", "transport", "review"}
    if set(specs) != names:
        raise ValueError("COMPLETE_QUALIFICATION_BUNDLE_REQUIRED")
    values, hashes = {}, {}
    for name in sorted(names):
        spec = specs[name]
        if (not isinstance(spec, dict) or set(spec) != {"file", "sha256"}
                or not isinstance(spec["file"], str)
                or not re.fullmatch(r"[a-f0-9]{64}", spec.get("sha256", ""))):
            raise ValueError("QUALIFICATION_FILE_HASH_REQUIRED")
        raw = read_private(spec["file"], max_bytes=16 * 1024 * 1024 if name == "monitor" else 4 * 1024 * 1024)
        hashes[name] = hashlib.sha256(raw).hexdigest()
        if hashes[name] != spec["sha256"]:
            raise ValueError("QUALIFICATION_BYTES_CHANGED")
        values[name] = json.loads(raw)
    q, pre, before, after, transport, review = (values[k] for k in ("monitor", "preflight", "before", "after", "transport", "review"))
    app = config.get("applicationSha", "")
    if (not re.fullmatch(r"[a-f0-9]{40}", app)
            or q.get("kind") != "SHARED_HOST_PROCESS_TREE_QUALIFICATION"
            or q.get("measurementPurpose") != "qualification" or q.get("layout") != role_cgroups.LAYOUT
            or q.get("status") != "CAPTURED_PEER_REVIEW_REQUIRED"
            or type(q.get("durationRequestedSeconds")) is not int or not 1 <= q["durationRequestedSeconds"] <= 30
            or q.get("collectorSourceSha256") != source_hashes
            or not re.fullmatch(r"[a-f0-9]{64}", config.get("binarySha256", ""))
            or q.get("probeBinarySha256") != config.get("binarySha256")
            or pre.get("status") != "PREFLIGHT_PEER_REVIEW_REQUIRED" or pre.get("omissions") != []
            or pre.get("applicationSource", {}).get("checkoutSha") != app):
        raise ValueError("ACTUAL_QUALIFICATION_SOURCE_REQUIRED")
    departures = host_departures(q)
    for key in ("id", "cpus", "memoryBytes"):
        if engine.get(key) is None or engine[key] != pre.get("engine", {}).get(key):
            raise ValueError("QUALIFIED_ENGINE_ENVELOPE_CHANGED")
    if pre.get("context", {}).get("bootId") != config.get("topology", {}).get("collectorBootId"):
        raise ValueError("QUALIFIED_ENGINE_BOOT_CHANGED")
    for role in role_cgroups.ROLES:
        old, current = q.get("containerIdentities", {}).get(role, {}), identities.get(role, {})
        for key in ("image", "declaredMemoryBytes", "declaredNanoCpus"):
            if old.get(key) is None or current.get(key) != old[key]:
                raise ValueError("QUALIFIED_ROLE_IMAGE_OR_LIMIT_CHANGED")
    samples = q.get("samples", [])
    if not isinstance(samples, list) or len(samples) < 3:
        raise ValueError("QUALIFICATION_SAMPLES_REQUIRED")
    for sample in samples:
        proof = sample.get("cgroupProof", {})
        partition = sample.get("partition", {})
        if (proof.get("layout") != role_cgroups.LAYOUT or proof.get("omissions") != []
                or not proof.get("scopes") or partition.get("errors") != []
                or any(sample.get(k, {}).get("status") != "OBSERVED" for k in ("vus", "pool"))):
            raise ValueError("COMPLETE_QUALIFICATION_TELEMETRY_REQUIRED")
        for scope in proof["scopes"].values():
            if scope.get("effectiveVisibleUpperBounds", {}).get("completeForVisibleAncestors") is not True:
                raise ValueError("QUALIFICATION_ANCESTOR_GAP")
        for role in role_cgroups.ROLES:
            snap = sample.get("roles", {}).get(role, {})
            if (snap.get("rootInstanceStable") is not True or snap.get("summary", {}).get("pssComplete") is not True
                    or snap.get("censusErrors") != []
                    or partition.get("bindings", {}).get(role, {}).get("sameObservedProcessSet") is not True):
                raise ValueError("QUALIFICATION_ROLE_MAPPING_OR_PSS_GAP")
    for snapshot in (before, after):
        if (snapshot.get("source", {}).get("head") != app or snapshot.get("source", {}).get("dirty") is not False
                or len(snapshot.get("inventory", [])) != 16 or not snapshot.get("invariants")
                or any(v != 0 for v in snapshot["invariants"].values())):
            raise ValueError("QUALIFICATION_SNAPSHOT_REQUIRED")
    if (before.get("seededFieldsMatch") is not True or not before.get("seedComparison")
            or any(row.get("matches") is not True for row in before["seedComparison"])
            or before.get("indexSha256") != after.get("indexSha256")
            or not re.fullmatch(r"[a-f0-9]{64}", before.get("indexSha256", ""))):
        raise ValueError("QUALIFICATION_BASELINE_OR_INDEX_NOT_REVIEWABLE")
    if (transport.get("metrics", {}).get("checks", {}).get("fails") != 0
            or transport.get("metrics", {}).get("checks", {}).get("passes", 0) < 1
            or transport.get("metrics", {}).get("http_reqs", {}).get("count", 0) < 1
            or transport.get("metrics", {}).get("http_req_failed", {}).get("value") != 0):
        raise ValueError("QUALIFICATION_TRANSPORT_NOT_PASS")
    if (review.get("kind") != "OWNER_QUALIFICATION_REVIEW"
            or review.get("status") != "ACCEPTED_FOR_CAMPAIGN_TELEMETRY"
            or not isinstance(review.get("reviewedBy"), str) or not review["reviewedBy"].strip()
            or review.get("applicationSha") != app or review.get("engineId") != engine["id"]
            or review.get("evidenceSha256") != {k: v for k, v in hashes.items() if k != "review"}
            or review.get("fullNfrAccepted") is not False):
        raise ValueError("BOUND_QUALIFICATION_REVIEW_REQUIRED")
    if departures["count"]:
        expected = {**departures, "captureSha256": hashes["monitor"], "hostTotalsAndRoleCgroupsReviewed": True}
        if review.get("hostDepartureReview") != expected:
            raise ValueError("EXPLICIT_BOUND_HOST_DEPARTURE_REVIEW_REQUIRED")
    return {"kind": "BOUND_ACTUAL_QUALIFICATION_FOR_TELEMETRY", "evidenceSha256": hashes,
            "reviewedBy": review["reviewedBy"], "applicationSha": app,
            "independentPeerClaimed": review.get("independentPeerClaimed") is True,
            "qualificationOmissionsPreserved": q["omissions"], "hostDepartures": departures,
            "scope": "Telemetry only. Each run still requires clean/reset/index/pool/steady coverage and resource review; no automatic NFR PASS."}


def main(config_file, output_file):
    config_bytes = read_private(config_file)
    c = json.loads(config_bytes)
    profile = capture_profile(c)
    multi_cgroup = role_cgroups.validate_config(c)
    if type(c.get("intervalMs")) is not int or not 1000 <= c["intervalMs"] <= 10000:
        raise ValueError("BOUNDED_INTERVAL_REQUIRED")
    if not multi_cgroup and (type(c.get("sutPid")) is not int or c["sutPid"] < 2 or type(c.get("sutStartTicks")) is not int):
        raise ValueError("SUT_INSTANCE_REQUIRED")
    container_roles = ["db", "generator", "sut"] if multi_cgroup else ["db", "generator"]
    for role in container_roles:
        if not re.fullmatch(r"edutrack-s7-[a-z0-9-]{1,80}", c[role]["container"]):
            raise ValueError("ISOLATED_TEST_CONTAINER_REQUIRED")
    if not re.fullmatch(r"/tmp/tu-proc-probe-[a-z0-9-]{1,80}", c["db"]["probePath"]) or c["generator"]["probePath"] != "/tu-proc-probe":
        raise ValueError("FIXED_METADATA_PROBE_PATH_REQUIRED")
    if multi_cgroup and c["sut"]["probePath"] != "/tu-proc-probe":
        raise ValueError("FIXED_METADATA_PROBE_PATH_REQUIRED")
    if not Path(c["binaryPath"]).is_absolute():
        raise ValueError("ABSOLUTE_PROBE_PATH_REQUIRED")
    binary = Path(c["binaryPath"]).resolve(strict=True)
    if hashlib.sha256(binary.read_bytes()).hexdigest() != c["binarySha256"]:
        raise ValueError("PROBE_BINARY_MISMATCH")
    source_files = [Path(__file__).resolve(), Path(role_cgroups.__file__).resolve()]
    source_hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in source_files}
    env = os.environ.copy()
    for name in ["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"]:
        env.pop(name, None)

    def run(argv):
        return json.loads(subprocess.check_output(argv, env=env, timeout=5, stderr=subprocess.DEVNULL))

    def docker(*args):
        return run(["docker", "--host=unix:///var/run/docker.sock", *args])

    identities = {role: docker("inspect", "--format", DOCKER_FORMAT, c[role]["container"]) for role in container_roles}
    for role, value in identities.items():
        if not value["running"] or value["id"] != c[role]["containerId"] or value["startedAt"] != c[role]["startedAt"]:
            raise ValueError("CONTAINER_INSTANCE_MISMATCH")
    info = docker("info", "--format", '{"id":{{json .ID}},"cpus":{{json .NCPU}},"memoryBytes":{{json .MemTotal}},"driver":{{json .CgroupDriver}},"version":{{json .CgroupVersion}},"warnings":{{json .Warnings}}}')
    reviewed_qualification = campaign_evidence(c, source_hashes, info, identities)
    if multi_cgroup:
        if str(info["version"]) != "2" or info["driver"] not in ("cgroupfs", "systemd"):
            raise ValueError("ENFORCED_CGROUP_V2_DRIVER_REQUIRED")
        for role in container_roles:
            args = ["docker", "--host=unix:///var/run/docker.sock", "exec"]
            if role == "db":
                args += ["--user", "postgres"]
            digest = subprocess.check_output(args + [c[role]["container"], "sha256sum", c[role]["probePath"]],
                                            env=env, timeout=5, stderr=subprocess.DEVNULL).decode().split()
            if not digest or digest[0] != c["binarySha256"]:
                raise ValueError("CONTAINER_PROBE_BINARY_MISMATCH")
    output = private_path(output_file)
    fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    samples, omissions = [], set()
    cgroup_pins, role_pins = {}, {}
    started = time.monotonic()
    def write_report(value):
        data = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()
        with os.fdopen(os.dup(fd), "wb") as stream:
            stream.write(data)
            stream.flush()
    try:
        while True:
            sample_start = time.monotonic()
            record = {"startedAt": utc(), "elapsedMs": (sample_start - started) * 1000}
            roles = {}
            for role in container_roles:
                current = docker("inspect", "--format", DOCKER_FORMAT, c[role]["container"])
                keys = ["id", "startedAt", "image", "pid"] if multi_cgroup else ["id", "startedAt", "image"]
                if not current["running"] or any(current[k] != identities[role][k] for k in keys):
                    raise ValueError("CONTAINER_RESTARTED_OR_REPLACED")
                user = ["--user", "postgres"] if role == "db" else []
                expected_name = {"db": "postgres", "generator": "k6", "sut": "node"}[role]
                roles[role] = docker("exec", *user, c[role]["container"], c[role]["probePath"], "--root", "1", "--expected-name", expected_name)
                if multi_cgroup:
                    root = next(p for p in roles[role]["processes"] if p["pid"] == 1)
                    instance = (root["name"], root["startTicks"], roles[role]["bootId"], roles[role]["pidNamespace"])
                    if role_pins.setdefault(role, instance) != instance:
                        raise ValueError("ROLE_PROCESS_INSTANCE_CHANGED")
            if not multi_cgroup:
                roles["sut"] = run([str(binary), "--root", str(c["sutPid"]), "--expected-name", "node"])
                root = next(p for p in roles["sut"]["processes"] if p["pid"] == c["sutPid"])
                if root["startTicks"] != c["sutStartTicks"]:
                    raise ValueError("SUT_PID_REUSED")
            host = run([str(binary), "--all"])
            binding = bind_roles(host, roles)
            record.update(roles=roles, hostProcesses=host, partition=binding, host=cgroup_host())
            if host["censusErrors"]:
                omissions.add("HOST_PROCESS_CENSUS_INCOMPLETE")
            if multi_cgroup:
                record["cgroupProof"] = role_cgroups.prove(c, host, roles, binding, identities, cgroup_pins)
                omissions.update(record["cgroupProof"]["omissions"])
            else:
                for role, bound in binding["bindings"].items():
                    for p in host["processes"]:
                        if p["pid"] in bound["hostTreePids"] and p.get("cgroupMembership") != record["host"]["membership"]:
                            omissions.add(role + ":SHARED_HOST_CGROUP_MEMBERSHIP_NOT_CONFIRMED")
            record["vus"] = jsonl_point(c["k6JsonFile"], "vus")
            record["pool"] = jsonl_point(c["poolSampleFile"], "pool")
            for e in binding["errors"]:
                omissions.add(e)
            for role, snap in roles.items():
                if snap["censusErrors"]:
                    omissions.add(role + ":CENSUS_INCOMPLETE")
                if not snap["summary"]["pssComplete"]:
                    omissions.add(role + ":PSS_INCOMPLETE_RSS_SUM_ONLY")
            if not multi_cgroup and not record["host"]["effectiveVisibleUpperBounds"]["completeForVisibleAncestors"]:
                omissions.add("HOST_VISIBLE_CGROUP_ANCESTORS_INCOMPLETE")
            for field in ["vus", "pool"]:
                if record[field]["status"] != "OBSERVED":
                    omissions.add(field.upper() + ":NOT_FRESH")
            if samples:
                record["roleCpuDelta"] = {role: role_delta(samples[-1]["roles"][role], roles[role], os.sysconf("SC_CLK_TCK")) for role in roles}
                for role, delta in record["roleCpuDelta"].items():
                    if delta["status"] != "OBSERVED":
                        omissions.add(role + ":CPU_DELTA_UNAVAILABLE")
            record["finishedAt"] = utc()
            record["sampleDurationMs"] = (time.monotonic() - sample_start) * 1000
            samples.append(record)
            elapsed = time.monotonic() - started
            if elapsed >= c["durationSeconds"]:
                break
            time.sleep(min(c["intervalMs"] / 1000, c["durationSeconds"] - elapsed))
        if any(hashlib.sha256(p.read_bytes()).hexdigest() != source_hashes[p.name] for p in source_files):
            raise ValueError("COLLECTOR_SOURCE_CHANGED")
        report = {"version": 1, "kind": profile["kind"], "measurementPurpose": profile["purpose"], "status": "CAPTURED_PEER_REVIEW_REQUIRED", "recordedAt": utc(),
                  "layout": c.get("layout", "legacy-shared-membership"),
                  "collectorSourceSha256": source_hashes,
                  "durationRequestedSeconds": c["durationSeconds"], "intervalRequestedMs": c["intervalMs"], "configSha256": hashlib.sha256(config_bytes).hexdigest(),
                  "probeBinarySha256": c["binarySha256"], "docker": info, "containerIdentities": identities,
                  "reviewedQualification": reviewed_qualification,
                  "declaredPerRoleLimitsAreNotEffective": info["driver"] == "none", "samples": samples, "omissions": sorted(omissions), "fullCampaignAllowed": False,
                  "limitations": ["Bounded telemetry only; no automatic resource validity, reset verification or NFR-05 acceptance.",
                                  "All visible cgroup ancestors are read; ancestors outside the cgroup namespace cannot be observed. Limits are upper bounds, not dedicated CPU/free RAM.",
                                  "Non-atomic namespace and host process snapshots have explicit time spans; process-set changes and missing/ambiguous mappings remain omissions.",
                                  "RSS sums double-count shared pages. PSS is proportional attribution. Unknown PSS is not zero; no host memory is assigned to DB.",
                                  "Host/background includes measurement overhead. No exact memory residual or CPU host-minus-role subtraction is claimed.",
                                  "No sampling can see every transient process between samples; review departures, reaping races and actual timing/gaps.",
                                  "Pool queue depth is not connection wait latency. No daemon, grants, pool, index or workload is changed."]}
        if reviewed_qualification is not None:
            # Do not emit the legacy, ambiguous fullCampaignAllowed field for
            # the new profile: the bound review permits capture, never NFR PASS.
            report.pop("fullCampaignAllowed")
            report.update(campaignCaptureAuthorized=True, fullNfrAccepted=False)
        write_report(report)
        summary = {"status": report["status"], "samples": len(samples), "omissions": report["omissions"]}
        summary.update({"fullCampaignAllowed": False} if reviewed_qualification is None
                       else {"campaignCaptureAuthorized": True, "fullNfrAccepted": False})
        print(json.dumps(summary))
    except Exception:
        write_report({"status": "CAPTURE_FAILED", "layout": c.get("layout", "legacy-shared-membership"),
                      "collectorSourceSha256": source_hashes, "configSha256": hashlib.sha256(config_bytes).hexdigest(),
                      "fullCampaignAllowed": False, "samplesCollected": len(samples), "samples": samples, "omissions": sorted(omissions), "detailsPrivate": True})
        raise
    finally:
        os.close(fd)


if __name__ == "__main__":
    try:
        if len(sys.argv) != 3:
            raise ValueError("PRIVATE_CONFIG_AND_NEW_OUTPUT_REQUIRED")
        main(*sys.argv[1:])
    except Exception:
        print("PROCESS_QUALIFICATION_FAILED; private input/diagnostics omitted", file=sys.stderr)
        sys.exit(1)
