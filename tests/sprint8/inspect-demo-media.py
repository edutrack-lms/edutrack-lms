"""Independent local decode of received bytes; not Mac/browser/audio-listening acceptance."""
import hashlib
import json
import math
from pathlib import Path
import sys


def inspect(video_path, output):
    import av
    video_path, output = Path(video_path).resolve(), Path(output).resolve()
    assert not output.exists(), "OUTPUT_MUST_BE_NEW"
    raw = video_path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    assert len(raw) == 2_047_778 and digest == "198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245"
    output.mkdir(parents=True)
    count, audio_frames, samples, values, energy, peak = 0, 0, 0, 0, 0.0, 0.0
    moments, captures = [10, 30, 50, 70, 90, 110], []
    with av.open(str(video_path)) as container:
        assert len(container.streams.video) == len(container.streams.audio) == 1
        video, audio = container.streams.video[0], container.streams.audio[0]
        info = {"durationSeconds": float(container.duration / av.time_base),
                "width": video.codec_context.width, "height": video.codec_context.height,
                "fps": float(video.average_rate), "videoCodec": video.codec_context.name,
                "audioCodec": audio.codec_context.name, "audioChannels": len(audio.codec_context.layout.channels),
                "audioSampleRate": audio.codec_context.sample_rate}
        assert info == {"durationSeconds": 120, "width": 320, "height": 240, "fps": 24,
                        "videoCodec": "h264", "audioCodec": "aac", "audioChannels": 2, "audioSampleRate": 48000}
        for packet in container.demux():
            for frame in packet.decode():
                if isinstance(frame, av.VideoFrame):
                    count += 1
                    timestamp = float(frame.pts * frame.time_base)
                    if moments and timestamp >= moments[0]:
                        at = moments.pop(0)
                        filename = f"frame-{at:03d}s.jpg"
                        frame.to_image().save(output / filename, quality=90)
                        captures.append({"requestedSecond": at, "actualSecond": timestamp, "file": filename})
                elif isinstance(frame, av.AudioFrame):
                    audio_frames += 1
                    samples += frame.samples
                    assert frame.format.name == "fltp", "EXPECTED_AAC_PLANAR_FLOAT_OUTPUT"
                    for plane in frame.planes:
                        # Ignore decoder allocation padding after the actual samples.
                        for value in memoryview(plane).cast("f")[:frame.samples]:
                            assert math.isfinite(value)
                            values += 1
                            energy += value * value
                            peak = max(peak, abs(value))
    assert count == 2880 and audio_frames > 0 and samples > 0 and not moments
    assert energy > 0 and 0 < peak < 1, "AUDIO_SIGNAL_EMPTY_OR_CLIPPING"
    result = {"kind": "AN_LOCAL_MEDIA_FULL_DECODE", "date": "2026-12-02", "videoSha256": digest,
              "videoBytes": len(raw), "metadata": info, "videoFramesDecoded": count,
              "audioFramesDecoded": audio_frames, "audioSamplesPerChannel": samples,
              "decodedAudioSeconds": samples / info["audioSampleRate"],
              "audioSignal": {"nonZero": True, "peak": peak, "peakDb": 20 * math.log10(peak),
                              "rmsDb": 10 * math.log10(energy / values), "observedClipping": False},
              "representativeFrames": captures, "decoder": {"pyav": av.__version__, "python": sys.version.split()[0]},
              "inspectorSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              "status": "OFFLINE_DECODE_PASS", "manualListening": "NOT_RUN", "browserPlayback": "NOT_RUN",
              "macAcceptance": False, "releaseAcceptance": False}
    (output / "decode-report.json").write_bytes((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode())
    return result


if __name__ == "__main__":
    assert len(sys.argv) == 3, "Usage: python inspect-demo-media.py MP4 NEW_OUTPUT"
    result = inspect(sys.argv[1], sys.argv[2])
    print(json.dumps({"status": result["status"], "metadata": result["metadata"], "frames": result["videoFramesDecoded"],
                      "audioSeconds": result["decodedAudioSeconds"], "manualListening": "NOT_RUN", "Mac": "NOT_RUN"}))
