# Collector build preparation only. Windows PowerShell5.1.
# Uses exact helper/tooling/base digests. Does not start role containers or launcher.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$qaRoot = '/home/vantu/edutrack-helper-prep-znwkzaa9'
$qaTooling = $qaRoot + '/tooling'
$qaPythonBase = 'python@sha256:a61cbd76a882645de7f91423329fe43a67eed60d7da24f9e5331414bb3618b20'
$qaCliBase = 'docker@sha256:f5b8bb0333cfaa027640106e5f02e48b0a8e0c00f7165015f581d58783c76fcf'
$qaExpectedHelper = '57ea03ab2c77bbe7bc707dc43656b1c90da885fbcc2a279abe184ebc882846c9'
$qaOutput = $qaRoot + '/collector-build-1'
$qaFiles = @{
    'scripts/process-monitor/LAUNCHER.md' = '78bddc1e3c685f06a88346c9a0eceff34b41a68f0c7950982cf5e187e3393452'
    'scripts/process-monitor/README.md' = '98896d521750d809464588291b56fe5ebdf4bc45435352dd28fcedc1b173df2f'
    'scripts/process-monitor/build_collector.py' = '79c26d8bc3706cb21c1d18bda7f99c500d5c8af65209e75906d8bb053cb02eb9'
    'scripts/process-monitor/build_helper.py' = '5ff904607ac605e92d30f28e5e85ed6f9a5540b4b9083d5777f6667e5870004b'
    'scripts/process-monitor/collector.Dockerfile' = '8e814936d9827ac599c1f0ab9200c4dc06322a928d218be82953f77a8f40657b'
    'scripts/process-monitor/monitor.py' = 'fc0bc2c2f1275a0acf93dc981871d4be7d4a47c1c3628df634cb269ac1010b7c'
    'scripts/process-monitor/preflight.py' = 'dfa86c680c5c9ccc0869d8a3f992eb27d60e7a1b82272e5c28bc9334184e972d'
    'scripts/process-monitor/probe.go' = 'a4d8fb84d5bb31df7893d78d143c0380de8e09d22bbca8bd4ec59203c5ad4507'
    'scripts/process-monitor/probe_test.go' = '3a39ee438157e3ae775d9acc760fe42c48f9124377e221bdde1faa77d28c8aea'
    'scripts/process-monitor/role_cgroups.py' = 'ea55325df8633b0688ff2cadcc1b36cdcad591ef2d90f3e1a0e5deddb16a4284'
    'scripts/process-monitor/test_monitor.py' = 'bcb038e174e2bf1465b1c5ea013b77f985dd2465201131c8f155a2bacc6ab773'
    'scripts/process-monitor/test_preflight.py' = 'f752923a58232103d847f58a9458bbc45ab7c19915b2814ed1c8da10e65d1319'
    'scripts/process-monitor/test_role_cgroups.py' = 'd1105ef688c1ef651429906c191f8bdef2e526c3fdd31d3a67aae85eecab916d'
}
Write-Host 'Checking exact helper and 13 tooling files before build...'
$qaHashOutput = & wsl -d Ubuntu -- sha256sum ($qaRoot + '/helper-build/tu-proc-probe')
if ($LASTEXITCODE -ne 0) { throw 'Cannot read helper. Stopped before pulls/build.' }
$qaHash = (([string]$qaHashOutput).Trim() -split '\s+')[0]
if ($qaHash -ne $qaExpectedHelper) { throw 'Helper SHA256 does not match the successful build receipt. No build performed.' }
foreach ($qaFile in $qaFiles.Keys) {
    $qaFileHashOutput = & wsl -d Ubuntu -- sha256sum ($qaTooling + '/' + $qaFile)
    if ($LASTEXITCODE -ne 0) { throw ('Cannot read tooling: ' + $qaFile) }
    $qaFileHash = (([string]$qaFileHashOutput).Trim() -split '\s+')[0]
    if ($qaFileHash -ne $qaFiles[$qaFile]) { throw ('Tooling SHA256 mismatch: ' + $qaFile) }
}
& wsl -d Ubuntu -- test -e $qaOutput
if ($LASTEXITCODE -eq 0) { throw 'Collector output already exists. Preserve it and send its result/error; do not overwrite.' }
if ($LASTEXITCODE -ne 1) { throw 'Cannot check collector output directory in Ubuntu. Stopped before pulls/build.' }
Write-Host 'Pulling exact official Python linux/amd64 descriptor...'
& wsl -d Ubuntu -- docker --host=unix:///var/run/docker.sock pull --platform=linux/amd64 $qaPythonBase
if ($LASTEXITCODE -ne 0) { throw 'Python base pull failed. Stopped.' }
Write-Host 'Pulling exact official Docker CLI linux/amd64 descriptor...'
& wsl -d Ubuntu -- docker --host=unix:///var/run/docker.sock pull --platform=linux/amd64 $qaCliBase
if ($LASTEXITCODE -ne 0) { throw 'Docker CLI base pull failed. Stopped.' }
Write-Host 'Building metadata collector with approved PR183 tooling; no role stack/launcher/load...'
& wsl -d Ubuntu -- python3 ($qaTooling + '/scripts/process-monitor/build_collector.py') ($qaRoot + '/helper-build/build.json') $qaPythonBase $qaCliBase $qaOutput
if ($LASTEXITCODE -ne 0) { throw 'Collector build stopped. Keep output directory and send the full error. No role stack or launcher was started.' }
Write-Host ('COLLECTOR_BUILD_RECEIPT=' + $qaOutput + '/collector-build.json')
& wsl -d Ubuntu -- cat ($qaOutput + '/collector-build.json')
if ($LASTEXITCODE -ne 0) { throw 'Cannot read completed collector receipt.' }
Write-Host 'STOPPED_BEFORE_ROLE_PREPARATION_OR_ACTUAL_LAUNCHER. Qualification NOT_RUN; campaign0/6.'
