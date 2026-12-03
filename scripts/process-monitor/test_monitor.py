from unittest.mock import patch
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

    def test_fresh_vu_point_survives_dense_http_metric_output(self):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory); parent.chmod(0o700)
            file = parent / "dense-k6.jsonl"
            point = {"type": "Point", "metric": "vus", "data": {"time": "2026-12-03T00:00:00Z", "value": 1000}}
            http = json.dumps({"type": "Point", "metric": "http_req_duration", "data": {
                "time": "2026-12-03T00:00:00Z", "value": 10, "tags": {"name": "course_progress_read", "padding": "x" * 200}}}) + "\n"
            file.write_text(json.dumps(point) + "\n" + http * 10000); file.chmod(0o600)
            self.assertGreater(file.stat().st_size, 1024 * 1024)
            now = monitor.dt.datetime.fromisoformat("2026-12-03T00:00:01+00:00").timestamp() * 1000
            result = monitor.jsonl_point(str(file), "vus", now)
            self.assertEqual(result["status"], "OBSERVED")
            self.assertEqual(result["value"], 1000)
            self.assertEqual(result["ageMs"], 1000)

    def test_private_tail_reads_initial_eof_while_writer_appends(self):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory); parent.chmod(0o700)
            file = parent / "growing.jsonl"; file.write_bytes(b"abcdefgh1234"); file.chmod(0o600)
            read = monitor.os.read
            def append_after_read(fd, count):
                value = read(fd, count)
                with file.open("ab") as writer:
                    writer.write(b"new producer bytes")
                return value
            with patch.object(monitor.os, "read", side_effect=append_after_read):
                self.assertEqual(monitor.read_private(str(file), tail=8), b"efgh1234")

    def test_private_tail_rejects_truncation_after_observed_eof(self):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory); parent.chmod(0o700)
            file = parent / "truncated.jsonl"; file.write_bytes(b"abcdefgh"); file.chmod(0o600)
            with patch.object(monitor.os, "read", return_value=b""):
                with self.assertRaisesRegex(ValueError, "TRUNCATED"):
                    monitor.read_private(str(file), tail=8)

    def test_live_point_clock_is_taken_after_stream_read(self):
        # The stream can contain a point written after the sample began.
        stamp = "2026-12-03T00:00:01Z"
        point = json.dumps({"capturedAt": stamp, "totalCount": 5, "idleCount": 1, "waitingCount": 2, "poolMax": 5}).encode()
        completed = monitor.dt.datetime.fromisoformat("2026-12-03T00:00:01.500+00:00").timestamp()
        with patch.object(monitor, "read_private", return_value=point), patch.object(monitor.time, "time", return_value=completed):
            result = monitor.jsonl_point("unused", "pool")
        self.assertEqual(result["status"], "OBSERVED")
        self.assertEqual(result["ageMs"], 500)

    def test_partial_utf8_tail_line_does_not_hide_next_complete_point(self):
        point = json.dumps({"type": "Point", "metric": "vus", "data": {"time": "2026-12-03T00:00:00Z", "value": 1000}}).encode()
        now = monitor.dt.datetime.fromisoformat("2026-12-03T00:00:01+00:00").timestamp()*1000
        with patch.object(monitor, "read_private", return_value=b"\x80partial\n"+point+b"\n"):
            result = monitor.jsonl_point("unused", "vus", now)
        self.assertEqual(result["status"], "OBSERVED")
        self.assertEqual(result["value"], 1000)


class CampaignCaptureControls(unittest.TestCase):
    def test_qualification_stays_capped_at_thirty(self):
        self.assertEqual(monitor.capture_profile({"version": 1, "purpose": "qualification", "durationSeconds": 30})["maximumDurationSeconds"], 30)
        with self.assertRaises(ValueError):
            monitor.capture_profile({"version": 1, "purpose": "qualification", "durationSeconds": 31})

    def test_campaign_accepts_workload_window_and_hard_cap(self):
        for duration in [390, 450, 600]:
            actual = monitor.capture_profile({"version": 1, "purpose": "campaign", "durationSeconds": duration})
            self.assertEqual(actual["kind"], "SHARED_HOST_PROCESS_TREE_CAMPAIGN_CAPTURE")
            self.assertEqual(actual["maximumDurationSeconds"], 600)
        for duration in [0, -1, 601]:
            with self.assertRaises(ValueError):
                monitor.capture_profile({"version": 1, "purpose": "campaign", "durationSeconds": duration})

    def test_duration_rejects_bool_float_and_string(self):
        for purpose in ["qualification", "campaign"]:
            for duration in [True, False, 30.0, "390", None]:
                with self.assertRaises(ValueError):
                    monitor.capture_profile({"version": 1, "purpose": purpose, "durationSeconds": duration})

    def test_unknown_profile_or_schema_never_falls_back(self):
        for purpose in ["run", "production", None, {}]:
            with self.assertRaises(ValueError):
                monitor.capture_profile({"version": 1, "purpose": purpose, "durationSeconds": 20})
        for version in [0, 2, True, "1"]:
            with self.assertRaises(ValueError):
                monitor.capture_profile({"version": version, "purpose": "campaign", "durationSeconds": 20})

    def test_campaign_mock_capture_is_distinct_and_cannot_certify_load(self):
        import hashlib
        import contextlib
        import io
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as directory:
            private = Path(directory)
            private.chmod(0o700)
            binary = private / "probe"
            binary.write_bytes(b"mock-only-probe")
            identities = {r: {"id": r, "image": "test", "pid": 1, "startedAt": "fixed", "running": True} for r in ["db", "generator"]}
            config = {"version": 1, "purpose": "campaign", "durationSeconds": 390, "intervalMs": 2000,
                      "binaryPath": str(binary), "binarySha256": hashlib.sha256(binary.read_bytes()).hexdigest(),
                      "sutPid": 3, "sutStartTicks": 30, "k6JsonFile": "mock", "poolSampleFile": "mock"}
            for r in ["db", "generator"]:
                config[r] = {"container": "edutrack-s7-" + r, "containerId": r, "startedAt": "fixed",
                             "probePath": "/tmp/tu-proc-probe-test" if r == "db" else "/tu-proc-probe"}
            cfg = private / "config.json"
            cfg.write_text(json.dumps(config))
            cfg.chmod(0o600)
            proc = {"db": p(1, 0, "postgres", 10), "generator": p(2, 0, "k6", 20), "sut": p(3, 0, "node", 30)}
            def command(argv, **kwargs):
                if "inspect" in argv:
                    result = identities["db" if argv[-1].endswith("db") else "generator"]
                elif "info" in argv:
                    result = {"driver": "none", "version": "2"}
                elif "--all" in argv:
                    result = {"processes": list(proc.values()), "censusErrors": []}
                else:
                    r = "db" if "postgres" in argv else "generator" if "k6" in argv else "sut"
                    result = {**role([proc[r]], root=proc[r]["pid"]), "summary": {"pssComplete": True}, "censusErrors": []}
                return json.dumps(result).encode()
            host = {"membership": "0::/", "effectiveVisibleUpperBounds": {"completeForVisibleAncestors": True}}
            output = private / "capture.json"
            with patch.object(monitor.subprocess, "check_output", side_effect=command), patch.object(monitor, "cgroup_host", return_value=host), patch.object(monitor, "jsonl_point", return_value={"status": "OBSERVED"}), patch.object(monitor.time, "monotonic", side_effect=[0, 0, 391, 391]), contextlib.redirect_stdout(io.StringIO()):
                monitor.main(str(cfg), str(output))
            report = json.loads(output.read_text())
            self.assertEqual(report["kind"], "SHARED_HOST_PROCESS_TREE_CAMPAIGN_CAPTURE")
            self.assertEqual(report["measurementPurpose"], "campaign")
            self.assertFalse(report["fullCampaignAllowed"])
            # The default layout still records unequal memberships; it must not
            # fall through to the new multi-cgroup proof implicitly.
            self.assertIn("db:SHARED_HOST_CGROUP_MEMBERSHIP_NOT_CONFIRMED", report["omissions"])
            self.assertNotIn("monitoringValid", report)
            self.assertNotIn("fixtureResetVerified", report)
            self.assertEqual(output.stat().st_mode & 0o777, 0o600)

    def test_invalid_campaign_rejected_before_file_or_docker_access(self):
        from unittest.mock import patch
        with patch.object(monitor, "read_private", return_value=b'{"version":1,"purpose":"campaign","durationSeconds":601}'), patch.object(monitor.subprocess, "check_output") as child:
            with self.assertRaisesRegex(ValueError, "BOUNDED_CAPTURE_PROFILE_REQUIRED"):
                monitor.main("unused", "unused")
            child.assert_not_called()


if __name__ == "__main__":
    unittest.main()
