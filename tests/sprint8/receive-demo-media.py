"""Verify and receive the approved media archive as data; never execute its generator."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import stat
import sys
import zipfile

VIDEO = "edutrack-hoc-chu-dong-120s.mp4"
VIDEO_SHA = "198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245"
ZIP_SHA = "bff35ce4a524b449a002eefb736b1b671d56cabb63fb2a19146a714f1bf33e5d"
digest = lambda data: hashlib.sha256(data).hexdigest()


def receive(archive, output):
    archive, output = Path(archive).resolve(), Path(output).resolve()
    assert not output.exists(), "OUTPUT_MUST_BE_NEW"
    captured = archive.read_bytes()
    assert digest(captured) == ZIP_SHA, "ARCHIVE_BYTES_CHANGED"
    import io
    with zipfile.ZipFile(io.BytesIO(captured)) as bundle:
        entries = bundle.infolist()
        names = [entry.filename for entry in entries]
        assert len(entries) == len(set(names)) == 10
        assert sum(entry.file_size for entry in entries) < 10_000_000
        for entry in entries:
            p = PurePosixPath(entry.filename)
            assert len(p.parts) == 1 and not p.is_absolute() and p.name not in [".", ".."]
            assert "\\" not in p.name and ":" not in p.name and not stat.S_ISLNK(entry.external_attr >> 16)
        checks = json.loads(bundle.read("package-checksums.json"))
        assert len(checks) == 9
        assert sorted(item["file"] for item in checks) == sorted(set(names) - {"package-checksums.json"})
        verified = []
        for item in checks:
            data = bundle.read(item["file"])
            assert len(data) == item["bytes"] and digest(data) == item["sha256"], item["file"]
            verified.append({**item, "status": "MATCH"})
        video = bundle.read(VIDEO)
        assert len(video) == 2_047_778 and digest(video) == VIDEO_SHA, "VIDEO_DIFFERS_FROM_QUAN_HANDOFF"
        manifest = json.loads(bundle.read("media-manifest.json"))
        for key, value in {"file": VIDEO, "bytes": 2_047_778, "sha256": VIDEO_SHA, "mimeType": "video/mp4",
                           "durationSeconds": 120, "width": 320, "height": 240, "fps": 24,
                           "videoCodec": "h264", "audioCodec": "aac", "audioChannels": 2,
                           "audioSampleRate": "48000"}.items():
            assert manifest[key] == value, key
        output.mkdir(parents=True)
        for entry in entries:
            with (output / entry.filename).open("xb") as target:
                target.write(bundle.read(entry.filename))
    result = {"kind": "AN_APPROVED_DEMO_MEDIA_RECEIPT", "date": "2026-12-02", "archiveBytes": len(captured),
              "archiveSha256": ZIP_SHA, "entriesReceived": 10, "checksummedEntries": verified,
              "video": {"file": VIDEO, "bytes": len(video), "sha256": VIDEO_SHA},
              "senderManifestMetadataMatches": True, "bytesModified": False, "archiveCodeExecuted": False,
              "receiverSha256": digest(Path(__file__).read_bytes()), "scope": "OFFLINE_RECEIPT_ONLY_NOT_HTTP_BROWSER_OR_MAC",
              "macAcceptance": False, "releaseAcceptance": False}
    (output / "receipt.json").write_bytes((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode())
    return result


if __name__ == "__main__":
    assert len(sys.argv) == 3, "Usage: python receive-demo-media.py ZIP NEW_OUTPUT"
    result = receive(sys.argv[1], sys.argv[2])
    print(json.dumps({"entries": result["entriesReceived"], "checksummedEntries": len(result["checksummedEntries"]),
                      "videoBytes": result["video"]["bytes"], "videoSha256": result["video"]["sha256"], "status": "MATCH"}))
