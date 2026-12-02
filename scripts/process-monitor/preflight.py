"""Metadata-only Engine-host preflight and exact launcher. Never starts a load.

Host: plan/launch/build-image. Image: witness/collect. All outputs are private.
The Docker API is privileged even when its socket bind is read-only.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import time
import uuid
import monitor
import role_cgroups as cg


APP = "142485503ce31f8e262ff4b3761b860944af5445"
SOCKET = "unix:///var/run/docker.sock"
PAYLOAD = ("monitor.py", "role_cgroups.py", "preflight.py")
CONTAINER_FORMAT = ('{"id":{{json .Id}},"image":{{json .Image}},"pid":{{json .State.Pid}},'
    '"startedAt":{{json .State.StartedAt}},"running":{{json .State.Running}},'
    '"user":{{json .Config.User}},"privileged":{{json .HostConfig.Privileged}},'
    '"pidMode":{{json .HostConfig.PidMode}},"cgroupnsMode":{{json .HostConfig.CgroupnsMode}},'
    '"readOnlyRootfs":{{json .HostConfig.ReadonlyRootfs}},"capAdd":{{json .HostConfig.CapAdd}},'
    '"capDrop":{{json .HostConfig.CapDrop}},"securityOpt":{{json .HostConfig.SecurityOpt}},'
    '"groupAdd":{{json .HostConfig.GroupAdd}},"tmpfs":{{json (index .HostConfig "Tmpfs")}},'
    '"networkMode":{{json .HostConfig.NetworkMode}},"mounts":{{json .Mounts}}}')
IMAGE_FORMAT = '{"id":{{json .Id}},"digests":{{json .RepoDigests}},"os":{{json .Os}},"architecture":{{json .Architecture}}}'
ENGINE_FORMAT = '{"id":{{json .ID}},"driver":{{json .CgroupDriver}},"version":{{json .CgroupVersion}},"os":{{json .OSType}},"architecture":{{json .Architecture}},"cpus":{{json .NCPU}},"memoryBytes":{{json .MemTotal}},"operatingSystem":{{json .OperatingSystem}}}'


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def run(args, timeout=10):
    env = os.environ.copy()
    for key in ("DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH", "DOCKER_API_VERSION"):
        env.pop(key, None)
    return subprocess.check_output(args, env=env, timeout=timeout, stderr=subprocess.DEVNULL).decode().strip()


def docker(*args, timeout=10):
    return run(["docker", "--host=" + SOCKET, *args], timeout=timeout)


def inspect(name):
    return json.loads(docker("inspect", "--format", CONTAINER_FORMAT, name))


def save(path, value):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as stream:
        json.dump(value, stream, indent=2); stream.write("\n")


def image_id(value):
    if not isinstance(value, str) or not re.fullmatch(r"sha256:[a-f0-9]{64}", value):
        raise ValueError("IMMUTABLE_IMAGE_ID_REQUIRED")
    return value


def pinned_base(value):
    if not re.fullmatch(r"[a-z0-9./:_-]+@sha256:[a-f0-9]{64}", value):
        raise ValueError("DIGEST_PINNED_BASE_REQUIRED")
    return value


def context():
    mountinfo = Path("/proc/self/mountinfo").read_text()
    mount = cg.cgroup_mount(mountinfo)
    meta = mount.stat()
    status = {}
    for line in Path("/proc/self/status").read_text().splitlines():
        key, _, value = line.partition(":")
        if key in ("Uid", "Gid", "Groups", "CapEff", "CapPrm", "NoNewPrivs", "Seccomp"):
            status[key] = value.strip()
    return {"bootId": Path("/proc/sys/kernel/random/boot_id").read_text().strip(),
            "pidNamespace": os.readlink("/proc/self/ns/pid"),
            "cgroupNamespace": os.readlink("/proc/self/ns/cgroup"),
            "membership": Path("/proc/self/cgroup").read_text().strip(),
            "mountRoot": "/", "mountPoint": str(mount), "mountDeviceInode": [meta.st_dev, meta.st_ino],
            "cgroupMountinfo": [line for line in mountinfo.splitlines() if " - cgroup2 " in line],
            "credentials": status, "uid": os.getuid(), "gid": os.getgid(), "groups": os.getgroups()}


def validate_config(c):
    allowed = {"version","applicationSha","collectorImage","uid","gid","socketGid","roles",
               "applicationRoot","collectorBuildReceipt","sutSourceRoot","applicationFiles",
               "toolingSourceHashes","binarySha256","engineId","witnessSha256","approvedDockerSocketSource"}
    if set(c) - allowed: raise ValueError("NO_SECRET_OR_UNKNOWN_PREFLIGHT_FIELDS")
    if type(c.get("version")) is not int or c["version"] != 1 or c.get("applicationSha") != APP:
        raise ValueError("PINNED_APPLICATION_REQUIRED")
    if c.get("approvedDockerSocketSource") not in (None,"/var/run/docker.sock","/run/host-services/docker.proxy.sock"):
        raise ValueError("FIXED_OWNER_SOCKET_SOURCE_REQUIRED")
    image_id(c.get("collectorImage"))
    for key in ("uid", "gid"):
        if type(c.get(key)) is not int or c[key] < 1:
            raise ValueError("EXPLICIT_NONROOT_UID_GID_REQUIRED")
    if c.get("socketGid") is not None and (type(c["socketGid"]) is not int or c["socketGid"] < 0):
        raise ValueError("EXPLICIT_SOCKET_GROUP_REQUIRED")
    if set(c.get("roles", {})) != set(cg.ROLES): raise ValueError("THREE_ROLES_REQUIRED")
    for role in cg.ROLES:
        r = c["roles"][role]
        if set(r) - {"container","image","probePath","id","pid","startedAt"}:
            raise ValueError("NO_SECRET_OR_UNKNOWN_ROLE_FIELDS")
        if not re.fullmatch(r"edutrack-s7-[a-z0-9-]{1,80}", r.get("container", "")):
            raise ValueError("ISOLATED_TEST_ROLE_REQUIRED")
        image_id(r.get("image"))
        if role == "db":
            if not re.fullmatch(r"/tmp/tu-proc-probe-[a-z0-9-]{1,80}", r.get("probePath", "")):
                raise ValueError("FIXED_METADATA_PROBE_PATH_REQUIRED")
        elif r.get("probePath") != "/tu-proc-probe": raise ValueError("FIXED_METADATA_PROBE_PATH_REQUIRED")
    if len({r["container"] for r in c["roles"].values()}) != 3: raise ValueError("DISTINCT_ROLES_REQUIRED")


def validate_socket_context(c, engine, host_platform=None):
    if c.get("approvedDockerSocketSource") == "/run/host-services/docker.proxy.sock":
        if "docker desktop" not in engine.get("operatingSystem", "").lower():
            raise ValueError("DOCKER_DESKTOP_SOCKET_CONTEXT_REQUIRED")
        if host_platform is not None and host_platform != "darwin":
            raise ValueError("DOCKER_DESKTOP_MAC_HOST_REQUIRED")


def launch_args(c, output, name, mode, binding_sha=None):
    image_id(c["collectorImage"])
    if mode not in ("witness", "collect"): raise ValueError("METADATA_MODE_ONLY")
    argv = ["create", "--name", name, "--label", "edutrack.purpose=metadata-preflight",
            "--network", "none", "--read-only", "--user", f'{c["uid"]}:{c["gid"]}',
            "--pid=host", "--cgroupns=host", "--cap-drop=ALL", "--security-opt=no-new-privileges",
            "--mount", "type=bind,source=/proc,target=/proc,readonly,bind-recursive=readonly,bind-propagation=rprivate",
            "--mount", "type=bind,source=/sys/fs/cgroup,target=/sys/fs/cgroup,readonly,bind-recursive=readonly,bind-propagation=rprivate",
            "--mount", "type=bind,source=" + str(output) + ",target=/evidence",
            "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777"]
    if mode == "collect":
        argv += ["--mount", "type=bind,source=/var/run/docker.sock,target=/var/run/docker.sock,readonly"]
        if c.get("socketGid") is not None: argv += ["--group-add", str(c["socketGid"])]
    if binding_sha is not None and not re.fullmatch(r"[a-f0-9]{64}", binding_sha):
        raise ValueError("EVIDENCE_BINDING_HASH_REQUIRED")
    return argv + [c["collectorImage"], mode] + ([binding_sha] if binding_sha is not None else [])


def check_launch(actual, c, output, mode):
    if (actual["image"] != c["collectorImage"] or actual["privileged"] or actual["pidMode"] != "host"
            or actual["cgroupnsMode"] != "host" or not actual["readOnlyRootfs"] or actual["capAdd"]
            or actual["user"] != f'{c["uid"]}:{c["gid"]}' or "ALL" not in (actual["capDrop"] or [])
            or "no-new-privileges" not in (actual["securityOpt"] or []) or actual["networkMode"] != "none"):
        raise ValueError("ACTUAL_LAUNCH_SECURITY_MISMATCH")
    mounts = {m["Destination"]: m for m in actual["mounts"]}
    expected = {"/proc": "/proc", "/sys/fs/cgroup": "/sys/fs/cgroup"}
    if mode == "collect": expected["/var/run/docker.sock"] = c.get("approvedDockerSocketSource") or "/var/run/docker.sock"
    for dest, source in expected.items():
        m = mounts.get(dest, {})
        if m.get("Type") != "bind" or m.get("Source") != source or m.get("RW") is not False:
            raise ValueError("ACTUAL_READONLY_METADATA_MOUNT_REQUIRED")
        if dest in ("/proc", "/sys/fs/cgroup") and m.get("Propagation") != "rprivate":
            raise ValueError("ACTUAL_PRIVATE_PROPAGATION_REQUIRED")
    evidence = mounts.get("/evidence", {})
    # Desktop may translate a WSL path. Prove its bytes using a fresh private
    # binding marker in both containers, rather than guessing an alias path.
    if evidence.get("Type") != "bind" or not evidence.get("Source") or evidence.get("RW") is not True:
        raise ValueError("ACTUAL_EVIDENCE_MOUNT_MISMATCH")
    # Also require no unexpected bind/volume destinations; tmpfs is fixed above.
    if set(mounts) - {"/tmp"} != set(expected) | {"/evidence"}:
        raise ValueError("UNEXPECTED_MOUNT")
    if set(actual.get("tmpfs") or {}) != {"/tmp"}:
        raise ValueError("FIXED_TMPFS_REQUIRED")
    expected_groups = [] if mode == "witness" or c.get("socketGid") is None else [str(c["socketGid"])]
    if (actual["groupAdd"] or []) != expected_groups:
        raise ValueError("ACTUAL_SOCKET_GROUP_MISMATCH")


def source_manifest(application_root):
    root = Path(application_root).resolve(strict=True)
    if run(["git", "-C", str(root), "rev-parse", "HEAD"]) != APP or run(["git", "-C", str(root), "status", "--porcelain"]):
        raise ValueError("CLEAN_PINNED_APPLICATION_CHECKOUT_REQUIRED")
    names = run(["git", "-C", str(root), "ls-files", "backend", "migrations"]).splitlines()
    files = {}
    for name in names:
        if Path(name).suffix not in (".js", ".cjs", ".json", ".sql"): continue
        if not re.fullmatch(r"(?:backend|migrations)/[a-zA-Z0-9_./-]+", name) or ".." in Path(name).parts:
            raise ValueError("PUBLIC_SOURCE_PATH_REQUIRED")
        file = root / name
        if file.is_symlink(): raise ValueError("SOURCE_SYMLINK_REFUSED")
        files[name] = sha(file)
    if not files or len(files) > 1000: raise ValueError("BOUNDED_APPLICATION_MANIFEST_REQUIRED")
    return files


def validate_application_files(files):
    if not isinstance(files, dict) or not 1 <= len(files) <= 1000:
        raise ValueError("BOUNDED_APPLICATION_MANIFEST_REQUIRED")
    for name, digest in files.items():
        if (not isinstance(name, str) or not re.fullmatch(r"(?:backend|migrations)/[a-zA-Z0-9_./-]+", name)
                or ".." in Path(name).parts or Path(name).suffix not in (".js", ".cjs", ".json", ".sql")
                or not isinstance(digest, str) or not re.fullmatch(r"[a-f0-9]{64}", digest)):
            raise ValueError("PUBLIC_SOURCE_MANIFEST_REQUIRED")


def image_mode(mode, binding_sha):
    report = {"kind": "ENGINE_HOST_METADATA_" + mode.upper(), "qualification": "NOT_RUN", "fullCampaignAllowed": False}
    code = 1
    try:
        if hashlib.sha256(monitor.read_private("/evidence/binding.json")).hexdigest() != binding_sha:
            raise ValueError("ACTUAL_EVIDENCE_BINDING_MISMATCH")
        report["evidenceBindingSha256"] = binding_sha
        report["context"] = context()
        if mode == "witness":
            code = 0
        else:
            c = json.loads(monitor.read_private("/evidence/payload.json"))
            validate_config(c)
            validate_application_files(c["applicationFiles"])
            witness_bytes = monitor.read_private("/evidence/witness.json")
            if hashlib.sha256(witness_bytes).hexdigest() != c["witnessSha256"]: raise ValueError("WITNESS_CHANGED")
            witness = json.loads(witness_bytes)["context"]
            for key in ("bootId", "pidNamespace", "cgroupNamespace", "mountDeviceInode", "cgroupMountinfo"):
                if key == "cgroupMountinfo": continue  # mount IDs differ between namespaces; compare root device/inode.
                if report["context"][key] != witness[key]: raise ValueError("ENGINE_HOST_WITNESS_MISMATCH")
            allowed_groups = {c["gid"]} | ({c["socketGid"]} if c.get("socketGid") is not None else set())
            if (report["context"]["uid"] != c["uid"] or report["context"]["gid"] != c["gid"]
                    or not set(report["context"]["groups"]).issubset(allowed_groups)
                    or report["context"]["credentials"].get("NoNewPrivs") != "1"):
                raise ValueError("ACTUAL_CREDENTIALS_MISMATCH")
            if report["context"]["credentials"].get("CapEff") != "0000000000000000" or report["context"]["credentials"].get("Seccomp") != "2":
                raise ValueError("ACTUAL_CAP_SECCOMP_MISMATCH")
            for name, expected in c["toolingSourceHashes"].items():
                if name not in PAYLOAD or sha(Path(__file__).parent / name) != expected: raise ValueError("IMAGE_TOOLING_MISMATCH")
            helper = Path("/opt/monitor/tu-proc-probe")
            if sha(helper) != c["binarySha256"]: raise ValueError("IMAGE_HELPER_MISMATCH")
            sock = Path("/var/run/docker.sock").stat()
            if not stat.S_ISSOCK(sock.st_mode): raise ValueError("UNIX_DOCKER_SOCKET_REQUIRED")
            report["socket"] = {"endpoint": SOCKET, "uid": sock.st_uid, "gid": sock.st_gid,
                                "mode": oct(stat.S_IMODE(sock.st_mode)), "apiReadOnly": False}
            engine = json.loads(docker("info", "--format", ENGINE_FORMAT))
            if engine["id"] != c["engineId"] or str(engine["version"]) != "2" or engine["driver"] not in ("systemd", "cgroupfs"):
                raise ValueError("ENGINE_CONTEXT_CHANGED_OR_UNSUPPORTED")
            report["engine"] = engine
            validate_socket_context(c, engine)
            identities, roles = {}, {}
            for role in cg.ROLES:
                rc = c["roles"][role]; actual = inspect(rc["container"])
                for key in ("id", "image", "pid", "startedAt"):
                    if actual[key] != rc[key]: raise ValueError("ROLE_INSTANCE_CHANGED")
                if not actual["running"]: raise ValueError("RUNNING_ROLE_REQUIRED")
                identities[role] = actual
                args = ["exec"] + (["--user", "postgres"] if role == "db" else []) + [rc["container"]]
                if docker(*args, "sha256sum", rc["probePath"]).split()[0] != c["binarySha256"]:
                    raise ValueError("ROLE_HELPER_MISMATCH")
                roles[role] = json.loads(docker(*args, rc["probePath"], "--root", "1", "--expected-name", {"db":"postgres","sut":"node","generator":"k6"}[role]))
            host = json.loads(run([str(helper), "--all"], timeout=5))
            binding = monitor.bind_roles(host, roles)
            report.update(containerIdentities=identities, roles=roles, host=host, binding=binding)
            pins = {}
            for role in cg.ROLES:
                joined = binding["bindings"].get(role)
                if not joined or not joined["sameObservedProcessSet"]: raise ValueError("COMPLETE_ROLE_PID_MAPPING_REQUIRED")
                proc = next(p for p in host["processes"] if p["pid"] == joined["hostRootPid"])
                pins[role] = proc["cgroupMembership"]
            capture = {"version":1,"layout":cg.LAYOUT,"purpose":"qualification","durationSeconds":20,
                       "topology":{"collectorBootId":host["bootId"],"collectorPidNamespace":host["pidNamespace"],
                                   "collectorCgroupNamespace":report["context"]["cgroupNamespace"],"memberships":pins}}
            for role in cg.ROLES: capture[role] = dict(c["roles"][role],containerId=c["roles"][role]["id"])
            cg.validate_config(capture)
            proof = cg.prove(capture,host,roles,binding,identities,{})
            report["cgroupProof"] = proof
            omissions = set(binding["errors"]) | set(proof["omissions"])
            if host["censusErrors"]: omissions.add("HOST_CENSUS_INCOMPLETE")
            for role in cg.ROLES:
                if roles[role]["censusErrors"]: omissions.add(role + ":CENSUS_INCOMPLETE")
                if not roles[role]["summary"]["pssComplete"]: omissions.add(role + ":PSS_INCOMPLETE")
            prefix = c["sutSourceRoot"]
            if prefix not in ("/app", "/source", "/workspace/app"): raise ValueError("FIXED_PUBLIC_SOURCE_ROOT_REQUIRED")
            paths = [prefix + "/" + n for n in c["applicationFiles"]]
            actual_hashes = docker("exec", c["roles"]["sut"]["container"], "sha256sum", *paths)
            expected = {prefix + "/" + n: h for n,h in c["applicationFiles"].items()}
            actual = {}
            for line in actual_hashes.splitlines():
                h, path = line.split(None,1); actual[path.strip()] = h
            if actual != expected: raise ValueError("ACTUAL_SUT_SOURCE_MISMATCH")
            for role in cg.ROLES:
                again = inspect(c["roles"][role]["container"])
                if not again["running"] or any(again[k] != identities[role][k] for k in ("id","image","pid","startedAt")):
                    raise ValueError("ROLE_CHANGED_DURING_PREFLIGHT")
            report["applicationSource"] = {"checkoutSha":APP,"verifiedBackendMigrationFiles":actual,
                "scope":"Backend/migrations public files only; dependency lock hash recorded, not proof of installed native dependencies/frontend."}
            report["omissions"] = sorted(omissions)
            report["captureConfigBindings"] = capture
            # Capture bindings are evidence only: no telemetry input paths or auto-run.
            code = 0 if not omissions else 2
        report["status"] = "PREFLIGHT_PEER_REVIEW_REQUIRED" if code == 0 else "PREFLIGHT_WITH_OMISSIONS"
    except Exception as error:
        report.update(status="PREFLIGHT_FAILED", errorType=type(error).__name__, errorCode=str(error) if isinstance(error,ValueError) else "DETAILS_OMITTED")
    save("/evidence/" + mode + ".json", report)
    return code


def host_mode(mode, config_path, output):
    c = json.loads(monitor.read_private(config_path)); validate_config(c)
    if c["uid"] != os.getuid() or c["gid"] != os.getgid(): raise ValueError("OUTPUT_OWNER_UID_GID_REQUIRED")
    out = Path(output)
    if not out.is_absolute() or out.exists() or "," in str(out) or "\n" in str(out): raise ValueError("NEW_PRIVATE_OUTPUT_REQUIRED")
    if out.parent.resolve().is_relative_to(Path(__file__).resolve().parents[2]): raise ValueError("OUTPUT_OUTSIDE_TOOLING_REQUIRED")
    app = Path(c["applicationRoot"]).resolve(strict=True)
    if out.parent.resolve().is_relative_to(app): raise ValueError("OUTPUT_OUTSIDE_APPLICATION_REQUIRED")
    files = source_manifest(app)
    run_id = uuid.uuid4().hex
    suffix = run_id[:12]
    binding = {"runId":run_id,"applicationSha":APP}
    binding_sha = hashlib.sha256((json.dumps(binding,indent=2)+"\n").encode()).hexdigest()
    names = {m:"edutrack-s7-preflight-" + suffix + "-" + m for m in ("witness","collect")}
    planned = {m:launch_args(c,out,names[m],m,binding_sha) for m in names}
    if mode == "plan":
        return {"status":"PLAN_ONLY_NOT_EXECUTED","dockerEndpoint":SOCKET,"applicationSha":APP,
                "commands":planned,"qualification":"NOT_RUN","fullCampaignAllowed":False,
                "socketWarning":"Readonly socket mount does not restrict Docker API; trusted image/host only."}
    out.mkdir(mode=0o700)
    save(out / "binding.json",binding)
    report = {"status":"PREFLIGHT_FAILED","commands":planned,"applicationSha":APP,"qualification":"NOT_RUN","fullCampaignAllowed":False}
    try:
        # The caller must build/pin image/helper first; launch never downloads or builds.
        build = json.loads(monitor.read_private(c["collectorBuildReceipt"]))
        if build["collectorImageId"] != c["collectorImage"]: raise ValueError("COLLECTOR_BUILD_BINDING_MISMATCH")
        hashes = {name:sha(Path(__file__).parent / name) for name in PAYLOAD}
        if hashes != build["toolingSourceHashes"]: raise ValueError("COLLECTOR_TOOLING_CHANGED")
        engine = json.loads(docker("info", "--format", ENGINE_FORMAT))
        if not engine.get("id"): raise ValueError("ENGINE_ID_REQUIRED")
        report["engine"] = engine
        validate_socket_context(c, engine, sys.platform)
        report["helperBuild"] = build["helperBuild"]
        report["collectorBuildReceiptSha256"] = sha(c["collectorBuildReceipt"])
        report["collectorImage"] = json.loads(docker("image","inspect","--format",IMAGE_FORMAT,c["collectorImage"]))
        payload = dict(c,applicationFiles=files,toolingSourceHashes=hashes,binarySha256=build["helperBuild"]["binarySha256"],engineId=engine["id"])
        for role in cg.ROLES:
            actual = inspect(c["roles"][role]["container"])
            if not actual["running"] or actual["image"] != c["roles"][role]["image"]: raise ValueError("APPROVED_ROLE_IMAGE_REQUIRED")
            payload["roles"][role].update({k:actual[k] for k in ("id","image","pid","startedAt")})
        # Witness has no socket. Engine create/inspect independently attests host namespace flags.
        created = {}
        for step in ("witness","collect"):
            cid = docker(*planned[step]); created[step] = inspect(cid)
            report["actualLaunches"] = created
            save(out / (step + "-launch.json"), created[step])
            check_launch(created[step],c,out,step)
            if step == "collect":
                payload["witnessSha256"] = sha(out / "witness.json")
                save(out / "payload.json",payload)
            try: docker("start","--attach",cid,timeout=120)
            except subprocess.CalledProcessError:
                if not (out / (step + ".json")).exists(): raise
            result = json.loads((out / (step + ".json")).read_text())
            if result["status"] != "PREFLIGHT_PEER_REVIEW_REQUIRED": raise ValueError("ACTUAL_PREFLIGHT_NOT_CONFIRMED")
        report["status"] = "PREFLIGHT_CAPTURED_PEER_REVIEW_REQUIRED"
        report["helperBuild"] = build["helperBuild"]
    except Exception as error:
        report.update(errorType=type(error).__name__,errorCode=str(error) if isinstance(error,ValueError) else "DETAILS_OMITTED")
    save(out / "launcher-report.json",report)
    return report


if __name__ == "__main__":
    try:
        if len(sys.argv) == 3 and sys.argv[1] in ("witness","collect"):
            sys.exit(image_mode(sys.argv[1],sys.argv[2]))
        if len(sys.argv) != 4 or sys.argv[1] not in ("plan","launch"):
            raise ValueError("USAGE_PLAN_OR_LAUNCH_PRIVATE_CONFIG_NEW_OUTPUT")
        result = host_mode(*sys.argv[1:]); print(json.dumps({k:v for k,v in result.items() if k in ("status","qualification","fullCampaignAllowed","commands","socketWarning")}))
        sys.exit(0 if result["status"] in ("PLAN_ONLY_NOT_EXECUTED","PREFLIGHT_CAPTURED_PEER_REVIEW_REQUIRED") else 1)
    except Exception as error:
        print("PREFLIGHT_REFUSED:" + (str(error) if isinstance(error,ValueError) else type(error).__name__),file=sys.stderr)
        sys.exit(1)
