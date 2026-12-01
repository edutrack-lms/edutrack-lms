import contextlib
import copy
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import monitor
import role_cgroups as cg


class RoleCgroupControls(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.mount = Path(self.tmp.name) / "cgroup"
        self.mount.mkdir()
        ids = dict(zip(cg.ROLES, ("a" * 64, "b" * 64, "c" * 64)))
        self.groups = {r: "/docker/" + ids[r] for r in cg.ROLES}
        self.config = {"layout": cg.LAYOUT, "purpose": "qualification", "topology": {
            "collectorBootId": "one-boot", "collectorPidNamespace": "pid:[123]",
            "collectorCgroupNamespace": "cgroup:[456]",
            "memberships": {r: "0::" + g for r, g in self.groups.items()}}}
        self.identities, self.roles, self.binding = {}, {}, {"bindings": {}}
        self.host = {"bootId": "one-boot", "pidNamespace": "pid:[123]", "processes": []}
        for i, role in enumerate(cg.ROLES, 10):
            self.config[role] = {"containerId": ids[role]}
            self.identities[role] = {"pid": i}
            self.roles[role] = {"bootId": "one-boot"}
            self.host["processes"].append({"pid": i, "cgroupMembership": "0::" + self.groups[role]})
            self.binding["bindings"][role] = {"sameObservedProcessSet": True, "hostRootPid": i, "hostTreePids": [i]}
        for group in ("/", "/docker", "/docker/collector", *self.groups.values()):
            self.make_group(group)
        for role in cg.ROLES:
            (self.mount / self.groups[role].lstrip("/") / "cgroup.procs").write_text(str(self.identities[role]["pid"]))
        self.mountinfo = "1 0 0:1 / " + str(self.mount) + " rw - cgroup2 cgroup rw"
        self.pins = {}

    def make_group(self, group):
        directory = self.mount / group.lstrip("/")
        directory.mkdir(parents=True, exist_ok=True)
        files = {"cpu.stat": "usage_usec 100\nnr_throttled 2\nthrottled_usec 5", "memory.current": "1234",
                 "memory.events": "oom 0", "cpuset.cpus.effective": "0-11", "cpu.pressure": "some avg10=0.00",
                 "memory.pressure": "some avg10=0.00", "cgroup.procs": ""}
        if group != "/":
            files.update({"cpu.max": "max 100000", "memory.max": "max"})
        for name, value in files.items():
            (directory / name).write_text(value)

    def prove(self):
        read_text = Path.read_text
        readlink = os.readlink
        def read(p, *args, **kwargs):
            return "0::/docker/collector\n" if str(p) == "/proc/self/cgroup" else read_text(p, *args, **kwargs)
        with patch.object(Path, "read_text", autospec=True, side_effect=read), patch.object(cg.os, "readlink", side_effect=lambda p, *a, **kw: "cgroup:[456]" if str(p) == "/proc/self/ns/cgroup" else readlink(p, *a, **kw)):
            return cg.prove(self.config, self.host, self.roles, self.binding, self.identities, self.pins, self.mountinfo)

    def test_three_distinct_role_leaves_and_shared_ancestor(self):
        self.assertTrue(cg.validate_config(self.config))
        result = self.prove()
        self.assertEqual(result["omissions"], [])
        self.assertEqual(result["sharedVisibleAncestor"], "/docker")
        self.assertEqual(len(result["scopes"]), 5)
        self.assertNotIn("valid", result)

    def test_effective_limits_include_stricter_parent_and_cpuset(self):
        (self.mount / "docker/cpu.max").write_text("600000 100000")
        leaf = self.mount / self.groups["sut"].lstrip("/")
        (leaf / "cpu.max").write_text("200000 100000")
        (leaf / "memory.max").write_text("536870912")
        bound = self.prove()["scopes"][self.groups["sut"]]["effectiveVisibleUpperBounds"]
        self.assertEqual(bound["cpuUpperBoundCores"], 2)
        self.assertEqual(bound["memoryUpperBoundBytes"], 536870912)

    def test_root_interface_absence_is_labelled_not_faked_as_max(self):
        (self.mount / "memory.current").unlink()
        (self.mount / "memory.events").unlink()
        result = self.prove()["scopes"][self.groups["db"]]
        root = result["ancestors"][-1]
        self.assertIsNone(root["cpu.max"])
        self.assertIn("NOT_APPLICABLE", root["cpu.max.absence"])
        self.assertIsNone(root["memory.current"])
        self.assertIn("NOT_APPLICABLE", root["memory.events.absence"])
        self.assertTrue(result["effectiveVisibleUpperBounds"]["completeForVisibleAncestors"])

    def test_missing_leaf_limit_remains_omission(self):
        (self.mount / self.groups["db"].lstrip("/") / "cpu.max").unlink()
        self.assertTrue(any("ANCESTOR_OBSERVATION_INCOMPLETE" in e for e in self.prove()["omissions"]))

    def test_unreadable_root_limit_is_unknown_not_nonapplicable(self):
        original = Path.read_text
        with patch.object(Path, "read_text", autospec=True, side_effect=lambda p, *a, **kw:
                          (_ for _ in ()).throw(PermissionError()) if p == self.mount / "cpu.max" else original(p, *a, **kw)):
            report, _ = cg.scope(self.groups["db"], self.mount, {})
        self.assertFalse(report["effectiveVisibleUpperBounds"]["completeForVisibleAncestors"])

    def test_hidden_mount_root_rejected(self):
        with self.assertRaisesRegex(ValueError, "FULL_CGROUP2_ROOT_REQUIRED"):
            cg.cgroup_mount(self.mountinfo.replace(" / ", " /delegated ", 1))

    def test_changed_boot_or_pid_namespace_rejected(self):
        for key in ("bootId", "pidNamespace"):
            with self.subTest(key=key):
                old = self.host[key]; self.host[key] = "changed"
                with self.assertRaisesRegex(ValueError, "COLLECTOR_CONTEXT_CHANGED"):
                    self.prove()
                self.host[key] = old

    def test_role_boot_mismatch_is_omission(self):
        self.roles["sut"]["bootId"] = "other-boot"
        self.assertIn("sut:BOOT_ID_MISMATCH", self.prove()["omissions"])

    def test_docker_pid_alone_cannot_override_verified_join(self):
        self.identities["db"]["pid"] = 999
        self.assertIn("db:DOCKER_PID_DISAGREES_WITH_VERIFIED_JOIN", self.prove()["omissions"])

    def test_missing_pid_join_does_not_become_group_proof(self):
        del self.binding["bindings"]["db"]
        self.assertIn("db:CGROUP_PROOF_WITHOUT_COMPLETE_PID_MAPPING", self.prove()["omissions"])

    def test_worker_outside_role_leaf_is_omission(self):
        self.host["processes"].append({"pid": 99, "cgroupMembership": "0::/docker/collector"})
        self.binding["bindings"]["db"]["hostTreePids"].append(99)
        self.assertIn("db:WORKER_OUTSIDE_PINNED_CGROUP", self.prove()["omissions"])

    def test_worker_subgroup_observed_and_pid_membership_checked(self):
        subgroup = self.groups["db"] + "/worker"
        self.make_group(subgroup)
        self.host["processes"].append({"pid": 99, "cgroupMembership": "0::" + subgroup})
        self.binding["bindings"]["db"]["hostTreePids"].append(99)
        (self.mount / subgroup.lstrip("/") / "cgroup.procs").write_text("99")
        self.assertEqual(self.prove()["omissions"], [])
        (self.mount / subgroup.lstrip("/") / "cgroup.procs").write_text("")
        self.assertIn("db:PID_NOT_IN_OBSERVED_CGROUP_PROCS", self.prove()["omissions"])

    def test_cgroup_recreation_at_same_path_rejected(self):
        self.prove()
        self.pins[str(self.mount / "docker")] = [-1, -1]
        with self.assertRaisesRegex(ValueError, "CGROUP_INSTANCE_CHANGED"):
            self.prove()

    def test_role_root_moved_is_omission(self):
        self.host["processes"][0]["cgroupMembership"] = "0::/docker/collector"
        self.assertIn("db:PINNED_ROOT_MEMBERSHIP_CHANGED", self.prove()["omissions"])

    def test_symlinked_group_rejected(self):
        leaf = self.mount / self.groups["db"].lstrip("/")
        moved = leaf.with_name("moved"); leaf.rename(moved); leaf.symlink_to(moved, target_is_directory=True)
        with self.assertRaisesRegex(ValueError, "CGROUP_PATH_ESCAPE_OR_SYMLINK"):
            self.prove()

    def test_collector_cannot_be_inside_role_cgroup(self):
        self.config["topology"]["memberships"]["db"] = "0::/docker"
        with self.assertRaisesRegex(ValueError, "COLLECTOR_INSIDE_ROLE_CGROUP"):
            self.prove()

    def test_config_does_not_enable_campaign_or_unknown_layout(self):
        for key, value in (("purpose", "campaign"), ("layout", "automatic")):
            config = copy.deepcopy(self.config); config[key] = value
            with self.assertRaisesRegex(ValueError, "QUALIFICATION_LAYOUT_REQUIRED"):
                cg.validate_config(config)

    def test_config_rejects_unpinned_id_and_overlapping_groups(self):
        config = copy.deepcopy(self.config); config["db"]["containerId"] = "unverified"
        with self.assertRaisesRegex(ValueError, "CONTAINER_CGROUP_ID_BINDING_REQUIRED"):
            cg.validate_config(config)
        config = copy.deepcopy(self.config)
        config["topology"]["memberships"]["sut"] = config["topology"]["memberships"]["db"] + "/child"
        with self.assertRaisesRegex(ValueError, "DISJOINT_ROLE_CGROUPS_REQUIRED"):
            cg.validate_config(config)

    def test_invalid_memberships_and_cpuset_never_fall_back(self):
        for value in ("0::/a/../b", "0:://docker", "0::/a\n0::/b", "1:cpu:/a", None):
            with self.assertRaises(ValueError): cg.membership(value)
        for value in (None, "", "3-1", "0-3,2", "all"):
            with self.assertRaises(ValueError): cg.cpu_count(value)

    def test_proof_does_not_mutate_cgroup_files(self):
        before = {str(p): p.read_bytes() for p in self.mount.rglob("*") if p.is_file()}
        self.prove()
        self.assertEqual(before, {str(p): p.read_bytes() for p in self.mount.rglob("*") if p.is_file()})

    def test_new_profile_main_keeps_all_three_containers_and_acceptance_closed(self):
        private = Path(self.tmp.name) / "private"; private.mkdir(mode=0o700)
        binary = private / "probe"; binary.write_bytes(b"synthetic-only-helper")
        digest = hashlib.sha256(binary.read_bytes()).hexdigest()
        config = copy.deepcopy(self.config)
        config.update(version=1, durationSeconds=20, intervalMs=2000, binaryPath=str(binary), binarySha256=digest,
                      k6JsonFile="mock", poolSampleFile="mock")
        for r in cg.ROLES:
            config[r].update(container="edutrack-s7-" + r, startedAt="fixed", probePath="/tmp/tu-proc-probe-test" if r == "db" else "/tu-proc-probe")
        cfg = private / "config.json"; cfg.write_text(json.dumps(config)); cfg.chmod(0o600)
        called = []
        def command(argv, **kwargs):
            called.append(argv)
            role = next((r for r in cg.ROLES if "edutrack-s7-" + r in argv), None)
            if "sha256sum" in argv: return (digest + "  helper").encode()
            if "inspect" in argv:
                result = dict(self.identities[role], id=config[role]["containerId"], startedAt="fixed", image="sha256:image", running=True)
            elif "info" in argv: result = {"driver": "cgroupfs", "version": "2"}
            elif "--all" in argv: result = dict(self.host, censusErrors=[])
            else:
                hp = self.identities[role]["pid"]
                proc = {"pid": 1, "ppid": 0, "name": {"db":"postgres","generator":"k6","sut":"node"}[role],
                        "startTicks": hp, "namespacePids": [1], "rssBytes": 10, "pssBytes": 10, "userTicks": 1, "systemTicks": 1}
                self.host["processes"][hp-10].update(proc, pid=hp, namespacePids=[hp,1])
                result = {"rootPid":1,"rootInstanceStable":True,"processes":[proc],"bootId":"one-boot","pidNamespace":"pid:[role]","summary":{"pssComplete":True},"censusErrors":[]}
            return json.dumps(result).encode()
        output = private / "report.json"
        with patch.object(monitor.subprocess,"check_output",side_effect=command), patch.object(monitor,"cgroup_host",return_value={"membership":"0::/mock","effectiveVisibleUpperBounds":{"completeForVisibleAncestors":False}}), patch.object(monitor,"jsonl_point",return_value={"status":"OBSERVED"}), patch.object(monitor.time,"monotonic",side_effect=[0,0,21,21]), patch.object(cg,"prove",return_value={"omissions":[],"scope":"MOCK"}) as proof, contextlib.redirect_stdout(io.StringIO()):
            monitor.main(str(cfg),str(output))
        proof.assert_called_once()
        report = json.loads(output.read_text())
        self.assertEqual(set(report["containerIdentities"]), set(cg.ROLES))
        self.assertEqual(report["layout"],cg.LAYOUT)
        self.assertFalse(report["fullCampaignAllowed"])
        self.assertNotIn("monitoringValid",report)
        self.assertNotIn("fixtureResetVerified",report)
        self.assertEqual(len([a for a in called if "sha256sum" in a]),3)


if __name__ == "__main__": unittest.main()
