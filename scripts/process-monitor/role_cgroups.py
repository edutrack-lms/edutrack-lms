"""Explicit cgroup-v2 multi-container qualification proof; no writes or acceptance.

Legacy equal-membership validation remains in monitor.py. This module supports
only a full visible cgroup2 mount root and pinned Docker container role leaves.
"""
import os
from pathlib import Path, PurePosixPath
import posixpath
import re


LAYOUT = "per-role-cgroup-v1"
CAMPAIGN_LAYOUT = "per-role-cgroup-campaign-v1"
ROLES = ("db", "generator", "sut")


def membership(value):
    if not isinstance(value, str) or not value.startswith("0::/") or value.count("\n"):
        raise ValueError("UNIFIED_MEMBERSHIP_REQUIRED")
    group = value[3:]
    if (posixpath.normpath(group) != group or "\\" in group or
            any(ord(c) < 32 for c in group) or group.startswith("//")):
        raise ValueError("CANONICAL_MEMBERSHIP_REQUIRED")
    return group


def validate_config(config):
    layout = config.get("layout", "legacy-shared-membership")
    if layout == "legacy-shared-membership":
        return False
    if layout == CAMPAIGN_LAYOUT:
        if config.get("purpose") != "campaign" or not isinstance(config.get("qualificationEvidence"), dict):
            raise ValueError("REVIEWED_QUALIFICATION_EVIDENCE_REQUIRED")
    elif layout != LAYOUT or config["purpose"] != "qualification":
        raise ValueError("QUALIFICATION_LAYOUT_REQUIRED")
    pin = config.get("topology", {})
    for key in ("collectorBootId", "collectorPidNamespace", "collectorCgroupNamespace"):
        if not isinstance(pin.get(key), str) or not pin[key]:
            raise ValueError("COLLECTOR_TOPOLOGY_PIN_REQUIRED")
    groups = [membership(pin.get("memberships", {}).get(r)) for r in ROLES]
    for i, left in enumerate(groups):
        if any(left == right or left.startswith(right + "/") or right.startswith(left + "/")
               for right in groups[i + 1:]):
            raise ValueError("DISJOINT_ROLE_CGROUPS_REQUIRED")
    for r, group in zip(ROLES, groups):
        ident = config.get(r, {}).get("containerId", "")
        if not re.fullmatch(r"[a-f0-9]{64}", ident) or not re.search(r"(?<![a-f0-9])" + ident + r"(?![a-f0-9])", group):
            raise ValueError("CONTAINER_CGROUP_ID_BINDING_REQUIRED")
    return True


def cgroup_mount(text):
    entries = [line for line in text.splitlines() if " - cgroup2 " in line]
    if len(entries) != 1:
        raise ValueError("SINGLE_CGROUP2_MOUNT_REQUIRED")
    fields = entries[0].split(" - ", 1)[0].split()
    if len(fields) < 6 or fields[3] != "/" or "\\" in fields[4]:
        raise ValueError("FULL_CGROUP2_ROOT_REQUIRED")
    mount = Path(fields[4])
    if not mount.is_absolute() or mount.resolve(strict=True) != mount:
        raise ValueError("CANONICAL_CGROUP_MOUNT_REQUIRED")
    return mount


def cpu_count(value):
    if not isinstance(value, str) or not value:
        raise ValueError("CPUSET_NOT_OBSERVED")
    end_before, count = -1, 0
    for segment in value.split(","):
        if not re.fullmatch(r"[0-9]+(?:-[0-9]+)?", segment):
            raise ValueError("CPUSET_INVALID")
        pair = segment.split("-")
        lo, hi = int(pair[0]), int(pair[-1])
        if lo <= end_before or hi < lo:
            raise ValueError("CPUSET_INVALID")
        count += hi - lo + 1
        end_before = hi
    return count


def scope(group, mount, pins):
    """Read leaf through actual visible root; absent root max files are explicit.

    cpu.max and memory max/current/events are non-root cgroup-v2 interfaces.
    Missing non-root files and read failures remain errors, never unlimited.
    """
    current = mount / group.lstrip("/")
    ancestors, errors, quota, memory, cpus, leaf_pids = [], [], [], [], [], None
    for _ in range(64):
        if current.resolve(strict=True) != current or not current.is_relative_to(mount):
            raise ValueError("CGROUP_PATH_ESCAPE_OR_SYMLINK")
        before = current.stat()
        identity = [before.st_dev, before.st_ino]
        old = pins.setdefault(str(current), identity)
        if old != identity:
            raise ValueError("CGROUP_INSTANCE_CHANGED")
        root = current == mount
        row = {"path": str(current), "identity": identity, "rootBoundary": root, "readErrors": []}
        for name in ("cpu.max", "memory.max", "cpu.stat", "memory.current", "memory.events",
                     "cpuset.cpus.effective", "cpu.pressure", "memory.pressure", "cgroup.procs"):
            try:
                value = (current / name).read_text().strip()
            except FileNotFoundError:
                value = None
                if root and name in ("cpu.max", "memory.max", "memory.current", "memory.events"):
                    row[name + ".absence"] = "NON_ROOT_INTERFACE_NOT_APPLICABLE_AT_VISIBLE_ROOT"
                else:
                    row["readErrors"].append(name + ":NOT_FOUND")
            except OSError:
                value = None
                row["readErrors"].append(name + ":UNREADABLE")
            if name == "cgroup.procs":
                if value is not None and all(x.isdigit() for x in value.split()):
                    processes = {int(x) for x in value.split()}
                    row["processCount"] = len(processes)
                    if len(ancestors) == 0:
                        leaf_pids = processes
                else:
                    row["readErrors"].append("cgroup.procs:INVALID_OR_MISSING")
                continue
            row[name] = value
            if name == "cpu.max" and value is not None:
                if not re.fullmatch(r"(?:max|[1-9][0-9]*) [1-9][0-9]*", value):
                    row["readErrors"].append("cpu.max:INVALID")
                elif not value.startswith("max "):
                    q, period = map(int, value.split()); quota.append(q / period)
            if name == "memory.max" and value is not None:
                if value == "max":
                    pass
                elif re.fullmatch(r"[1-9][0-9]*", value):
                    memory.append(int(value))
                else:
                    row["readErrors"].append("memory.max:INVALID")
            if name == "cpuset.cpus.effective":
                try:
                    cpus.append(cpu_count(value))
                except ValueError:
                    row["readErrors"].append("cpuset:NOT_OBSERVED_OR_INVALID")
        after = current.stat()
        if [after.st_dev, after.st_ino] != identity:
            raise ValueError("CGROUP_INSTANCE_CHANGED_DURING_READ")
        errors.extend(str(current) + ":" + e for e in row["readErrors"])
        ancestors.append(row)
        if root:
            break
        current = current.parent
    else:
        raise ValueError("CGROUP_DEPTH_LIMIT")
    return {"membership": "0::" + group, "ancestors": ancestors,
            "effectiveVisibleUpperBounds": {"cpuQuotaUpperBoundCores": min(quota) if quota else None,
              "cpuSetUpperBoundCores": min(cpus) if cpus else None,
              "cpuUpperBoundCores": min(quota + cpus) if quota or cpus else None,
              "memoryUpperBoundBytes": min(memory) if memory else None,
              "completeForVisibleAncestors": not errors, "errors": errors,
              "scope": "Visible cgroup2 hierarchy only; not reserved/free capacity; outside-VM ancestors unobservable."}}, leaf_pids


def prove(config, host, roles, binding, identities, pins, mountinfo=None):
    """All PID/start/NSpid joins must have succeeded before group proofs count."""
    mount = cgroup_mount(mountinfo if mountinfo is not None else Path("/proc/self/mountinfo").read_text())
    pin = config["topology"]
    omissions, scopes = set(), {}
    if (host.get("bootId") != pin["collectorBootId"] or host.get("pidNamespace") != pin["collectorPidNamespace"]
            or os.readlink("/proc/self/ns/cgroup") != pin["collectorCgroupNamespace"]):
        raise ValueError("COLLECTOR_CONTEXT_CHANGED")
    collector_group = membership(Path("/proc/self/cgroup").read_text().strip())
    by_pid = {p["pid"]: p for p in host["processes"]}
    groups = [collector_group]
    for role in ROLES:
        group = membership(pin["memberships"][role]); groups.append(group)
        if collector_group == group or collector_group.startswith(group + "/"):
            raise ValueError("COLLECTOR_INSIDE_ROLE_CGROUP")
        snap, joined, ident = roles[role], binding["bindings"].get(role), identities[role]
        if snap.get("bootId") != host.get("bootId"):
            omissions.add(role + ":BOOT_ID_MISMATCH")
        if not joined or not joined["sameObservedProcessSet"]:
            omissions.add(role + ":CGROUP_PROOF_WITHOUT_COMPLETE_PID_MAPPING"); continue
        if ident.get("pid") != joined["hostRootPid"]:
            omissions.add(role + ":DOCKER_PID_DISAGREES_WITH_VERIFIED_JOIN")
        root_proc = by_pid[joined["hostRootPid"]]
        if membership(root_proc.get("cgroupMembership")) != group:
            omissions.add(role + ":PINNED_ROOT_MEMBERSHIP_CHANGED")
        for pid in joined["hostTreePids"]:
            actual = membership(by_pid[pid].get("cgroupMembership"))
            if actual != group and not actual.startswith(group + "/"):
                omissions.add(role + ":WORKER_OUTSIDE_PINNED_CGROUP"); continue
            if actual not in scopes:
                scopes[actual], pids = scope(actual, mount, pins)
                scopes[actual]["_pids"] = pids
            if pid not in (scopes[actual]["_pids"] or set()):
                omissions.add(role + ":PID_NOT_IN_OBSERVED_CGROUP_PROCS")
    # Include collector overhead in shared envelope; never subtract it from roles.
    shared = posixpath.commonpath(groups)
    for group in (collector_group, shared):
        if group not in scopes:
            scopes[group], _ = scope(group, mount, pins)
    for group, value in scopes.items():
        value.pop("_pids", None)
        if not value["effectiveVisibleUpperBounds"]["completeForVisibleAncestors"]:
            omissions.add("CGROUP:" + group + ":ANCESTOR_OBSERVATION_INCOMPLETE")
    return {"layout": config.get("layout", LAYOUT), "roleMemberships": pin["memberships"], "collectorMembership": "0::" + collector_group,
            "sharedVisibleAncestor": shared, "scopes": scopes,
            "claims": "PID and cgroup proof only; same host is not equal leaf, reserved resources, valid reset or NFR acceptance.",
            "omissions": sorted(omissions)}
