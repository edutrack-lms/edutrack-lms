"""Recover the frozen release dataset into a new isolated target from a private kit.

No live-source/config lookup, builds, pulls, seed, migration execution or cutover.
The caller supplies a manifest SHA-256 recorded outside the kit as a trust anchor.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import tarfile
import time
import urllib.request


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(4 * 1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def private_path(path, directory=False):
    path = Path(path)
    if not path.is_absolute() or path.is_symlink() or path.resolve(strict=True) != path:
        raise ValueError('PRIVATE_CANONICAL_ABSOLUTE_PATH_REQUIRED')
    stat = path.stat()
    if stat.st_uid != os.getuid() or stat.st_mode & 0o077:
        raise ValueError('PRIVATE_OWNER_ONLY_PATH_REQUIRED')
    if (directory and not path.is_dir()) or (not directory and not path.is_file()):
        raise ValueError('PRIVATE_PATH_TYPE_INVALID')
    return path


def verify_kit(kit, expected):
    kit = private_path(kit, True)
    manifest_path = private_path(kit / 'manifest.json')
    if not re.fullmatch('[a-f0-9]{64}', expected) or sha(manifest_path) != expected:
        raise ValueError('KIT_MANIFEST_TRUST_ANCHOR_MISMATCH')
    manifest = json.loads(manifest_path.read_text())
    if manifest.get('kind') != 'QUAN_SOURCE_FREE_RELEASE_RECOVERY_KIT_V2':
        raise ValueError('KIT_KIND_INVALID')
    if (manifest.get('applicationSha') != 'b8898364a5fcc1c71862f9cc10942f38b3a27046'
            or manifest.get('releaseManifestSha256') != '044e4daf06f27a207e27b4f5e8498e6a1c4834adb07b1e40dc952472c61b9322'
            or manifest.get('media', {}).get('sha256') != '198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245'
            or manifest.get('media', {}).get('url') != 'http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4'):
        raise ValueError('EXACT_RELEASE_AND_MEDIA_BINDINGS_REQUIRED')
    if any(p.is_symlink() for p in kit.rglob('*')):
        raise ValueError('KIT_SYMLINK_REFUSED')
    actual_files = {str(p.relative_to(kit)) for p in kit.rglob('*') if p.is_file()}
    if actual_files != set(manifest['files']) | {'manifest.json'}:
        raise ValueError('KIT_FILE_SET_MISMATCH')
    for name, item in manifest['files'].items():
        relative = Path(name)
        if relative.is_absolute() or '..' in relative.parts:
            raise ValueError('KIT_PATH_ESCAPE')
        path = private_path(kit / relative)
        if path.stat().st_size != item['bytes'] or sha(path) != item['sha256']:
            raise ValueError('KIT_FILE_INTEGRITY_FAILED')
    for role in ('database', 'backend', 'frontend'):
        if not re.fullmatch('sha256:[a-f0-9]{64}', manifest['images'][role]):
            raise ValueError('KIT_IMAGE_ID_INVALID')
    if manifest.get('scope') != 'FROZEN_RELEASE_DATASET_VERIFICATION_NOT_ACCEPTANCE':
        raise ValueError('KIT_SCOPE_INVALID')
    if manifest.get('database') != 'edutrack_s7_local_test':
        raise ValueError('KIT_DATABASE_UNSUPPORTED')
    return manifest


def write_json(path, value):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(value, stream, indent=2)
        stream.write('\n')


def database_acl_from_dump(sql, database):
    """Decode only the supported database-owner/ACL statements from pg_dump14 SQL.

    The defaults come from acldefault() in the pinned PG14 verifier. Unknown
    grantees, privilege syntax or GRANT OPTION are rejected rather than ignored.
    """
    if database != 'edutrack_s7_local_test':
        raise ValueError('DATABASE_ACL_TARGET_UNSUPPORTED')
    owner_lines = [line for line in sql.splitlines() if line.startswith('ALTER DATABASE ')
                   and ' OWNER TO ' in line]
    if owner_lines != ['ALTER DATABASE ' + database + ' OWNER TO postgres;']:
        raise ValueError('FROZEN_DATABASE_OWNER_UNSUPPORTED')
    lines = [line for line in sql.splitlines() if re.match(r'^(GRANT|REVOKE) ', line)
             and ' ON DATABASE ' in line]
    commands = []
    for line in lines:
        match = re.fullmatch(r'(GRANT|REVOKE) (ALL|CONNECT|CREATE|TEMPORARY|[A-Z, ]+) ON DATABASE '
                             + database + r' (TO|FROM) (postgres|PUBLIC|edutrack_local_runtime|edutrack_local_snapshot);', line)
        if not match or (match[1] == 'GRANT') != (match[3] == 'TO'):
            raise ValueError('FROZEN_DATABASE_ACL_STATEMENT_UNSUPPORTED')
        privileges = ['CREATE', 'CONNECT', 'TEMPORARY'] if match[2] == 'ALL' else match[2].split(', ')
        if any(p not in ('CREATE', 'CONNECT', 'TEMPORARY') for p in privileges):
            raise ValueError('FROZEN_DATABASE_PRIVILEGE_UNSUPPORTED')
        commands.append({'action': match[1], 'privileges': privileges, 'grantee': match[4]})
    return {'database': database, 'owner': 'postgres', 'commands': commands,
            'source': 'Authenticated custom dump rendered by pinned PostgreSQL14 pg_restore --schema-only',
            'schemaSqlSha256': hashlib.sha256(sql.encode()).hexdigest()}


def recover(kit, manifest_sha, output):
    started = time.perf_counter()
    started_at = time.time()
    output = Path(output)
    parent = private_path(output.parent, True)
    if not output.is_absolute() or output.exists() or output.parent != parent:
        raise ValueError('NEW_PRIVATE_OUTPUT_REQUIRED')
    output.mkdir(mode=0o700)
    journal = []
    stage = 'integrity'
    created_containers = []
    target = 'edutrack-release-recovery-' + secrets.token_hex(4)
    network = target + '-net'
    volume = target + '-data'
    success = False
    failure = None
    manifest = None
    endpoint = None

    def mark(name):
        nonlocal stage
        stage = name
        journal.append({'stage': name, 'atEpochMs': round(time.time() * 1000)})
        print(json.dumps({'stage': name}), flush=True)

    def run(args, stdin=None, stdout=None, timeout=120, cleanup=False):
        remaining = 900 - (time.perf_counter() - started)
        if not cleanup and remaining <= 0:
            raise RuntimeError('RECOVERY_DEADLINE_EXCEEDED')
        env = dict(os.environ)
        for key in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS_VERIFY',
                    'DOCKER_CERT_PATH', 'DOCKER_API_VERSION'):
            env.pop(key, None)
        result = subprocess.run(args, env=env, stdin=stdin,
                                stdout=stdout if stdout is not None else subprocess.PIPE,
                                stderr=subprocess.PIPE,
                                timeout=timeout if cleanup else min(timeout, max(1, remaining)))
        if result.returncode:
            with (output / ('private-error-' + secrets.token_hex(3) + '.log')).open('xb') as stream:
                os.chmod(stream.name, 0o600)
                stream.write(result.stdout or b'')
                stream.write(result.stderr or b'')
            raise RuntimeError('COMMAND_FAILED_PRIVATE_DETAILS_RETAINED')
        return (result.stdout or b'').decode()

    def docker(*args, **kwargs):
        return run(['docker', '--host', endpoint, *args], **kwargs)

    def verifier(mode):
        docker('run', '--rm', '--pull=never', '--read-only', '--cap-drop=ALL',
               '--security-opt=no-new-privileges', '--tmpfs', '/tmp:rw,nosuid,nodev,size=16m',
               '--user', str(os.getuid()) + ':' + str(os.getgid()), '--network', network,
               '--mount', 'type=bind,src=' + str(kit) + ',dst=/kit,readonly',
               '--mount', 'type=bind,src=' + str(output) + ',dst=/run/task',
               '--mount', 'type=bind,src=' + str(output / 'migrations') + ',dst=/app/migrations,readonly',
               '--entrypoint', 'node', manifest['images']['backend'], '/kit/verifier.cjs', mode,
               timeout=180)

    try:
        mark('authenticate_kit')
        manifest = verify_kit(kit, manifest_sha)
        if sha(Path(__file__).resolve()) != manifest['files']['recover.py']['sha256']:
            raise ValueError('RUNNING_OPERATOR_NOT_KIT_BOUND')
        kit = Path(kit)
        # No inherited remote Docker endpoint or workspace configuration.
        endpoint = run(['docker', 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']).strip()
        if not endpoint.startswith('unix:///'):
            raise ValueError('LOCAL_DOCKER_UNIX_SOCKET_REQUIRED')
        engine = json.loads(docker('version', '--format', '{{json .Server}}'))
        if engine['Os'] != 'linux' or engine['Arch'] not in ('arm64', 'aarch64'):
            raise ValueError('MAC_NATIVE_LINUX_ARM64_ENGINE_REQUIRED')
        write_json(output / 'execution.json', {'target': target, 'network': network, 'volume': volume,
                   'manifestSha256': manifest_sha, 'engine': {'version': engine['Version'],
                   'os': engine['Os'], 'arch': engine['Arch']}, 'sourceLiveAccess': False})
        mark('extract_only_frozen_support')
        (output / 'migrations').mkdir(mode=0o700)
        (output / 'empty-init').mkdir(mode=0o700)
        extracted = []
        with tarfile.open(kit / 'source.tar') as archive:
            for entry in archive:
                if not (re.fullmatch(r'migrations/[0-9]{3}_[a-zA-Z0-9_-]+\.sql', entry.name)
                        or entry.name == 'scripts/lib/sprint5-demo-data.js'):
                    continue
                if not entry.isfile() or entry.size > 5 * 1024 * 1024:
                    raise ValueError('SUPPORT_ARCHIVE_ENTRY_INVALID')
                dest = output / ('fixture.cjs' if entry.name.endswith('.js') else entry.name)
                data = archive.extractfile(entry).read()
                fd = os.open(dest, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
                with os.fdopen(fd, 'wb') as stream:
                    stream.write(data)
                extracted.append({'path': entry.name, 'sha256': hashlib.sha256(data).hexdigest()})
        if len(extracted) != 7:
            raise ValueError('EXPECTED_SIX_MIGRATIONS_AND_FIXTURE')
        write_json(output / 'frozen-support.json', extracted)
        mark('authenticate_dump_and_load_images')
        run(['node', str(kit / 'crypt.cjs'), 'decrypt', str(kit / 'dump.key'),
             str(kit / 'database.dump.aesgcm'), str(output / 'database.dump'), str(kit / 'encryption.json')])
        docker('load', '--input', str(kit / 'images.tar'))
        for image in manifest['images'].values():
            actual = json.loads(docker('image', 'inspect', '--format',
                                      '{{json .}}', image))
            if actual['Id'] != image or actual['Os'] != 'linux' or actual['Architecture'] != 'arm64':
                raise ValueError('RESTORED_IMAGE_PLATFORM_OR_ID_MISMATCH')
        with (output / 'database.dump').open('rb') as stream:
            schema_sql = docker('run', '--rm', '-i', '--pull=never', '--network', 'none',
                                '--entrypoint', 'pg_restore', manifest['images']['database'],
                                '--schema-only', '--create', '--file=-', stdin=stream)
        write_json(output / 'database-acl-from-backup.json', database_acl_from_dump(schema_sql, manifest['database']))
        mark('create_new_isolated_cluster')
        for resource, expected in [('volume', volume), ('network', network)]:
            names = docker(resource, 'ls', '--format', '{{.Name}}', '--filter', 'name=' + expected).splitlines()
            if expected in names:
                raise ValueError('TARGET_RESOURCE_ALREADY_EXISTS')
        docker('network', 'create', '--label', 'edutrack.recovery=' + target, network)
        docker('volume', 'create', '--label', 'edutrack.recovery=' + target, volume)
        db_name = target + '-database'
        docker('run', '--detach', '--pull=never', '--name', db_name,
               '--label', 'edutrack.recovery=' + target, '--network', network, '--network-alias', 'database',
               '--mount', 'type=volume,src=' + volume + ',dst=/var/lib/postgresql/data',
               '--mount', 'type=bind,src=' + str(kit / 'config/database_password') + ',dst=/run/secrets/database_password,readonly',
               '--mount', 'type=bind,src=' + str(output / 'empty-init') + ',dst=/docker-entrypoint-initdb.d,readonly',
               '--env', 'POSTGRES_USER=postgres', '--env', 'POSTGRES_DB=postgres',
               '--env', 'POSTGRES_PASSWORD_FILE=/run/secrets/database_password',
               '--env', 'POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256 --auth-local=peer',
               '--env', 'TZ=UTC', manifest['images']['database'])
        created_containers.append(db_name)
        for attempt in range(60):
            try:
                docker('exec', '--user', 'postgres', db_name, 'pg_isready',
                       '-h', '127.0.0.1', '-U', 'postgres', '-d', 'postgres', timeout=5)
                break
            except RuntimeError:
                if attempt == 59:
                    raise
                time.sleep(0.5)
        verifier('roles')
        mark('restore_owner_and_acl_into_new_database')
        with (output / 'database.dump').open('rb') as stream:
            docker('exec', '-i', '--user', 'postgres', db_name, 'pg_restore', '-U', 'postgres',
                   '--dbname=postgres', '--create', '--exit-on-error', stdin=stream)
        verifier('before')
        mark('start_release_app_and_media_isolated')
        # Docker Desktop owns the host forwarding socket even during handoff.
        # Let Docker publish/refuse the exact loopback port, then verify the
        # actual restored bytes/Range. A host socket.bind probe conflicts with
        # Docker's forwarder and does not prove whether Docker can republish.
        media_name = target + '-media'
        docker('run', '--detach', '--pull=never', '--name', media_name,
               '--label', 'edutrack.recovery=' + target, '--network', network, '--network-alias', 'media',
               '--read-only', '--user', str(os.getuid()) + ':' + str(os.getgid()),
               '--cap-drop=ALL', '--security-opt=no-new-privileges', '--memory', '64m', '--cpus', '0.25',
               '--tmpfs', '/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777',
               '--publish', '127.0.0.1:5180:8080',
               '--mount', 'type=bind,src=' + str(kit / 'media-nginx.conf') + ',dst=/etc/nginx/nginx.conf,readonly',
               '--mount', 'type=bind,src=' + str(kit / 'educational-video.mp4') + ',dst=/srv/edutrack-hoc-chu-dong-120s.mp4,readonly',
               '--entrypoint', 'nginx', manifest['images']['frontend'], '-g', 'daemon off;')
        created_containers.append(media_name)
        backend_name = target + '-backend'
        docker('run', '--detach', '--pull=never', '--name', backend_name,
               '--label', 'edutrack.recovery=' + target, '--network', network, '--network-alias', 'backend',
               '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges',
               '--env-file', str(kit / 'runtime.env'), '--env', 'NODE_ENV=production', '--env', 'PORT=3000',
               manifest['images']['backend'], 'node', 'backend/index.js')
        created_containers.append(backend_name)
        frontend_name = target + '-frontend'
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        docker('run', '--detach', '--pull=never', '--name', frontend_name,
               '--label', 'edutrack.recovery=' + target, '--network', network, '--network-alias', 'frontend',
               '--publish', '127.0.0.1:' + str(port) + ':8080', manifest['images']['frontend'])
        created_containers.append(frontend_name)
        write_json(output / 'target-origin.json', {'origin': 'http://127.0.0.1:' + str(port),
                   'scope': 'ISOLATED_FROZEN_RELEASE_DATASET_NOT_CUTOVER'})
        mark('verify_restored_media_and_gateway')
        media_url = manifest['media']['url']
        for attempt in range(40):
            try:
                with urllib.request.urlopen(media_url, timeout=5) as response:
                    raw = response.read(manifest['media']['bytes'] + 1)
                    if (response.status != 200 or response.headers.get_content_type() != 'video/mp4'
                            or len(raw) != manifest['media']['bytes']
                            or hashlib.sha256(raw).hexdigest() != manifest['media']['sha256']):
                        raise ValueError('RESTORED_MEDIA_FULL_BYTES_MISMATCH')
                break
            except OSError:
                if attempt == 39:
                    raise
                time.sleep(0.2)
        request = urllib.request.Request(media_url, headers={'Range': 'bytes=0-31'})
        with urllib.request.urlopen(request, timeout=5) as response:
            partial = response.read(33)
            if (response.status != 206 or response.headers.get('Content-Range') != 'bytes 0-31/' + str(manifest['media']['bytes'])
                    or partial != raw[:32]):
                raise ValueError('RESTORED_MEDIA_RANGE_MISMATCH')
        write_json(output / 'restored-media-http.json', {'status': 'PASS', 'originRestoredFromKit': True,
                   'url': media_url, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest(),
                   'fullStatus': 200, 'rangeStatus': 206, 'rangePrefixMatches': True})
        mark('verify_gateway_and_mutation_ledger')
        verifier('mutation')
        result = json.loads((output / 'mutation-result.json').read_text())
        if result['status'] != 'PASS':
            raise ValueError('MUTATION_VERIFICATION_FAILED')
        # Recheck all kit bytes after execution, including private config.
        verify_kit(kit, manifest_sha)
        mark('bookkeeping_verified')
        success = True
    except Exception as error:
        failure = {'stage': stage, 'type': type(error).__name__,
                   'code': str(error) if re.fullmatch('[A-Z0-9_]+', str(error)) else 'PRIVATE_DETAILS_OMITTED'}
    finally:
        verified_at = time.time()
        elapsed = time.perf_counter() - started
        stopped = []
        for name in reversed(created_containers):
            try:
                docker('stop', '--time', '10', name, timeout=20, cleanup=True)
                stopped.append(name)
            except Exception:
                stopped.append({'name': name, 'stopFailed': True})
        report = {'kind': 'SOURCE_FREE_FROZEN_RELEASE_DATASET_MAC_RECOVERY',
                  'status': 'PASS' if success else 'FAIL', 'failure': failure,
                  'applicationSha': manifest.get('applicationSha') if manifest else None,
                  'releaseManifestSha256': manifest.get('releaseManifestSha256') if manifest else None,
                  'mediaSha256': manifest.get('media', {}).get('sha256') if manifest else None,
                  'kitManifestSha256': manifest_sha, 'target': target,
                  'startedAtEpochMs': round(started_at * 1000), 'readyAtEpochMs': round(verified_at * 1000),
                  'rtoObservedSeconds': elapsed, 'rtoTargetSeconds': 900,
                  'rtoWithinTargetThisDrill': success and elapsed <= 900,
                  'rtoScope': 'Same Mac with OS/Docker/Node/Python ready and warm image cache; kit authentication, decrypt/load, new cluster/roles/DB restore, full comparison including global/public default ACL, preflight, production-entrypoint app, kit-restored media GET/Range, gateway and mutation ledger, bookkeeping. Excludes kit preparation and subsequent retained-target stop.',
                  'rpoScope': 'Exact frozen dataset in checkpoint; mutation ledger follows restore. Not PITR or loss-of-Mac protection.',
                  'sourceLiveAccess': False, 'newBackupTaken': False, 'network': network,
                  'retainedVolume': volume, 'stoppedContainers': stopped,
                  'releaseTargetAccepted': False, 'issue50Complete': False, 'issue51Complete': False,
                  'requiresIndependentPeer': True, 'timeline': journal}
        write_json(output / 'report.json', report)
        print(json.dumps({'status': report['status'], 'stage': stage,
                          'rtoObservedSeconds': elapsed, 'target': target,
                          'failure': failure, 'releaseTargetAccepted': False}), flush=True)
    return 0 if success else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--kit', required=True, type=Path)
    parser.add_argument('--manifest-sha256', required=True)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--check-only', action='store_true')
    args = parser.parse_args()
    if args.check_only:
        verify_kit(args.kit, args.manifest_sha256)
        print('KIT_INTEGRITY_PASS_NO_DOCKER_OR_TARGET_ACTION')
        return 0
    if args.output is None:
        parser.error('--output required for execution')
    return recover(args.kit, args.manifest_sha256, args.output)


if __name__ == '__main__':
    sys.exit(main())
