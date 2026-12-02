"""Build metadata helper from an owner-reviewed official Go archive, offline.

No system install or database operation. Output is a new private directory.
Archive checksum must be verified against go.dev/dl by the owner before use.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tarfile


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def build(archive, expected_sha256, version, output):
    if platform.system() != "Linux" or not re.fullmatch(r"go1\.[0-9]+\.[0-9]+", version):
        raise ValueError("LINUX_PINNED_GO_RELEASE_REQUIRED")
    if not re.fullmatch(r"[a-f0-9]{64}", expected_sha256):
        raise ValueError("REVIEWED_ARCHIVE_CHECKSUM_REQUIRED")
    archive, output = Path(archive), Path(output)
    repo = Path(__file__).resolve().parents[2]
    if not archive.is_absolute() or archive.is_symlink() or digest(archive) != expected_sha256:
        raise ValueError("GO_ARCHIVE_MISMATCH")
    if not output.is_absolute() or output.exists() or output.parent.resolve().is_relative_to(repo):
        raise ValueError("NEW_OUTPUT_OUTSIDE_TOOLING_REPO_REQUIRED")
    output.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    output.mkdir(mode=0o700)
    with tarfile.open(archive, "r:gz") as bundle:
        members = bundle.getmembers()
        if len(members) > 100000 or sum(m.size for m in members) > 2 * 1024**3:
            raise ValueError("GO_ARCHIVE_SIZE_LIMIT")
        # Tar readers normalize a top-level directory entry "go/" to "go".
        if any(not (m.name.startswith("go/") or (m.name == "go" and m.isdir())) or ".." in Path(m.name).parts for m in members):
            raise ValueError("GO_ARCHIVE_PATH_INVALID")
        bundle.extractall(output, filter="data")
    compiler = output / "go/bin/go"
    work = output / "source"; work.mkdir(mode=0o700)
    source = Path(__file__).resolve().parent
    for name in ("probe.go", "probe_test.go"):
        shutil.copyfile(source / name, work / name)
    archive_arch = {"x86_64": "amd64", "aarch64": "arm64"}.get(platform.machine())
    if archive_arch is None: raise ValueError("SUPPORTED_NATIVE_ARCH_REQUIRED")
    env = {"PATH": str(compiler.parent) + ":/usr/bin:/bin", "GOROOT": str(output / "go"),
           "GOTOOLCHAIN": "local", "GOENV": "off", "GOFLAGS": "", "GOPROXY": "off", "GOSUMDB": "off",
           "CGO_ENABLED": "0", "GO111MODULE": "off", "GOOS": "linux", "GOARCH": archive_arch,
           "GOCACHE": str(output / "cache"), "GOTMPDIR": str(output / "tmp"), "LANG": "C.UTF-8"}
    (output / "tmp").mkdir(mode=0o700)
    actual = subprocess.check_output([str(compiler), "version"], env=env, timeout=10).decode().strip()
    if actual != "go version " + version + " linux/" + archive_arch:
        raise ValueError("GO_COMPILER_VERSION_MISMATCH")
    log = subprocess.check_output([str(compiler), "test", "-v", "."], cwd=work, env=env, timeout=300, stderr=subprocess.STDOUT)
    (output / "go-controls.txt").write_bytes(log); (output / "go-controls.txt").chmod(0o600)
    binary = output / "tu-proc-probe"
    subprocess.check_call([str(compiler), "build", "-trimpath", "-o", str(binary), "."], cwd=work, env=env, timeout=300)
    # Only this non-secret helper file is executable by scoped role users;
    # the build/output parent remains owner-only 0700.
    binary.chmod(0o555)
    if binary.read_bytes()[:4] != b"\x7fELF": raise ValueError("LINUX_ELF_REQUIRED")
    receipt = {"kind": "TRUSTED_GO_METADATA_HELPER_BUILD", "goVersion": actual,
               "goArchiveSha256": expected_sha256, "goCompilerSha256": digest(compiler),
               "archiveTrust": "OWNER_REVIEWED_AGAINST_OFFICIAL_GO_RELEASE_CHECKSUM",
               "sources": {n: digest(work / n) for n in ("probe.go", "probe_test.go")},
               "binarySha256": digest(binary), "controlsLogSha256": digest(output / "go-controls.txt"),
               "goControls": "COMMAND_SUCCEEDED_REVIEW_LOG_COUNTS", "architecture": archive_arch,
               "qualification": "NOT_RUN", "fullCampaignAllowed": False}
    fd = os.open(output / "build.json", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as stream: json.dump(receipt, stream, indent=2); stream.write("\n")
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive"); parser.add_argument("sha256"); parser.add_argument("version"); parser.add_argument("output")
    args = parser.parse_args()
    print(json.dumps(build(args.archive, args.sha256, args.version, args.output)))
