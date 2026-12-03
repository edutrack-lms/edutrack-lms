"""Synthetic guard controls; none are a qualification or load result."""
import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import monitor
import role_cgroups as cg


class CampaignEvidenceControls(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.directory.chmod(0o700)
        self.app = "a" * 40
        self.source = {"monitor.py": "b" * 64, "role_cgroups.py": "c" * 64}
        self.engine = {"id": "engine-one", "cpus": 8, "memoryBytes": 8000000000}
        self.roles = {r: {"image": "sha256:" + "d" * 64,
                          "declaredMemoryBytes": 1000000, "declaredNanoCpus": 1000000000} for r in cg.ROLES}
        sample = {"cgroupProof": {"layout": cg.LAYOUT, "omissions": [], "scopes": {
            "/": {"effectiveVisibleUpperBounds": {"completeForVisibleAncestors": True}}}},
            "partition": {"errors": [], "bindings": {r: {"sameObservedProcessSet": True} for r in cg.ROLES}},
            "roles": {r: {"rootInstanceStable": True, "summary": {"pssComplete": True}, "censusErrors": []} for r in cg.ROLES},
            "vus": {"status": "OBSERVED"}, "pool": {"status": "OBSERVED"}}
        snapshot = {"source": {"head": self.app, "dirty": False}, "inventory": [{}] * 16,
                    "invariants": {"bounds": 0}, "indexSha256": "e" * 64,
                    "seededFieldsMatch": True, "seedComparison": [{"matches": True}]}
        self.values = {
            "monitor": {"kind": "SHARED_HOST_PROCESS_TREE_QUALIFICATION", "measurementPurpose": "qualification",
                "layout": cg.LAYOUT, "status": "CAPTURED_PEER_REVIEW_REQUIRED", "omissions": [],
                "durationRequestedSeconds": 20, "collectorSourceSha256": self.source,
                "probeBinarySha256": "f" * 64,
                "containerIdentities": copy.deepcopy(self.roles), "samples": [copy.deepcopy(sample) for _ in range(3)]},
            "preflight": {"status": "PREFLIGHT_PEER_REVIEW_REQUIRED", "omissions": [],
                "applicationSource": {"checkoutSha": self.app}, "engine": self.engine, "context": {"bootId": "one-boot"}},
            "before": copy.deepcopy(snapshot), "after": copy.deepcopy(snapshot),
            "transport": {"metrics": {"checks": {"passes": 59, "fails": 0},
                "http_reqs": {"count": 69}, "http_req_failed": {"value": 0}}}}
        self.config = {"layout": cg.CAMPAIGN_LAYOUT, "purpose": "campaign", "applicationSha": self.app,
                       "binarySha256": "f" * 64,
                       "topology": {"collectorBootId": "one-boot"}}
        self.write_bundle()

    def write_bundle(self, rebind_review=True):
        specs = {}
        for name, value in self.values.items():
            path = self.directory / (name + ".json")
            raw = json.dumps(value).encode()
            path.write_bytes(raw)
            path.chmod(0o600)
            specs[name] = {"file": str(path), "sha256": hashlib.sha256(raw).hexdigest()}
        if rebind_review:
            review = {"kind": "OWNER_QUALIFICATION_REVIEW", "status": "ACCEPTED_FOR_CAMPAIGN_TELEMETRY",
                      "reviewedBy": "owner-unit-control", "applicationSha": self.app,
                      "engineId": self.engine["id"], "fullNfrAccepted": False, "independentPeerClaimed": False,
                      "evidenceSha256": {k: v["sha256"] for k, v in specs.items()}}
            raw = json.dumps(review).encode()
            path = self.directory / "review.json"
            path.write_bytes(raw)
            path.chmod(0o600)
        else:
            path = self.directory / "review.json"
            raw = path.read_bytes()
        specs["review"] = {"file": str(path), "sha256": hashlib.sha256(raw).hexdigest()}
        self.config["qualificationEvidence"] = specs

    def check(self):
        return monitor.campaign_evidence(self.config, self.source, self.engine, self.roles)

    def test_complete_bound_capture_has_no_nfr_or_resource_acceptance(self):
        result = self.check()
        self.assertEqual(result["applicationSha"], self.app)
        self.assertFalse(result["independentPeerClaimed"])
        for name in ("valid", "fullNfrAccepted", "fixtureResetVerified", "monitoringValid"):
            self.assertNotIn(name, result)

    def test_old_layout_cannot_be_relabelled_as_campaign(self):
        with self.assertRaisesRegex(ValueError, "QUALIFICATION_LAYOUT_REQUIRED"):
            cg.validate_config({"layout": cg.LAYOUT, "purpose": "campaign"})
        with self.assertRaisesRegex(ValueError, "REVIEWED_QUALIFICATION"):
            cg.validate_config({"layout": cg.CAMPAIGN_LAYOUT, "purpose": "qualification"})

    def test_no_missing_or_hash_modified_input(self):
        del self.config["qualificationEvidence"]["review"]
        with self.assertRaisesRegex(ValueError, "COMPLETE_QUALIFICATION"):
            self.check()
        self.write_bundle()
        (self.directory / "before.json").write_bytes(b"{}")
        with self.assertRaisesRegex(ValueError, "QUALIFICATION_BYTES_CHANGED"):
            self.check()

    def test_existing_private_mode_and_symlink_guards_still_apply(self):
        path = self.directory / "monitor.json"
        path.chmod(0o644)
        with self.assertRaisesRegex(ValueError, "PRIVATE_FILE"):
            self.check()
        path.chmod(0o600)
        link = self.directory / "alias.json"
        link.symlink_to(path)
        self.config["qualificationEvidence"]["monitor"]["file"] = str(link)
        with self.assertRaises(OSError):
            self.check()

    def test_source_or_application_delta_requires_new_actual_qualification(self):
        original = copy.deepcopy(self.values)
        for edit in ("source", "app"):
            self.values = copy.deepcopy(original)
            with self.subTest(edit=edit):
                if edit == "source": self.values["monitor"]["collectorSourceSha256"] = {}
                else: self.values["preflight"]["applicationSource"]["checkoutSha"] = "f" * 40
                self.write_bundle()
                with self.assertRaisesRegex(ValueError, "ACTUAL_QUALIFICATION_SOURCE"):
                    self.check()

    def test_omission_stale_pool_and_ancestor_gap_are_rejected(self):
        original = copy.deepcopy(self.values)
        for edit in ("omission", "pool", "ancestor"):
            self.values = copy.deepcopy(original)
            if edit == "omission": self.values["monitor"]["omissions"] = ["PSS_GAP"]
            elif edit == "pool": self.values["monitor"]["samples"][1]["pool"]["status"] = "STALE_OR_FUTURE"
            else: self.values["monitor"]["samples"][1]["cgroupProof"]["scopes"]["/"]["effectiveVisibleUpperBounds"]["completeForVisibleAncestors"] = False
            self.write_bundle()
            with self.subTest(edit=edit), self.assertRaises(ValueError): self.check()

    def test_missing_role_pss_or_pid_join_is_rejected(self):
        self.values["monitor"]["samples"][0]["roles"]["db"]["summary"]["pssComplete"] = False
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "ROLE_MAPPING_OR_PSS_GAP"): self.check()
        self.values["monitor"]["samples"][0]["roles"]["db"]["summary"]["pssComplete"] = True
        self.values["monitor"]["samples"][1]["partition"]["bindings"]["sut"]["sameObservedProcessSet"] = False
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "ROLE_MAPPING_OR_PSS_GAP"): self.check()

    def test_transport_failure_cannot_be_approved_with_a_review(self):
        self.values["transport"]["metrics"]["checks"]["fails"] = 1
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "TRANSPORT_NOT_PASS"): self.check()

    def test_bad_snapshot_or_changed_index_is_rejected(self):
        self.values["before"]["seededFieldsMatch"] = False
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "BASELINE_OR_INDEX"): self.check()
        self.values["before"]["seededFieldsMatch"] = True
        self.values["after"]["invariants"]["bounds"] = 1
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "SNAPSHOT_REQUIRED"): self.check()
        self.values["after"]["invariants"]["bounds"] = 0
        self.values["after"]["indexSha256"] = "f" * 64
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "BASELINE_OR_INDEX"): self.check()

    def test_engine_capacity_boot_image_or_declared_limit_change_is_rejected(self):
        original = copy.deepcopy(self.roles)
        for key in ("image", "declaredMemoryBytes", "declaredNanoCpus"):
            self.roles = copy.deepcopy(original)
            self.roles["sut"][key] = "changed"
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "ROLE_IMAGE_OR_LIMIT_CHANGED"): self.check()
        self.roles = original
        self.engine = {**self.engine, "cpus": 4}
        with self.assertRaisesRegex(ValueError, "ENGINE_ENVELOPE_CHANGED"): self.check()

    def test_review_must_bind_exact_evidence_and_may_not_claim_nfr_pass(self):
        self.values["transport"]["metrics"]["http_reqs"]["count"] = 70
        self.write_bundle(rebind_review=False)
        with self.assertRaisesRegex(ValueError, "BOUND_QUALIFICATION_REVIEW"): self.check()
        self.write_bundle()
        path = self.directory / "review.json"
        value = json.loads(path.read_text())
        value["fullNfrAccepted"] = True
        path.write_text(json.dumps(value))
        self.config["qualificationEvidence"]["review"]["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        with self.assertRaisesRegex(ValueError, "BOUND_QUALIFICATION_REVIEW"): self.check()

    def test_explicit_larger_report_read_is_bounded_and_default_unchanged(self):
        path = self.directory / "large.json"
        path.write_bytes(b" " * (4 * 1024 * 1024 + 1))
        path.chmod(0o600)
        with self.assertRaisesRegex(ValueError, "PRIVATE_FILE_TOO_LARGE"): monitor.read_private(str(path))
        self.assertEqual(len(monitor.read_private(str(path), max_bytes=8 * 1024 * 1024)), path.stat().st_size)
        for size in (0, -1, 16 * 1024 * 1024 + 1):
            with self.assertRaisesRegex(ValueError, "BOUNDED_PRIVATE_READ"): monitor.read_private(str(path), max_bytes=size)

    def test_main_rejects_missing_bundle_before_sampling_or_output_creation(self):
        config = copy.deepcopy(self.config)
        binary = self.directory / "synthetic-probe"
        binary.write_bytes(b"unit-not-an-executable")
        config.update(version=1, durationSeconds=400, intervalMs=1000,
                      binaryPath=str(binary), binarySha256=hashlib.sha256(binary.read_bytes()).hexdigest(),
                      qualificationEvidence={})
        config["topology"].update(collectorPidNamespace="pid:[123]", collectorCgroupNamespace="cgroup:[456]", memberships={})
        identities = {}
        for i, role in enumerate(cg.ROLES):
            ident = str(i + 1) * 64
            config["topology"]["memberships"][role] = "0::/docker/" + ident
            config[role] = {"containerId": ident, "container": "edutrack-s7-unit-" + role,
                            "startedAt": "fixed", "probePath": "/tmp/tu-proc-probe-unit" if role == "db" else "/tu-proc-probe"}
            identities[role] = {**self.roles[role], "id": ident, "startedAt": "fixed", "running": True}
        path = self.directory / "config.json"
        path.write_text(json.dumps(config)); path.chmod(0o600)
        output = self.directory / "new-report.json"
        def command(args, **kwargs):
            if "info" in args: return json.dumps({**self.engine, "driver": "cgroupfs", "version": "2"}).encode()
            self.assertIn("inspect", args)
            role = next(r for r in cg.ROLES if "edutrack-s7-unit-" + r in args)
            return json.dumps(identities[role]).encode()
        with patch.object(monitor.subprocess, "check_output", side_effect=command):
            with self.assertRaisesRegex(ValueError, "COMPLETE_QUALIFICATION_BUNDLE_REQUIRED"):
                monitor.main(str(path), str(output))
        self.assertFalse(output.exists())

    def departure(self, reason="PROCESS_DEPARTED_BEFORE_STAT", pid=900):
        self.values["monitor"]["omissions"] = ["HOST_PROCESS_CENSUS_INCOMPLETE"]
        sample = self.values["monitor"]["samples"][1]
        sample["hostProcesses"] = {"censusErrors": [{"pid": pid, "reason": reason}]}
        sample["host"] = {"physicalProcCpuTicks": "cpu 1 2 3 4", "physicalProcMeminfo": {
            "MemTotalBytes": 8000000000, "MemAvailableBytes": 1000000000}}
        self.write_bundle()

    def approve_known_departure(self):
        # Bind the explicit known fixture record, retaining its unknown role.
        records = [{"sample": 1, "pid": 900, "reason": "PROCESS_DEPARTED_BEFORE_STAT"}]
        path = self.directory / "review.json"
        value = json.loads(path.read_text())
        value["hostDepartureReview"] = {"count": 1, "affectedSamples": 1,
            "recordsSha256": hashlib.sha256(json.dumps(records, sort_keys=True, separators=(",", ":")).encode()).hexdigest(),
            "captureSha256": self.config["qualificationEvidence"]["monitor"]["sha256"],
            "attribution": "UNCLASSIFIED_DEPARTURES_NOT_ZERO_MEMORY", "hostTotalsAndRoleCgroupsReviewed": True}
        path.write_text(json.dumps(value))
        self.config["qualificationEvidence"]["review"]["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()

    def test_typed_departure_requires_separate_review_and_stays_an_omission(self):
        self.departure()
        with self.assertRaisesRegex(ValueError, "EXPLICIT_BOUND_HOST_DEPARTURE_REVIEW"):
            self.check()
        self.approve_known_departure()
        result = self.check()
        self.assertEqual(result["qualificationOmissionsPreserved"], ["HOST_PROCESS_CENSUS_INCOMPLETE"])
        self.assertEqual(result["hostDepartures"]["count"], 1)
        self.assertEqual(result["hostDepartures"]["attribution"], "UNCLASSIFIED_DEPARTURES_NOT_ZERO_MEMORY")

    def test_unreadable_or_reused_pid_never_uses_departure_review(self):
        for reason in ("STAT_UNAVAILABLE", "STATUS_UNAVAILABLE", "PID_REUSED_DURING_SAMPLE", "PROCESS_LEFT_DURING_SAMPLE"):
            self.departure(reason)
            self.approve_known_departure()
            with self.subTest(reason=reason), self.assertRaisesRegex(ValueError, "UNKNOWN_OR_ROLE_HOST_CENSUS_GAP"):
                self.check()

    def test_known_role_pid_or_missing_host_totals_is_not_reviewable(self):
        self.departure()
        self.values["monitor"]["samples"][1]["partition"]["bindings"]["db"]["hostTreePids"] = [900]
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "UNKNOWN_OR_ROLE_HOST_CENSUS_GAP"): self.check()
        self.values["monitor"]["samples"][1]["partition"]["bindings"]["db"]["hostTreePids"] = []
        self.values["monitor"]["samples"][1]["host"]["physicalProcMeminfo"] = {}
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "HOST_TOTALS_REQUIRED"): self.check()

    def test_departure_may_not_hide_role_census_error_or_erase_warning(self):
        self.departure()
        self.values["monitor"]["samples"][0]["roles"]["db"]["censusErrors"] = [{"pid": 1, "reason": "STAT_UNAVAILABLE"}]
        self.write_bundle(); self.approve_known_departure()
        with self.assertRaisesRegex(ValueError, "ROLE_MAPPING_OR_PSS_GAP"): self.check()
        self.values["monitor"]["samples"][0]["roles"]["db"]["censusErrors"] = []
        self.values["monitor"]["omissions"] = []
        self.write_bundle()
        with self.assertRaisesRegex(ValueError, "NON_DEPARTURE_QUALIFICATION_OMISSION"): self.check()


if __name__ == "__main__":
    unittest.main()
