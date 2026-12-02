# Preparation for PR183 tooling only; Windows PowerShell5.1.
# Writes a new private helper build in Ubuntu. Does not alter app checkout or run containers.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$qaRepo = 'C:\Users\ADMIN\edutrack-load-qa'
$qaTooling = '7ceb1b3dd0e46c83f5c85c4f67748204569858bf'
if (-not (Test-Path -LiteralPath (Join-Path $qaRepo '.git'))) { throw 'Known Windows clone not found. No clone or checkout was performed.' }
$qaUnique = [Guid]::NewGuid().ToString('N')
$qaArchive = Join-Path ([IO.Path]::GetTempPath()) ('Tu_PR183_' + $qaUnique + '.tar')
$qaBootstrap = Join-Path ([IO.Path]::GetTempPath()) ('Tu_Helper_' + $qaUnique + '.py')
Write-Host 'Fetching exact approved tooling commit through Windows Git credentials...'
& git -C $qaRepo fetch https://github.com/edutrack-lms/edutrack-lms.git $qaTooling
if ($LASTEXITCODE -ne 0) { throw 'Tooling fetch failed. Stopped before running helper preparation.' }
& git -C $qaRepo -c core.autocrlf=false -c core.eol=lf archive --format=tar "--output=$qaArchive" $qaTooling scripts/process-monitor
if ($LASTEXITCODE -ne 0) { throw 'Tooling archive failed.' }
$qaPython = @'
"""Preparation only: authenticate tooling, build trusted helper, discover bases.

No Docker run/build/pull/load/start/exec, no HTTP to the application, no DB action.
The official Go archive download and public registry metadata are network reads.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tarfile
import tempfile
import urllib.request

TOOLING = '7ceb1b3dd0e46c83f5c85c4f67748204569858bf'
APP = '49013ec4c7a17a85c030f6bd6998a26a2b4297cd'
ENGINE_ID = 'ba5bab4e-7f15-44f9-bd2d-926071ecc279'
GO_VERSION = 'go1.27.4'
GO_SHA256 = '7226736c2339719cda28fbf3a54d71aa63bcefe376e98cef00034268dab24840'
GO_URL = 'https://go.dev/dl/go1.27.4.linux-amd64.tar.gz'
EXPECTED = {"scripts/process-monitor/LAUNCHER.md":"12a1c4407db49b113f9a710605c4316962d10495","scripts/process-monitor/README.md":"9002b3eaa0ec5057616f79f7d6fe50e73bdd012f","scripts/process-monitor/build_collector.py":"da1c47bb9723da62f39728622e699bbada35d909","scripts/process-monitor/build_helper.py":"33d11bcd99eea3069d22545b0570ef6f3a224c48","scripts/process-monitor/collector.Dockerfile":"6950b0dae1e4b44fc694a526db3f09455e39044d","scripts/process-monitor/monitor.py":"c9d009d03e5200db9dce97b3d7133d99db0875ae","scripts/process-monitor/preflight.py":"92c48bde9f53d0cead8cab8ec8de2441834a0d76","scripts/process-monitor/probe.go":"4e5f43fc92b213137968dcb009bd18aafe0e6a01","scripts/process-monitor/probe_test.go":"82bdf16c12d17ab78f9c6fd0a9ba61aca57d38dc","scripts/process-monitor/role_cgroups.py":"dde2a11f9e4e467fe7a03680da22eb723cefd74e","scripts/process-monitor/test_monitor.py":"d58ef4e456f09db84d3594c0f30d4bfb0291810e","scripts/process-monitor/test_preflight.py":"b1b5728c1ce39942bf3bfb02d0b9373926a04424","scripts/process-monitor/test_role_cgroups.py":"8d69848d05682b3c6614d49ae1d9fc85c91ca278"}
ROLE_BASES = {
    'sut_node_base_only_not_application_image': 'node@sha256:7c400d78797d8cbe3f6bb21d2227b86af4cd24b0014cc9f62ff989cc16de988e',
    'db_base_only_not_prepared_instance': 'postgres@sha256:727876d274666da0b92a445390ba093c84b8e9f8343e1c53cd4e9a7ab2d85310',
    'generator_base_only_not_running_workload': 'grafana/k6@sha256:6a3ee54ac0e9ff5527923f6295257453dd88012f32f40dadf0eb1b638cbb21c7',
}


def sha(path):
    digest = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def read_process(args, timeout=60):
    env = dict(os.environ)
    for name in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY',
                 'DOCKER_CERT_PATH', 'DOCKER_API_VERSION'):
        env.pop(name, None)
    return subprocess.check_output(args, env=env, timeout=timeout,
                                   stderr=subprocess.PIPE).decode().strip()


def docker(*args):
    return read_process(['docker', '--host=unix:///var/run/docker.sock', *args])


def authenticate_and_extract(archive, output):
    files = {}
    with tarfile.open(archive, 'r:') as bundle:
        for member in bundle:
            if member.isdir():
                continue
            if not member.isfile() or member.name not in EXPECTED or member.name in files or member.size > 1024 * 1024:
                raise ValueError('TOOLING_ARCHIVE_FILE_SET_OR_TYPE_INVALID')
            data = bundle.extractfile(member).read()
            blob = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
            if blob != EXPECTED[member.name]:
                raise ValueError('TOOLING_GIT_BLOB_MISMATCH:' + member.name)
            files[member.name] = data
    if set(files) != set(EXPECTED):
        raise ValueError('TOOLING_ARCHIVE_INCOMPLETE')
    for name, data in files.items():
        path = output / name
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with path.open('xb') as stream:
            stream.write(data)
    return {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}


def discover_collector_base(tag, repository):
    try:
        raw = json.loads(docker('buildx', 'imagetools', 'inspect', '--raw', tag))
        selected = [entry for entry in raw.get('manifests', [])
                    if entry.get('platform', {}).get('os') == 'linux'
                    and entry.get('platform', {}).get('architecture') == 'amd64']
        if len(selected) != 1:
            return {'tag': tag, 'status': 'UNRESOLVED_AMBIGUOUS_OR_SINGLE_MANIFEST',
                    'selectedCount': len(selected), 'approved': False}
        digest = selected[0].get('digest', '')
        if not digest.startswith('sha256:') or len(digest) != 71 or any(x not in '0123456789abcdef' for x in digest[7:]):
            raise ValueError('INVALID_DESCRIPTOR_DIGEST')
        ref = repository + '@' + digest
        try:
            cache = json.loads(docker('image', 'inspect', '--format', '{{json .RepoDigests}}', ref))
            cached = ref in (cache or [])
        except subprocess.SubprocessError:
            cached = False
        return {'tag': tag, 'status': 'PUBLIC_REGISTRY_DESCRIPTOR_DISCOVERED',
                'candidatePinnedRef': ref, 'descriptor': selected[0],
                'cached': cached, 'approved': False,
                'note': 'No pull/build performed; descriptor is a candidate for owner peer.'}
    except (subprocess.SubprocessError, ValueError, OSError) as error:
        return {'tag': tag, 'status': 'REGISTRY_LOOKUP_FAILED',
                'errorType': type(error).__name__, 'approved': False}


def main(archive):
    if sys.version_info < (3, 12) or os.getuid() != 1000 or os.getgid() != 1000:
        raise ValueError('EXPECTED_UBUNTU_USER_1000_AND_PYTHON312_REQUIRED')
    sock = Path('/var/run/docker.sock').stat()
    if not stat.S_ISSOCK(sock.st_mode):
        raise ValueError('LOCAL_UNIX_DOCKER_SOCKET_REQUIRED')
    engine = json.loads(docker('info', '--format',
        '{"id":{{json .ID}},"os":{{json .OSType}},"architecture":{{json .Architecture}},"cpus":{{json .NCPU}},"memoryBytes":{{json .MemTotal}}}'))
    if engine['id'] != ENGINE_ID or engine['os'] != 'linux' or engine['architecture'] not in ('amd64', 'x86_64'):
        raise ValueError('OBSERVED_LOCAL_ENGINE_BINDING_CHANGED')
    app = Path('/home/vantu/edutrack-s7-49013ec4')
    if read_process(['git', '-C', str(app), 'rev-parse', 'HEAD']) != APP or read_process(['git', '-C', str(app), 'status', '--porcelain']):
        raise ValueError('APPLICATION_CANDIDATE_NOT_EXACT_OR_NOT_CLEAN')
    os.umask(0o077)
    root = Path(tempfile.mkdtemp(prefix='edutrack-helper-prep-', dir=str(Path.home())))
    print('PRIVATE_PREPARATION=' + str(root), flush=True)
    tooling = root / 'tooling'
    tooling.mkdir(mode=0o700)
    source_hashes = authenticate_and_extract(archive, tooling)
    source = tooling / 'scripts/process-monitor'
    print('TOOLING_13_BLOBS_MATCH_APPROVED_HEAD=' + TOOLING, flush=True)
    controls = subprocess.run([sys.executable, '-m', 'unittest', 'discover', '-s', str(source), '-p', 'test_*.py', '-v'],
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120,
                              env=dict(os.environ, PYTHONDONTWRITEBYTECODE='1'))
    (root / 'python-controls.txt').write_bytes(controls.stdout)
    if controls.returncode:
        raise ValueError('PYTHON_CONTROLS_FAILED_SEE_PRIVATE_LOG:' + str(root / 'python-controls.txt'))
    print('PYTHON_CONTROL_COMMAND_SUCCEEDED_LOG_RETAINED', flush=True)
    go_archive = root / 'go1.27.4.linux-amd64.tar.gz'
    print('DOWNLOADING_OFFICIAL_GO_ARCHIVE_ABOUT_67MB', flush=True)
    with urllib.request.urlopen(GO_URL, timeout=60) as response, go_archive.open('xb') as output:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            output.write(chunk)
    if sha(go_archive) != GO_SHA256:
        raise ValueError('OFFICIAL_GO_ARCHIVE_SHA256_MISMATCH')
    print('OFFICIAL_GO_ARCHIVE_CHECKSUM_MATCHES', flush=True)
    helper_dir = root / 'helper-build'
    subprocess.run([sys.executable, str(source / 'build_helper.py'), str(go_archive),
                    GO_SHA256, GO_VERSION, str(helper_dir)], check=True, timeout=660)
    helper = json.loads((helper_dir / 'build.json').read_text())
    if helper['binarySha256'] != sha(helper_dir / 'tu-proc-probe'):
        raise ValueError('BUILT_HELPER_RECEIPT_MISMATCH')
    python_log = controls.stdout.decode(errors='replace')
    ran = re.search(r'^Ran (\d+) tests? in ', python_log, re.M)
    python_counts = {'ran': int(ran[1]) if ran else None,
                     'skipped': len(re.findall(r'^test_.* \.\.\. skipped ', python_log, re.M)),
                     'commandExitCode': controls.returncode}
    go_log = (helper_dir / 'go-controls.txt').read_text()
    go_counts = {key: len(re.findall(r'^--- ' + key + r': ', go_log, re.M))
                 for key in ('PASS', 'FAIL', 'SKIP')}
    if go_counts != {'PASS': 10, 'FAIL': 0, 'SKIP': 0}:
        raise ValueError('GO_CONTROL_COUNTS_REQUIRE_PEER_REVIEW')
    images = {}
    image_format = '{"id":{{json .Id}},"digests":{{json .RepoDigests}},"os":{{json .Os}},"architecture":{{json .Architecture}}}'
    for role, ref in ROLE_BASES.items():
        try:
            images[role] = {'ref': ref, 'metadata': json.loads(docker('image', 'inspect', '--format', image_format, ref))}
        except subprocess.SubprocessError:
            images[role] = {'ref': ref, 'status': 'CACHED_BASE_NOT_FOUND'}
    bases = [discover_collector_base('python:3.12-alpine', 'python'),
             discover_collector_base('docker:29.8.0-cli', 'docker')]
    report = {'kind': 'HOST_HELPER_PREPARATION_NOT_ACTUAL_PREFLIGHT', 'applicationSha': APP,
              'applicationRoot': str(app), 'toolingCommitSha': TOOLING,
              'toolingSourceSha256': source_hashes, 'engine': engine,
              'uid': os.getuid(), 'gid': os.getgid(), 'groups': os.getgroups(),
              'socket': {'endpoint': 'unix:///var/run/docker.sock', 'uid': sock.st_uid,
                         'gid': sock.st_gid, 'mode': oct(stat.S_IMODE(sock.st_mode)),
                         'groupApproval': 'PENDING_OWNER_PLAN_REVIEW'},
              'helperBuildReceipt': str(helper_dir / 'build.json'), 'helper': helper,
              'pythonControlsObserved': python_counts, 'goControlsObserved': go_counts,
              'pythonControlsLogSha256': sha(root / 'python-controls.txt'),
              'goControlsLogSha256': sha(helper_dir / 'go-controls.txt'),
              'collectorBaseCandidates': bases, 'roleBaseCandidates': images,
              'collectorImage': None, 'actualRoleInstances': None,
              'canLaunchPreflight': False, 'qualification': 'NOT_RUN',
              'campaign': '0/6', 'NFR05': 'NOT_EVALUATED', 'fullCampaignAllowed': False}
    path = root / 'preparation-report.json'
    with path.open('x') as stream:
        json.dump(report, stream, indent=2)
        stream.write('\n')
    print('PREPARATION_REPORT=' + str(path), flush=True)
    print(json.dumps(report, indent=2), flush=True)
    print('STOPPED_BEFORE_PULL_BUILD_CONTAINERS_LAUNCH_PREFLIGHT_OR_LOAD', flush=True)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: prepare_helper.py EXACT_TOOLING_GIT_ARCHIVE.tar')
    main(Path(sys.argv[1]))

'@
[IO.File]::WriteAllText($qaBootstrap, $qaPython, (New-Object Text.UTF8Encoding($false)))
$qaArchiveLinux = "/mnt/" + $qaArchive.Substring(0,1).ToLowerInvariant() + $qaArchive.Substring(2).Replace("\", "/")
$qaBootstrapLinux = "/mnt/" + $qaBootstrap.Substring(0,1).ToLowerInvariant() + $qaBootstrap.Substring(2).Replace("\", "/")
$qaArchiveLinux = ([string]$qaArchiveLinux).Trim()
$qaBootstrapLinux = ([string]$qaBootstrapLinux).Trim()
& wsl -d Ubuntu -- python3 $qaBootstrapLinux $qaArchiveLinux
if ($LASTEXITCODE -ne 0) { throw 'Preparation stopped. Keep the printed private directory/logs for diagnosis; no workload was started.' }
Write-Host 'Helper preparation finished. Send the PREPARATION_REPORT JSON/output for plan peer. No launcher or qualification was started.'
