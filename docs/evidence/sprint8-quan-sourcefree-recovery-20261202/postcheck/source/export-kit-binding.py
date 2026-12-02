"""Export an allowlisted post-execution binding receipt; never export config/key hashes.

All paths and the manifest trust anchor are explicit arguments. Docker is read-only
here: inspect the retained timed-run containers before any postcheck restart.
"""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import subprocess


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(4 * 1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def export(args):
    kit = args.kit.resolve(strict=True)
    if args.kit != kit or kit.is_symlink():
        raise ValueError('CANONICAL_KIT_REQUIRED')
    if sha(kit / 'manifest.json') != args.manifest_sha256:
        raise ValueError('KIT_TRUST_ANCHOR_MISMATCH')
    manifest = json.loads((kit / 'manifest.json').read_text())
    for name, metadata in manifest['files'].items():
        path = kit / name
        if path.resolve(strict=True) != path or not path.is_file():
            raise ValueError('KIT_FILE_TYPE_OR_PATH_CHANGED')
        if path.stat().st_size != metadata['bytes'] or sha(path) != metadata['sha256']:
            raise ValueError('PRIVATE_KIT_INTEGRITY_FAILED')
    published = args.published_evidence
    anchor = json.loads((published / 'kit-trust-anchor.json').read_text())
    if anchor['manifestSha256'] != args.manifest_sha256:
        raise ValueError('PUBLISHED_ANCHOR_MISMATCH')
    if sha(args.checkpoint_manifest) != anchor['originalBackupManifestSha256']:
        raise ValueError('ORIGINAL_CHECKPOINT_ANCHOR_MISMATCH')
    original = json.loads(args.checkpoint_manifest.read_text())
    expected_images = {role: original['images'][role]['containerImageId']
                       for role in ('database', 'backend', 'frontend')}
    if expected_images != manifest['images']:
        raise ValueError('IMAGE_IDS_DISAGREE_WITH_ORIGINAL_CHECKPOINT')
    source_bindings = {}
    for name in ('recover.py', 'verifier.cjs', 'inventory.cjs', 'crypt.cjs'):
        actual = sha(kit / name)
        if actual != sha(published / 'source' / name):
            raise ValueError('EXECUTED_KIT_SOURCE_DISAGREES_WITH_PUBLISHED_SOURCE')
        source_bindings[name] = {'sha256': actual, 'bytes': (kit / name).stat().st_size}
    baseline = kit / 'frozen-catalog-data.json'
    frozen = json.loads(baseline.read_text())
    if len(frozen['data']) != 16 or any(set(row) != {'table', 'count', 'sha256'} for row in frozen['data']):
        raise ValueError('BASELINE_MUST_CONTAIN_TABLE_HASHES_NOT_RAW_ROWS')
    if sha(baseline) != anchor['frozenBaselineSha256']:
        raise ValueError('FROZEN_BASELINE_ANCHOR_MISMATCH')
    if any('password' in key.lower() or 'secret' in key.lower() for row in frozen['roleAttributes'] for key in row):
        raise ValueError('SENSITIVE_ROLE_FIELD_REFUSED')
    report = json.loads((published / 'evidence/report.json').read_text())
    if report['kitManifestSha256'] != args.manifest_sha256 or report['status'] != 'PASS':
        raise ValueError('TIMED_REPORT_ANCHOR_MISMATCH')
    env = dict(os.environ)
    for name in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH'):
        env.pop(name, None)
    endpoint = subprocess.check_output(['docker', 'context', 'inspect', '--format',
                                       '{{.Endpoints.docker.Host}}'], env=env, text=True).strip()
    if not endpoint.startswith('unix:///'):
        raise ValueError('LOCAL_DOCKER_REQUIRED')

    def inspect(kind, value):
        return json.loads(subprocess.check_output(['docker', '--host', endpoint, kind, 'inspect',
                                                  '--format', '{{json .}}', value], env=env, text=True))

    bindings = {}
    for role, image_id in expected_images.items():
        container = inspect('container', report['target'] + '-' + role)
        image = inspect('image', image_id)
        if container['Image'] != image_id or container['Config']['Image'] != image_id:
            raise ValueError('RETAINED_CONTAINER_IMAGE_ID_MISMATCH')
        if container['State']['Running'] or image['Os'] != 'linux' or image['Architecture'] != 'arm64':
            raise ValueError('STOPPED_TIMED_CONTAINER_OR_PLATFORM_NOT_CONFIRMED')
        bindings[role] = {'containerId': container['Id'], 'name': container['Name'].lstrip('/'),
                          'createdAt': container['Created'], 'startedAtBeforePostcheck': container['State']['StartedAt'],
                          'finishedAtBeforePostcheck': container['State']['FinishedAt'],
                          'imageId': container['Image'], 'configuredImageId': container['Config']['Image'],
                          'platform': image['Os'] + '/' + image['Architecture'],
                          'runningAtReceipt': False}
        if role == 'database':
            volumes = [m['Name'] for m in container['Mounts'] if m['Type'] == 'volume'
                       and m['Destination'] == '/var/lib/postgresql/data']
            if volumes != [report['retainedVolume']]:
                raise ValueError('RETAINED_RECOVERY_VOLUME_MISMATCH')
            bindings[role]['retainedVolume'] = volumes[0]
    receipt = {'kind': 'POST_EXECUTION_ALLOWLISTED_KIT_BINDING_RECEIPT_V1',
               'observedAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
               'timedPublicHead': 'fe8cf68a7e2236488511d8d495f47fa6323246b5',
               'kitManifestSha256': args.manifest_sha256,
               'checkpointAlias': manifest['checkpointAlias'],
               'originalCheckpointManifestSha256': anchor['originalBackupManifestSha256'],
               'sourceApplicationSha': manifest['applicationSha'],
               'frozenBaseline': {'sha256': sha(baseline), 'bytes': baseline.stat().st_size,
                                  'publicFile': 'frozen-catalog-data.json'},
               'executedKitSource': source_bindings, 'retainedContainerBindings': bindings,
               'publicCheckpointReference': 'docs/evidence/sprint8-quan-candidate-qa-20261201/mac-recovery/backup-public.json',
               'originalExecutionReportSha256': sha(published / 'evidence/report.json'),
               'supportArchives': {name: {'sha256': manifest['files'][name]['sha256'],
                                          'bytes': manifest['files'][name]['bytes']}
                                   for name in ('source.tar', 'images.tar', 'database.dump.aesgcm')},
               'receiptScope': 'Private manifest re-authenticated; source bytes match original public head; immutable retained container image IDs inspected before postcheck restart. This is later evidence, not telemetry newly inserted into the original execution.',
               'doesNotReveal': ['private manifest contents', 'key/config bytes', 'secret configuration hashes',
                                 'dump contents', 'raw application rows', 'tokens or DB connection URLs'],
               'privateManifestFullExported': False, 'secretConfigurationHashesExported': False,
               'includedInOriginalRto': False, 'originalExecutionBytesChanged': False}
    args.output.mkdir(parents=True, exist_ok=False)
    (args.output / 'kit-binding-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
    (args.output / 'frozen-catalog-data.json').write_bytes(baseline.read_bytes())
    print(json.dumps({'status': 'PASS', 'sourceHashesBound': len(source_bindings),
                      'actualImageIdsBound': len(bindings), 'baselineSha256': sha(baseline)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--kit', type=Path, required=True)
    parser.add_argument('--manifest-sha256', required=True)
    parser.add_argument('--checkpoint-manifest', type=Path, required=True)
    parser.add_argument('--published-evidence', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    export(parser.parse_args())
