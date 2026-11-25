"""Receive exact official API/DB handoff bytes; never execute attached files."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import stat
import sys
import zipfile

ZIP_SHA = "0977aac65b49774b826b17c13e8b82b19ed3cae95b5ac2f8b7b80bc07eb33e5a"
PREFIX = "sprint7-official-api-db-20261124/"
sha = lambda b: hashlib.sha256(b).hexdigest()


def receive(archive, output):
    archive, output = Path(archive).resolve(), Path(output).resolve()
    assert not output.exists(), "OUTPUT_MUST_BE_NEW"
    assert sha(archive.read_bytes()) == ZIP_SHA, "ZIP_BYTES_CHANGED"
    with zipfile.ZipFile(archive) as z:
        entries = z.infolist()
        names = [i.filename for i in entries]
        assert len(names) == len(set(names)) == 18
        assert sum(i.file_size for i in entries) < 2_000_000
        for entry in entries:
            p = PurePosixPath(entry.filename)
            assert not p.is_absolute() and ".." not in p.parts and "\\" not in entry.filename
            assert entry.filename.startswith(PREFIX) and not stat.S_ISLNK(entry.external_attr >> 16)
        manifest_bytes = z.read(PREFIX + "manifest.json")
        manifest = json.loads(manifest_bytes)
        assert sorted(PREFIX + f["path"] for f in manifest["files"]) == sorted(set(names) - {PREFIX + "manifest.json"})
        checked = []
        for file in manifest["files"]:
            data = z.read(PREFIX + file["path"])
            assert len(data) == file["bytes"] and sha(data) == file["sha256"]
            checked.append({**file, "status": "MATCH"})
        output.mkdir(parents=True)
        for entry in entries:
            relative = PurePosixPath(entry.filename).relative_to(PREFIX.rstrip("/"))
            target = output.joinpath(*relative.parts)
            assert target.is_relative_to(output)
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("xb") as stream:
                stream.write(z.read(entry.filename))
    result = {"zipSha256": ZIP_SHA, "filesVerified": checked,
              "manifestSha256": sha(manifest_bytes), "sourceBytesModified": False}
    (output / "receipt-verification.json").write_bytes((json.dumps(result, indent=2) + "\n").encode())
    return result


if __name__ == "__main__":
    assert len(sys.argv) == 3, "Usage: python receive-official.py ZIP NEW_OUTPUT"
    result = receive(*sys.argv[1:])
    print(json.dumps({"zipSha256": ZIP_SHA, "filesVerified": len(result["filesVerified"]), "manifestSha256": result["manifestSha256"]}))
