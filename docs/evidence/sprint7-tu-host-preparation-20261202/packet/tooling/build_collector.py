"""Build a metadata-only collector image from an allowlisted private context.

Requires already-cached digest-pinned official bases and a trusted helper build.
Does not start roles, mount the socket into a build, or execute qualification.
"""
import json
import os
from pathlib import Path
import shutil
import sys
import monitor
from preflight import PAYLOAD, IMAGE_FORMAT, ENGINE_FORMAT, docker, sha, save, pinned_base, image_id


def build(helper_receipt, python_base, docker_cli_base, output):
    for ref in (python_base, docker_cli_base): pinned_base(ref)
    receipt = json.loads(monitor.read_private(helper_receipt))
    directory = Path(helper_receipt).parent
    helper = directory / "tu-proc-probe"
    if (receipt["kind"] != "TRUSTED_GO_METADATA_HELPER_BUILD" or
            sha(helper) != receipt["binarySha256"] or receipt["goControls"] != "COMMAND_SUCCEEDED_REVIEW_LOG_COUNTS"):
        raise ValueError("TRUSTED_HELPER_RECEIPT_REQUIRED")
    source = Path(__file__).resolve().parent
    for name in ("probe.go", "probe_test.go"):
        if receipt["sources"][name] != sha(source / name): raise ValueError("HELPER_SOURCE_MISMATCH")
    out = Path(output)
    if not out.is_absolute() or out.exists() or out.parent.resolve().is_relative_to(source.parents[1]):
        raise ValueError("NEW_PRIVATE_CONTEXT_OUTSIDE_REPO_REQUIRED")
    engine = json.loads(docker("info", "--format", ENGINE_FORMAT))
    arch = {"x86_64":"amd64","aarch64":"arm64","amd64":"amd64","arm64":"arm64"}.get(engine["architecture"])
    if engine["os"] != "linux" or arch != receipt["architecture"]: raise ValueError("NATIVE_ENGINE_HELPER_ARCH_REQUIRED")
    bases = {}
    for ref in (python_base, docker_cli_base):
        metadata = json.loads(docker("image", "inspect", "--format", IMAGE_FORMAT, ref))
        if metadata["os"] != "linux" or metadata["architecture"] != arch:
            raise ValueError("NATIVE_BASE_REQUIRED")
        if not any(d.endswith("@" + ref.split("@",1)[1]) for d in (metadata["digests"] or [])):
            raise ValueError("CACHED_DIGEST_BASE_REQUIRED")
        bases[ref] = metadata
    out.mkdir(mode=0o700)
    for name in PAYLOAD + ("collector.Dockerfile",): shutil.copyfile(source / name,out / name)
    shutil.copyfile(helper,out / "tu-proc-probe")
    iid = out / "image-id.txt"
    command = ["build","--network=none","--pull=false","--platform=linux/" + arch,
               "--iidfile",str(iid),"--build-arg","PYTHON_BASE=" + python_base,
               "--build-arg","DOCKER_CLI_BASE=" + docker_cli_base,"--file",str(out / "collector.Dockerfile"),str(out)]
    # Build context contains only public tooling and its static helper; no env/config/dump.
    docker(*command,timeout=300)
    iid.chmod(0o600)
    ident = image_id(iid.read_text().strip())
    metadata = json.loads(docker("image","inspect","--format",IMAGE_FORMAT,ident))
    if metadata["id"] != ident: raise ValueError("BUILT_IMAGE_ID_MISMATCH")
    result = {"kind":"METADATA_COLLECTOR_IMAGE_BUILD","collectorImageId":ident,
              "image":metadata,"bases":bases,"buildArgs":command,"helperBuild":receipt,
              "helperBuildReceiptSha256":sha(helper_receipt),
              "toolingSourceHashes":{n:sha(source / n) for n in PAYLOAD},
              "dockerfileSha256":sha(out / "collector.Dockerfile"),
              "qualification":"NOT_RUN","fullCampaignAllowed":False,
              "imageDigestScope":"Local immutable Docker image configuration ID; registry manifest digest exists only if RepoDigests reports it."}
    save(out / "collector-build.json",result)
    return result


if __name__ == "__main__":
    if len(sys.argv) != 5: raise SystemExit("Usage: build_collector.py helper-build.json python@sha256 docker-cli@sha256 NEW_PRIVATE_OUTPUT")
    result=build(*sys.argv[1:]); print(json.dumps({k:result[k] for k in ("kind","collectorImageId","qualification","fullCampaignAllowed")}))
