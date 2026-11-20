import json
import os
from pathlib import Path
import tempfile
import unittest
import monitor


def p(pid, parent, name, start, ns=None):
    return {"pid": pid, "ppid": parent, "name": name, "startTicks": start,
            "namespacePids": ns or [pid], "rssBytes": 100, "pssBytes": 50, "userTicks": 10, "systemTicks": 2}


def role(items, root=1):
    return {"processes": items, "rootPid": root, "rootInstanceStable": True}


class ResourceControls(unittest.TestCase):
    def test_visible_ancestor_minimum_not_leaf_declaration(self):
        b = monitor.upper_bounds([{"cpuMax": "200000 100000", "memoryMax": "8589934592"},
                                  {"cpuMax": "100000 100000", "memoryMax": "4294967296"}])
        self.assertEqual(b["cpuQuotaUpperBoundCores"], 1)
        self.assertEqual(b["memoryUpperBoundBytes"], 4294967296)
        self.assertTrue(b["completeForVisibleAncestors"])

    def test_unknown_limit_not_converted_to_unlimited_or_zero(self):
        b = monitor.upper_bounds([{"cpuMax": None, "memoryMax": "max"}])
        self.assertFalse(b["completeForVisibleAncestors"])
        self.assertIsNone(b["cpuQuotaUpperBoundCores"])
        self.assertIsNone(b["memoryUpperBoundBytes"])

    def test_container_namespace_pid_is_joined_to_verified_host_instance(self):
        host = {"processes": [p(100, 9, "postgres", 10, [100, 1]), p(101, 100, "postgres", 11, [101, 2]), p(9, 0, "dockerd", 1)]}
        roles = {"db": role([p(1, 0, "postgres", 10), p(2, 1, "postgres", 11)])}
        b = monitor.bind_roles(host, roles)
        self.assertEqual(b["errors"], [])
        self.assertEqual(b["bindings"]["db"]["hostRootPid"], 100)
        self.assertEqual(b["bindings"]["db"]["hostTreePids"], [100, 101])
        self.assertEqual(b["background"]["pids"], [9])

    def test_reused_host_pid_does_not_match_by_pid_number(self):
        host = {"processes": [p(1, 0, "postgres", 999)]}
        b = monitor.bind_roles(host, {"db": role([p(1, 0, "postgres", 10)])})
        self.assertIn("db:HOST_ROOT_MAPPING_UNAVAILABLE_OR_AMBIGUOUS", b["errors"])

    def test_new_worker_between_censuses_is_recorded(self):
        host = {"processes": [p(100, 0, "postgres", 10, [100, 1]), p(101, 100, "postgres", 11, [101, 2])]}
        b = monitor.bind_roles(host, {"db": role([p(1, 0, "postgres", 10)])})
        self.assertIn("db:PROCESS_SET_CHANGED_BETWEEN_SOURCES", b["errors"])

    def test_background_partial_pss_is_not_total_memory(self):
        unknown = p(9, 0, "background", 1)
        unknown["pssBytes"] = None
        b = monitor.bind_roles({"processes": [unknown]}, {})["background"]
        self.assertFalse(b["pssComplete"])
        self.assertEqual(b["pssObservedProcesses"], 0)
        self.assertEqual(b["rssSumBytes"], 100)

    def test_root_reuse_or_reaping_race_does_not_become_zero_cpu(self):
        def s(start, cpu, stamp):
            return {**role([p(1, 0, "k6", start)]), "summary": {"lifetimeTicksWithWaitedChildren": cpu}, "finishedAt": stamp}
        a = s(10, 100, "2026-11-19T00:00:00+00:00")
        b = s(20, 200, "2026-11-19T00:00:01+00:00")
        self.assertIsNone(monitor.role_delta(a, b, 100)["cpuTicksDelta"])
        b = s(10, 90, "2026-11-19T00:00:01+00:00")
        self.assertEqual(monitor.role_delta(a, b, 100)["status"], "NON_ATOMIC_COUNTER_OR_CLOCK")

    def test_guarded_private_source_is_exact_and_symlink_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory)
            parent.chmod(0o700)
            file = parent / "input.json"
            raw = '{"name":"Khóa học"}\r\n'.encode()
            file.write_bytes(raw)
            file.chmod(0o600)
            self.assertEqual(monitor.read_private(str(file)), raw)
            link = parent / "link.json"
            link.symlink_to(file)
            with self.assertRaises(OSError):
                monitor.read_private(str(link))
            file.chmod(0o644)
            with self.assertRaises(ValueError):
                monitor.read_private(str(file))

    def test_future_or_missing_vu_point_never_becomes_observed(self):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory)
            parent.chmod(0o700)
            file = parent / "k6.jsonl"
            file.write_text(json.dumps({"type": "Point", "metric": "vus", "data": {"time": "2099-01-01T00:00:00Z", "value": 10}}) + "\n")
            file.chmod(0o600)
            self.assertEqual(monitor.jsonl_point(str(file), "vus", 0)["status"], "STALE_OR_FUTURE")
            file.write_text("{}\n")
            self.assertEqual(monitor.jsonl_point(str(file), "vus", 0)["status"], "UNAVAILABLE")


if __name__ == "__main__":
    unittest.main()
