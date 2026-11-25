"""Verify an immutable handoff archive against its manifest and pinned PR blobs."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import stat
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[3]
RUNTIME_SHA = "7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86"
ZIP_SHA = "35b0b67abf7b884d298835605fe108c81107e45a720bf00c734ab45b9dd5a33a"
CANONICAL = "sprint7-quan-closeout-followup-20261124/canonical-inputs.json"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def receive(archive, output):
    archive, output = Path(archive).resolve(), Path(output).resolve()
    assert not output.exists(), "OUTPUT_MUST_BE_NEW"
    assert digest(archive.read_bytes()) == ZIP_SHA, "HANDOFF_ZIP_BYTES_CHANGED"
    with zipfile.ZipFile(archive) as bundle:
        entries = bundle.infolist()
        names = [entry.filename for entry in entries]
        assert len(names) == len(set(names))
        assert sum(entry.file_size for entry in entries) < 20 * 1024 * 1024
        for entry in entries:
            p = PurePosixPath(entry.filename)
            assert not p.is_absolute() and ".." not in p.parts and "\\" not in entry.filename
            assert not stat.S_ISLNK(entry.external_attr >> 16)
        delivery = json.loads(bundle.read("delivery-manifest.json"))
        assert sorted(item["path"] for item in delivery["files"]) == sorted(set(names) - {"delivery-manifest.json"})
        checked = []
        for item in delivery["files"]:
            data = bundle.read(item["path"])
            assert len(data) == item["bytes"] and digest(data) == item["sha256"], item["path"]
            checked.append({**item, "status": "MATCH"})
        canonical_bytes = bundle.read(CANONICAL)
        canonical = json.loads(canonical_bytes)
        assert canonical["officialPass"] == 0
        assert [p["key"] for p in canonical["packs"]] == ["AB", "C", "D"]
        git_checked = []
        for relative in [CANONICAL, "sprint7-quan-closeout-followup-20261124/an-cd-peer-delta.json"]:
            file = "docs/evidence/" + relative
            expected = subprocess.check_output(["git", "show", RUNTIME_SHA + ":" + file], cwd=ROOT)
            assert expected == bundle.read(relative), "ZIP_GIT_BYTES_DIFFER: " + file
            git_checked.append(file)
        for pack in canonical["packs"]:
            for kind in ["raw", "expected", "actual"]:
                file = pack[kind + "Path"]
                relative = str(PurePosixPath(file).relative_to("docs/evidence"))
                data = bundle.read(relative)
                assert digest(data) == pack[kind + "Sha256"]
                assert data == subprocess.check_output(["git", "show", RUNTIME_SHA + ":" + file], cwd=ROOT)
                git_checked.append(file)
            raw = json.loads(bundle.read(str(PurePosixPath(pack["rawPath"]).relative_to("docs/evidence"))))
            expected = json.loads(bundle.read(str(PurePosixPath(pack["expectedPath"]).relative_to("docs/evidence"))))
            assert raw["asOf"] == expected["asOf"] == pack["asOf"]
            assert expected["rawInputSha256"] == pack["rawSha256"]
            assert raw["independentFromImplementation"] is False
        output.mkdir(parents=True)
        for entry in entries:
            destination = output.joinpath(*PurePosixPath(entry.filename).parts)
            assert destination.is_relative_to(output)
            destination.parent.mkdir(parents=True, exist_ok=True)
            with destination.open("xb") as target:
                target.write(bundle.read(entry.filename))
    result = {"zipSha256": ZIP_SHA, "runtimeSha": RUNTIME_SHA,
              "deliveryFilesVerified": len(checked), "files": checked,
              "gitBlobMatches": git_checked, "canonicalManifestSha256": digest(canonical_bytes),
              "sourceInputsModified": False, "officialPass": 0}
    (output / "receipt-verification.json").write_bytes((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode())
    return result


if __name__ == "__main__":
    assert len(sys.argv) == 3, "Usage: python receive-canonical.py ZIP NEW_OUTPUT"
    result = receive(sys.argv[1], sys.argv[2])
    print(json.dumps({"zipSha256": result["zipSha256"], "deliveryFilesVerified": result["deliveryFilesVerified"],
                      "gitBlobMatches": len(result["gitBlobMatches"]), "sourceInputsModified": False}))
