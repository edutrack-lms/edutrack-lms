"""Export exact public build receipts/recipes and own-role metadata only. No actual preflight/load."""
import hashlib,json,os,re,stat,subprocess,sys,tempfile,uuid,zipfile
from pathlib import Path
from datetime import datetime,timezone
APP = '49013ec4c7a17a85c030f6bd6998a26a2b4297cd'

TOOLING = '7ceb1b3dd0e46c83f5c85c4f67748204569858bf'

PREP = Path('/home/vantu/edutrack-helper-prep-znwkzaa9')

ROOT = Path('/home/vantu/edutrack-s7-49013ec4')

COLLECTOR = 'sha256:f91912c719de8a0bdde1d4dc78e797a108280d07c543e8602bd266817160dcb1'

HELPER = '57ea03ab2c77bbe7bc707dc43656b1c90da885fbcc2a279abe184ebc882846c9'

ENGINE = 'ba5bab4e-7f15-44f9-bd2d-926071ecc279'

IMAGE_FORMAT = '{"id":{{json .Id}},"digests":{{json .RepoDigests}},"os":{{json .Os}},"architecture":{{json .Architecture}},"defaultUser":{{with .Config}}{{json (index . "User")}}{{else}}null{{end}}}'

SOCKET = 'unix:///var/run/docker.sock'

CURRENT_STEP = 'LOCAL_INPUT_CHECKS'

def stage(name):
    global CURRENT_STEP
    CURRENT_STEP = name
    print('CHECK_STEP=' + name, flush=True)

def safe_error(stderr):
    text = stderr.decode(errors='replace') if isinstance(stderr, bytes) else str(stderr)
    text = re.sub(r'https?://[^\s\"\'<>]+', '[url omitted]', text)
    text = re.sub(r'(?i)\b(?:bearer|basic)\s+\S+', '[authorization omitted]', text)
    text = re.sub(r'(?i)((?:password|token|secret|authorization|cookie)[\w-]*\s*[:=]\s*)[^\s,;]+', r'\1[omitted]', text)
    return text.strip()[:1800]

def command_failure(argv, code, stdout, stderr):
    # Keep complete diagnostics privately. Only public metadata-command errors
    # may appear on console; build output is never dumped into the group report.
    directory = Path(tempfile.mkdtemp(prefix='edutrack-role-command-error-', dir='/home/vantu'))
    for name, data in (('stdout.log', stdout), ('stderr.log', stderr)):
        fd = os.open(directory / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'wb') as f:
            f.write(data or b'')
    description = safe_error(stderr)
    reason = 'DOCKER_COMMAND_FAILED'
    if re.search(r'(?i)no such (?:image|object)|image .* not found', description):
        reason = 'CACHED_IMAGE_MISSING'
    elif re.search(r'(?i)cannot connect|daemon is not running|connection refused|failed to connect', description):
        reason = 'DOCKER_ENGINE_UNAVAILABLE'
    elif re.search(r'(?i)permission denied|access denied', description):
        reason = 'DOCKER_ACCESS_DENIED'
    elif re.search(r'(?i)template parsing|template:|executing .* at <', description):
        reason = 'DOCKER_INSPECT_TEMPLATE_FAILED'
    is_metadata = Path(argv[0]).name == 'docker' and len(argv) > 2 and argv[2] in ('info', 'image', 'pull')
    detail = {'kind': 'HOST_PREPARATION_COMMAND_FAILURE', 'step': CURRENT_STEP,
              'exitCode': code, 'reason': reason, 'privateDiagnostics': str(directory),
              'error': description if is_metadata else 'See private diagnostic files; build output not published.'}
    save(directory / 'diagnostic.json', detail)
    print(json.dumps(detail), flush=True)
    error = ValueError('COMMAND_FAILED:' + CURRENT_STEP + ':' + reason)
    error.diagnostic_reason = reason
    raise error

def require(ok, code):
    if not ok:
        raise ValueError(code)

def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def execute(argv, timeout=30):
    env = os.environ.copy()
    for key in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY',
                'DOCKER_CERT_PATH', 'DOCKER_API_VERSION',
                'BUILDX_BUILDER', 'DOCKER_DEFAULT_PLATFORM', 'BUILDKIT_HOST'):
        env.pop(key, None)
    # Preserve Desktop's client configuration/plugin location, as the successful
    # collector builder does. The Engine endpoint remains explicitly pinned.
    try:
        result = subprocess.run(argv, capture_output=True, timeout=timeout, env=env)
    except subprocess.TimeoutExpired as error:
        command_failure(argv, 'TIMEOUT', error.stdout, error.stderr)
    except OSError as error:
        command_failure(argv, 'OS_ERROR_' + str(error.errno), b'', str(error).encode())
    if result.returncode:
        command_failure(argv, result.returncode, result.stdout, result.stderr)
    return result.stdout.decode().strip()

def docker(*args, timeout=30):
    return execute(['docker', '--host=' + SOCKET, *args], timeout)

def image(ref):
    return json.loads(docker('image', 'inspect', '--format', IMAGE_FORMAT, ref))

def private_read(path):
    p = Path(path)
    s = p.lstat()
    require(stat.S_ISREG(s.st_mode) and s.st_uid == os.getuid() and
            stat.S_IMODE(s.st_mode) == 0o600, 'PRIVATE_RECEIPT_REQUIRED')
    return json.loads(p.read_text())

def save(path, data):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as f:
        json.dump(data, f, indent=2)
        f.write('\n')

CONTAINER_FORMAT = ('{"id":{{json .Id}},"image":{{json .Image}},"pid":{{json .State.Pid}},'
    '"startedAt":{{json .State.StartedAt}},"running":{{json .State.Running}},'
    '"defaultExecUser":{{json .Config.User}},"privileged":{{json .HostConfig.Privileged}},'
    '"pidMode":{{json .HostConfig.PidMode}},"cgroupnsMode":{{json .HostConfig.CgroupnsMode}},'
    '"readOnlyRootfs":{{json .HostConfig.ReadonlyRootfs}},"capAdd":{{json (index .HostConfig "CapAdd")}},'
    '"capDrop":{{json (index .HostConfig "CapDrop")}},"securityOpt":{{json .HostConfig.SecurityOpt}},'
    '"groupAdd":{{json (index .HostConfig "GroupAdd")}},"tmpfs":{{json (index .HostConfig "Tmpfs")}},'
    '"networkMode":{{json .HostConfig.NetworkMode}},"portBindings":{{json (index .HostConfig "PortBindings")}},'
    '"mounts":{{json .Mounts}},"nanoCpus":{{json .HostConfig.NanoCpus}},'
    '"memoryLimitBytes":{{json .HostConfig.Memory}},"restartPolicy":{{json .HostConfig.RestartPolicy}}}')

def inspect_role(name):
    return json.loads(docker('inspect', '--format', CONTAINER_FORMAT, name))


def copy_verified_public(name, path, expected, out, windows_bootstrap=False):
    require(not Path(name).is_absolute() and '..' not in Path(name).parts,'SAFE_PACKET_PATH_REQUIRED')
    p=Path(path);s=p.lstat()
    windows_source=windows_bootstrap and name.startswith('bootstrap/') and p.suffix=='.ps1' and str(p.parent)=='/mnt/c/Users/ADMIN/Downloads'
    require(stat.S_ISREG(s.st_mode) and (s.st_uid==os.getuid() or windows_source) and p.resolve()==p and s.st_size<=2*1024*1024,'OWNED_BOUNDED_PUBLIC_FILE_REQUIRED')
    data=p.read_bytes()
    require(hashlib.sha256(data).hexdigest()==expected,'PUBLIC_FILE_HASH_MISMATCH:'+name)
    dest=out/name;dest.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    fd=os.open(dest,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as f:f.write(data)


def validate_probe(snapshot):
    allowed={'version','scope','startedAt','finishedAt','durationMicros','uptimeSeconds','bootId','pidNamespace',
        'samplerPid','samplerExcluded','rootPid','expectedName','rootInstanceStable','processes','summary','censusErrors','limitations'}
    process_fields={'pid','ppid','name','state','startTicks','userTicks','systemTicks','waitedUserTicks','waitedSystemTicks',
        'rssBytes','pssBytes','pssError','uid','namespacePids','cgroupMembership'}
    require(isinstance(snapshot,dict) and not set(snapshot)-allowed,'UNKNOWN_PROBE_FIELDS_REFUSED')
    require(all(isinstance(p,dict) and not set(p)-process_fields for p in snapshot.get('processes',[])),
            'UNKNOWN_PROCESS_FIELDS_REFUSED')
    require(snapshot.get('rootPid')==1 and snapshot.get('samplerExcluded') is True,'ROLE_ROOT_AND_SAMPLER_SCOPE_REQUIRED')
    return snapshot


def capture_role(role, record, name):
    actual=inspect_role(record['id'])
    require(actual['id']==record['id'] and actual['image']==record['image'] and actual['running'] and actual['pid']>0,'EXACT_RUNNING_ROLE_REQUIRED:'+role)
    require(actual['defaultExecUser']==record['defaultExecUser'] and not actual['privileged'] and not actual['capAdd'],
            'ROLE_SECURITY_CHANGED:'+role)
    prefix=['exec']+(['--user','postgres'] if role=='db' else [])+[record['id']]
    helper='/tmp/tu-proc-probe-tu-20261202' if role=='db' else '/tu-proc-probe'
    actual_hash=docker(*prefix,'sha256sum',helper).split()[0]
    require(actual_hash==HELPER,'ACTUAL_ROLE_HELPER_HASH_MISMATCH:'+role)
    uid=int(docker(*prefix,'id','-u'));gid=int(docker(*prefix,'id','-g'))
    snap=validate_probe(json.loads(docker(*prefix,helper,'--root','1','--expected-name',{'db':'postgres','sut':'node','generator':'k6'}[role])))
    cgroup_namespace=docker(*prefix,'readlink','/proc/self/ns/cgroup')
    self_membership=docker(*prefix,'cat','/proc/self/cgroup')
    after=inspect_role(record['id'])
    require(after['running'] and all(actual[k]==after[k] for k in ('id','image','pid','startedAt')),
            'ROLE_CHANGED_DURING_METADATA_CAPTURE:'+role)
    root=next((p for p in snap['processes'] if p['pid']==1),None)
    require(root is not None,'ROLE_ROOT_PROCESS_MISSING:'+role)
    return {'scope':'OWN_ROLE_NAMESPACE_METADATA_NOT_ENGINE_HOST_JOIN_NOT_PREFLIGHT_NOT_QUALIFICATION',
        'containerName':name,'before':actual,'after':after,
        'instanceChangedSincePreviousPlan':any(actual[k]!=record[k] for k in ('pid','startedAt')),
        'helperSha256':actual_hash,'execUid':uid,'execGid':gid,'rootProcessUid':root['uid'],
        'roleCgroupNamespace':cgroup_namespace,'roleSelfCgroupMembership':self_membership,
        'snapshot':snap,'actualPreflight':'NOT_RUN','fullCampaignAllowed':False}


def make_zip(out, destination):
    destination=Path(destination)
    require(destination.is_absolute() and destination.parent.resolve()==destination.parent and destination.parent.is_dir() and
            str(destination.parent).startswith('/mnt/') and destination.parent.name=='Downloads' and
            re.fullmatch(r'Tu_PR183_Host_Peer_Packet_[a-f0-9]{32}\.zip',destination.name),
            'EXPLICIT_WINDOWS_DOWNLOADS_ZIP_REQUIRED')
    entries=[]
    for p in sorted(out.rglob('*')):
        require(not p.is_symlink(),'PACKET_SYMLINK_REFUSED')
        if p.is_file():entries.append({'path':str(p.relative_to(out)),'bytes':p.stat().st_size,'sha256':sha(p)})
    save(out/'packet-manifest.json',{'kind':'SANITIZED_HOST_PREPARATION_PEER_PACKET','files':entries,
         'scope':'Exact hashed public receipts/control logs/recipes plus own-role metadata. No env/key/config values, dump, binaries, source DB rows or actual Engine-host preflight.'})
    with zipfile.ZipFile(destination,'x',compression=zipfile.ZIP_DEFLATED) as archive:
        for p in sorted(out.rglob('*')):
            if p.is_file():archive.write(p,str(p.relative_to(out)))
    return {'zipPath':str(destination),'zipBytes':destination.stat().st_size,'zipSha256':sha(destination),'fileCount':len(entries)+1}


EXPECTED_FILES = {'receipts/helper-build.json': ('/home/vantu/edutrack-helper-prep-znwkzaa9/helper-build/build.json', 'ba8e63f20a5eb4dd2827f0cabb2f8d71eafa6ff9f6327911db672323c7dd43ec'), 'controls/python-controls.txt': ('/home/vantu/edutrack-helper-prep-znwkzaa9/python-controls.txt', 'a6aff724471b6067f43808d6a5403f9dcca921cc77e03fd72408e2fd3e2969fe'), 'controls/go-controls.txt': ('/home/vantu/edutrack-helper-prep-znwkzaa9/helper-build/go-controls.txt', 'ce732ae63ad37c8e5233474258d0605bea4b3010cbd87137bfcda2573a901d1d'), 'receipts/collector-build.json': ('/home/vantu/edutrack-helper-prep-znwkzaa9/collector-build-1/collector-build.json', '106237e19bb59b057cbf431703a738fd095364e835e28f5c57cb169e5db786e0'), 'recipes/collector.Dockerfile': ('/home/vantu/edutrack-helper-prep-znwkzaa9/collector-build-1/collector.Dockerfile', '8e814936d9827ac599c1f0ab9200c4dc06322a928d218be82953f77a8f40657b'), 'receipts/role-image-plan.json': ('/home/vantu/edutrack-role-image-plan-n7u3jwma/role-image-plan.json', '755a90a76ed6973e79e093b284684a2c17c52114e08e80613e44be9263facf4b'), 'receipts/failed-role-stack-plan.json': ('/home/vantu/edutrack-role-stack-prep-ttvuizoa/role-stack-plan.json', 'ddc03f7c6c8ee3bf6b6d66204645777f111e844a76e96b50e18d962ba3eaef5d'), 'recipes/init-roles.sh': ('/home/vantu/edutrack-role-stack-prep-ttvuizoa/init-roles.sh', 'f51a39ca363af435220937148295d51ab76bca0e6c6fe7847ee26b9fed07f2f1'), 'receipts/repair-role-stack-plan.json': ('/home/vantu/edutrack-sut-permission-repair-lz1corjb/repair-role-stack-plan.json', '408a2b0f1f2748ede72b7a95bd5aa7c52c45472645927fa13a65630eedc3a5be'), 'plan/launcher.json': ('/home/vantu/edutrack-sut-permission-repair-lz1corjb/launcher.json', 'd437423cd4c5614c30e6318347f4bfb2eb3d118faedf444854767530c5152192'), 'recipes/repair.Dockerfile': ('/home/vantu/edutrack-sut-permission-repair-lz1corjb/Dockerfile', 'c482eeb14de5affddca63ed747341371412197c67cd9758677fdbab62e704f16'), 'recipes/repair-public-dirs.cjs': ('/home/vantu/edutrack-sut-permission-repair-lz1corjb/repair-public-dirs.cjs', 'a9a2348838277a6d982b001a95174fba7a285530fff9720f46f138129916895c'), 'receipts/public-source-manifest.json': ('/home/vantu/edutrack-sut-permission-repair-lz1corjb/public-source-manifest.json', 'f566be3226db6b051b4598e484565883e5bdd1150490e7fca2b4af7ae520f71a'), 'recipes/db.Dockerfile': ('/home/vantu/edutrack-role-image-plan-n7u3jwma/db/Dockerfile', '525ccf21d314fc7843cb7814e2f1548054d944797dca445ccd62ca72b17b4572'), 'recipes/sut.Dockerfile': ('/home/vantu/edutrack-role-image-plan-n7u3jwma/sut/Dockerfile', '31bb312036e4234fd448023168c2a5ff6c4d733429d3dacc4fe1af67272dde1e'), 'recipes/generator.Dockerfile': ('/home/vantu/edutrack-role-image-plan-n7u3jwma/generator/Dockerfile', '02fb73ccf6a00748c0a2b71509ca5874a591a5217f9d580428992c6541346024'), 'tooling/build_collector.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/build_collector.py', '79c26d8bc3706cb21c1d18bda7f99c500d5c8af65209e75906d8bb053cb02eb9'), 'tooling/probe.go': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/probe.go', 'a4d8fb84d5bb31df7893d78d143c0380de8e09d22bbca8bd4ec59203c5ad4507'), 'tooling/preflight.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/preflight.py', 'dfa86c680c5c9ccc0869d8a3f992eb27d60e7a1b82272e5c28bc9334184e972d'), 'tooling/monitor.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/monitor.py', 'fc0bc2c2f1275a0acf93dc981871d4be7d4a47c1c3628df634cb269ac1010b7c'), 'tooling/README.md': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/README.md', '98896d521750d809464588291b56fe5ebdf4bc45435352dd28fcedc1b173df2f'), 'tooling/LAUNCHER.md': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/LAUNCHER.md', '78bddc1e3c685f06a88346c9a0eceff34b41a68f0c7950982cf5e187e3393452'), 'tooling/collector.Dockerfile': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/collector.Dockerfile', '8e814936d9827ac599c1f0ab9200c4dc06322a928d218be82953f77a8f40657b'), 'tooling/build_helper.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/build_helper.py', '5ff904607ac605e92d30f28e5e85ed6f9a5540b4b9083d5777f6667e5870004b'), 'tooling/test_monitor.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/test_monitor.py', 'bcb038e174e2bf1465b1c5ea013b77f985dd2465201131c8f155a2bacc6ab773'), 'tooling/test_preflight.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/test_preflight.py', 'f752923a58232103d847f58a9458bbc45ab7c19915b2814ed1c8da10e65d1319'), 'tooling/probe_test.go': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/probe_test.go', '3a39ee438157e3ae775d9acc760fe42c48f9124377e221bdde1faa77d28c8aea'), 'tooling/role_cgroups.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/role_cgroups.py', 'ea55325df8633b0688ff2cadcc1b36cdcad591ef2d90f3e1a0e5deddb16a4284'), 'tooling/test_role_cgroups.py': ('/home/vantu/edutrack-helper-prep-znwkzaa9/tooling/scripts/process-monitor/test_role_cgroups.py', 'd1105ef688c1ef651429906c191f8bdef2e526c3fdd31d3a67aae85eecab916d')}
OPTIONAL_BOOTSTRAPS = {'bootstrap/Tu_Prepare_Helper_20261202.ps1': ('/mnt/c/Users/ADMIN/Downloads/Tu_Prepare_Helper_20261202.ps1', 'f54aa02e0c39bdb9e1df12ac4b53eddbe396b60d262c5717e56cbd1c430ac7e9'), 'bootstrap/Tu_Build_Collector_20261202.ps1': ('/mnt/c/Users/ADMIN/Downloads/Tu_Build_Collector_20261202.ps1', '91f228cfe4895409ae6dd7057ea75b90fc7b1461da913a184f61bbc9f5536834'), 'bootstrap/Tu_Prepare_Role_Images_Plan_20261202_v3.ps1': ('/mnt/c/Users/ADMIN/Downloads/Tu_Prepare_Role_Images_Plan_20261202_v3.ps1', '35db27bfd5d941af0a4c28eb7df9b4fa1ac0c8c3ac18082781bf11e46aec7587'), 'bootstrap/Tu_Start_Isolated_Roles_Plan_20261202.ps1': ('/mnt/c/Users/ADMIN/Downloads/Tu_Start_Isolated_Roles_Plan_20261202.ps1', 'b7f5ec70b862954e480c3cc5d6e2a68bd23feb3f89474ceefad934031f8e70f3'), 'bootstrap/Tu_Repair_SUT_Resume_Roles_20261202.ps1': ('/mnt/c/Users/ADMIN/Downloads/Tu_Repair_SUT_Resume_Roles_20261202.ps1', '9fbe4416f75ef5c25c08f522d69ecca7af524b8182da81949575c4fa165a3d74')}
EXPECTED_ROLES = {'db': {'id': '07ce5d299f98f4cae19d96e4ec9c41e219328aee08b092d69b37076df001591e', 'image': 'sha256:e683974984cc297ae452bc3e0a485338378d8fd576d85e80fd27425fbd8a3263', 'pid': 1073, 'startedAt': '2026-12-02T12:37:29.003557237Z', 'running': True, 'defaultExecUser': '0:0', 'privileged': False, 'pidMode': '', 'cgroupnsMode': 'private', 'readOnlyRootfs': False, 'capAdd': None, 'capDrop': None, 'securityOpt': ['no-new-privileges'], 'groupAdd': None, 'tmpfs': None, 'networkMode': 'edutrack-s7-tu-986f511c8261-network', 'portBindings': {}, 'mounts': [{'Destination': '/docker-entrypoint-initdb.d/10-tu-roles.sh', 'Mode': '', 'Propagation': 'rprivate', 'RW': False, 'Source': '/run/desktop/mnt/host/wsl/docker-desktop-bind-mounts/Ubuntu/00305f371078c0fb27364bf8614c4511124a9f953e8af6cd4ef0b0910d123ec4', 'Type': 'bind'}, {'Destination': '/var/lib/postgresql/data', 'Driver': 'local', 'Mode': 'z', 'Name': 'edutrack-s7-tu-986f511c8261-pgdata', 'Propagation': '', 'RW': True, 'Source': '/var/lib/docker/volumes/edutrack-s7-tu-986f511c8261-pgdata/_data', 'Type': 'volume'}], 'nanoCpus': 1000000000, 'memoryLimitBytes': 805306368, 'restartPolicy': {'MaximumRetryCount': 0, 'Name': 'no'}}, 'sut': {'id': '2a5d9be9add6118e7eaae15d700f2e4996526d9446d43ac1a4eff55a1b908b4b', 'image': 'sha256:297a8b0ad2c99a74b57713cc421ba154574a57f09b2be21d9e68aa8f70217379', 'pid': 22920, 'startedAt': '2026-12-02T13:15:04.315270426Z', 'running': True, 'defaultExecUser': '1000:1000', 'privileged': False, 'pidMode': '', 'cgroupnsMode': 'private', 'readOnlyRootfs': True, 'capAdd': None, 'capDrop': ['ALL'], 'securityOpt': ['no-new-privileges'], 'groupAdd': None, 'tmpfs': {'/tmp': 'rw,noexec,nosuid,nodev,size=16m,mode=1777'}, 'networkMode': 'edutrack-s7-tu-986f511c8261-network', 'portBindings': {}, 'mounts': [], 'nanoCpus': 2000000000, 'memoryLimitBytes': 805306368, 'restartPolicy': {'MaximumRetryCount': 0, 'Name': 'no'}}, 'generator': {'id': '3ef296815bb720c6760f320a09f094607e38a918567fc87ecc23fc68e7223dd5', 'image': 'sha256:5ba76ae54168b742215cf4a1750b420e78d1a0b9207f5fc3a6192d78d872443d', 'pid': 22999, 'startedAt': '2026-12-02T13:15:06.657315627Z', 'running': True, 'defaultExecUser': '12345:12345', 'privileged': False, 'pidMode': '', 'cgroupnsMode': 'private', 'readOnlyRootfs': True, 'capAdd': None, 'capDrop': ['ALL'], 'securityOpt': ['no-new-privileges'], 'groupAdd': None, 'tmpfs': {'/tmp': 'rw,noexec,nosuid,nodev,size=16m,mode=1777'}, 'networkMode': 'container:2a5d9be9add6118e7eaae15d700f2e4996526d9446d43ac1a4eff55a1b908b4b', 'portBindings': {}, 'mounts': [], 'nanoCpus': 2000000000, 'memoryLimitBytes': 536870912, 'restartPolicy': {'MaximumRetryCount': 0, 'Name': 'no'}}}
ROLE_NAMES = {'db': 'edutrack-s7-tu-986f511c8261-db', 'sut': 'edutrack-s7-tu-986f511c8261-sut-rc4f486b5', 'generator': 'edutrack-s7-tu-986f511c8261-generator-rc4f486b5'}

def main(destination):
    os.umask(0o077)
    require(os.getuid()==1000 and os.getgid()==1000,'EXPECTED_OWNER_REQUIRED')
    stage('VERIFY_ENGINE_AND_COPY_HASHED_PUBLIC_RECEIPTS')
    require(docker('info','--format','{{.ID}}')==ENGINE,'LOCAL_ENGINE_CHANGED')
    out=Path(tempfile.mkdtemp(prefix='edutrack-pr183-peer-packet-',dir='/home/vantu'))
    print('PRIVATE_PEER_PACKET='+str(out),flush=True)
    report={'kind':'SANITIZED_RECEIPTS_AND_OWN_ROLE_METADATA_NOT_ACTUAL_PREFLIGHT',
        'applicationSha':APP,'executionTooling':TOOLING,'engineId':ENGINE,'copiedVerifiedPublicFiles':[],
        'optionalBootstrapWarnings':[],'roleMetadata':{},'findings':[],
        'captureStartedAtUtc':datetime.now(timezone.utc).isoformat(),
        'actualPreflight':'NOT_RUN','qualification':'NOT_RUN','campaign':'0/6','NFR05':'NOT_EVALUATED',
        'fullCampaignAllowed':False,'canLaunchPreflight':False,
        'scope':'Existing dedicated test roles only, helper own-PID-namespace metadata/PSS and public source hashes. No witness/collector creation or hostPID/proc/cgroup mounts, load, HTTP, DB queries, build, pull, start, reset or permission changes.'}
    report['applicationCheckoutActualHead']=execute(['git','-C',str(ROOT),'rev-parse','HEAD'])
    report['applicationCheckoutDirty']=bool(execute(['git','-C',str(ROOT),'status','--porcelain']))
    if report['applicationCheckoutActualHead']!=APP or report['applicationCheckoutDirty']:
        report['findings'].append({'scope':'checkout','code':'CLEAN_PINNED_CHECKOUT_NOT_CONFIRMED'})
    for name,(source,expected) in EXPECTED_FILES.items():
        copy_verified_public(name,source,expected,out);report['copiedVerifiedPublicFiles'].append(name)
    for name,(source,expected) in OPTIONAL_BOOTSTRAPS.items():
        try:copy_verified_public(name,source,expected,out,windows_bootstrap=True);report['copiedVerifiedPublicFiles'].append(name)
        except (OSError,ValueError) as error:
            report['optionalBootstrapWarnings'].append({'path':name,'status':str(error) if isinstance(error,ValueError) else type(error).__name__,'unknownBytesNotIncluded':True})
    snapshots_dir=out/'role-only';snapshots_dir.mkdir(mode=0o700)
    for role,expected in EXPECTED_ROLES.items():
        stage('OWN_ROLE_HELPER_METADATA_'+role.upper())
        try:
            result=capture_role(role,expected,ROLE_NAMES[role]);save(snapshots_dir/(role+'.json'),result)
            s=result['snapshot']
            report['roleMetadata'][role]={k:result[k] for k in ('execUid','execGid','rootProcessUid','helperSha256','instanceChangedSincePreviousPlan')}
            report['roleMetadata'][role].update(summary=s['summary'],censusErrors=s['censusErrors'],pidNamespace=s['pidNamespace'],roleCgroupNamespace=result['roleCgroupNamespace'])
            if not s['rootInstanceStable'] or not s['summary']['pssComplete'] or s['censusErrors']:
                report['findings'].append({'role':role,'code':'ROOT_STABILITY_PSS_OR_CENSUS_REQUIRES_PEER','errorsPreserved':True})
        except Exception as error:
            report['findings'].append({'role':role,'code':str(error) if isinstance(error,ValueError) else type(error).__name__})
    stage('VERIFY_PUBLIC_SOURCE_HASHES_INSIDE_SUT')
    manifest=private_read(out/'receipts/role-image-plan.json')['applicationFiles']
    try:
        sut=EXPECTED_ROLES['sut'];before=inspect_role(sut['id'])
        require(before['id']==sut['id'] and before['image']==sut['image'] and before['running'],'EXACT_SUT_REQUIRED')
        paths=['/source/'+name for name in manifest]
        output=docker('exec',sut['id'],'sha256sum',*paths)
        observed={}
        for line in output.splitlines():
            digest,p=line.split(None,1);p=p.strip()
            require(p.startswith('/source/'),'PUBLIC_SOURCE_PATH_REQUIRED')
            observed[p[len('/source/'):]]=digest
        require(observed==manifest,'RUNNING_SUT_PUBLIC_SOURCE_MISMATCH')
        after=inspect_role(sut['id'])
        require(after['running'] and all(before[k]==after[k] for k in ('id','image','pid','startedAt')),'SUT_CHANGED_DURING_SOURCE_CAPTURE')
        save(snapshots_dir/'sut-public-source-hashes.json',{'scope':'PUBLIC_FILES_ONLY_NOT_PRIVATE_ENV_OR_INSTALLED_DEPENDENCY_PROOF',
             'applicationSha':APP,'containerId':sut['id'],'imageId':sut['image'],'verifiedFiles':observed,'count':len(observed)})
        report['runningSutSourceFilesVerified']=len(observed)
    except Exception as error:
        report['findings'].append({'scope':'public-source','code':str(error) if isinstance(error,ValueError) else type(error).__name__})
    report['status']='EXPORTED_PENDING_QUAN_PLAN_PEER' if not report['findings'] else 'EXPORTED_WITH_FINDINGS_PENDING_PEER'
    report['captureFinishedAtUtc']=datetime.now(timezone.utc).isoformat()
    save(out/'export-report.json',report)
    readme='''PR183 host preparation peer packet.\n\nOriginal build receipt/control-log/recipe bytes were copied only after exact expected SHA256 checks. Unknown or edited optional bootstrap scripts are omitted and reported. No private env/key/password/dump/binary is copied.\n\nrole-only/ snapshots execute only the already-hash-verified metadata helper as each role user (postgres for DB), plus id/readlink/cgroup and public source SHA256. Raw census/PSS errors are retained. These are OWN role PID/cgroup namespaces, not Engine-host PID/start/cgroup/ancestor joining. Socket GID1001 is still WSL-side observation until the actual witness/collector proves its mount/credentials. A readonly socket bind does not make Docker API readonly.\n\nDo not run preflight launch until Quan peers the actual plan/permissions. Qualification NOT_RUN, campaign0/6, NFR05 NOT_EVALUATED. Paused generator is not a qualification workload. No script/recipe included in this packet should be automatically executed.\n'''
    (out/'README.txt').write_text(readme)
    # Include THIS public exporter source so its own-role metadata scope can be reviewed.
    self_data=Path(__file__).read_bytes();dest=out/'bootstrap/export-peer-packet.py';dest.parent.mkdir(exist_ok=True,mode=0o700);dest.write_bytes(self_data)
    exported=make_zip(out,destination)
    print(json.dumps({'status':report['status'],**exported,'privatePacketDirectory':str(out),
        'mandatoryVerifiedFiles':len(EXPECTED_FILES),'optionalBootstrapWarnings':report['optionalBootstrapWarnings'],
        'roleMetadata':report['roleMetadata'],'findings':report['findings'],
        'runningSutSourceFilesVerified':report.get('runningSutSourceFilesVerified',0),'actualPreflight':'NOT_RUN',
        'qualification':'NOT_RUN','campaign':'0/6','NFR05':'NOT_EVALUATED'}),flush=True)
    print('ZIP_READY_FOR_PEER; NO_ACTUAL_PREFLIGHT_OR_QUALIFICATION_RUN',flush=True)


if __name__=='__main__':
    try:
        require(len(sys.argv)==2,'WINDOWS_DOWNLOADS_OUTPUT_REQUIRED');main(sys.argv[1])
    except Exception as error:
        print('PEER_PACKET_EXPORT_REFUSED:'+(str(error) if isinstance(error,ValueError) else type(error).__name__),file=sys.stderr);sys.exit(1)

