"""Recompute the allowlisted binding chain using public files only, no Docker/DB."""
import argparse
import hashlib
import json
from pathlib import Path


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate(args):
    checkpoint = json.loads(args.checkpoint.read_text())
    receipt = json.loads(args.receipt.read_text())
    if digest(args.checkpoint) != receipt['originalCheckpointManifestSha256']:
        raise ValueError('ORIGINAL_PUBLIC_CHECKPOINT_HASH_MISMATCH')
    if checkpoint['sourceSha'] != receipt['sourceApplicationSha']:
        raise ValueError('APPLICATION_SOURCE_MISMATCH')
    for name, info in receipt['executedKitSource'].items():
        path = args.source / name
        if name not in ('recover.py', 'inventory.cjs', 'crypt.cjs', 'verifier.cjs'):
            raise ValueError('SOURCE_ALLOWLIST_VIOLATION')
        if digest(path) != info['sha256'] or path.stat().st_size != info['bytes']:
            raise ValueError('PUBLISHED_SOURCE_NOT_EXECUTED_KIT_BYTES')
    if set(receipt['executedKitSource']) != {'recover.py', 'inventory.cjs', 'crypt.cjs', 'verifier.cjs'}:
        raise ValueError('SOURCE_BINDING_SET_INCOMPLETE')
    for role in ('database', 'backend', 'frontend'):
        expected = checkpoint['images'][role]['containerImageId']
        actual = receipt['retainedContainerBindings'][role]
        if expected != actual['imageId'] or expected != actual['configuredImageId']:
            raise ValueError('CHECKPOINT_CONTAINER_IMAGE_MISMATCH')
        if actual['platform'] != 'linux/arm64':
            raise ValueError('UNEXPECTED_PLATFORM')
    source_archives = [name for name in checkpoint['files'] if name.startswith('source-') and name.endswith('.tar')]
    if len(source_archives) != 1:
        raise ValueError('ORIGINAL_SOURCE_ARCHIVE_AMBIGUOUS')
    mapping = {'source.tar': source_archives[0], 'images.tar': 'images.tar',
               'database.dump.aesgcm': 'database.dump.aesgcm'}
    for name, original in mapping.items():
        if receipt['supportArchives'][name] != checkpoint['files'][original]:
            raise ValueError('ORIGINAL_ARCHIVE_BINDING_MISMATCH')
    if digest(args.baseline) != receipt['frozenBaseline']['sha256']:
        raise ValueError('FROZEN_BASELINE_BINDING_MISMATCH')
    if args.baseline.stat().st_size != receipt['frozenBaseline']['bytes']:
        raise ValueError('FROZEN_BASELINE_BYTES_MISMATCH')
    result = {'status': 'PASS', 'scope': 'PUBLIC_CHAIN_RECOMPUTATION_ONLY',
              'checkpointManifestSha256': digest(args.checkpoint),
              'receiptSha256': digest(args.receipt), 'sourceFilesBound': 4,
              'retainedImageIdsBound': 3, 'archiveReferencesBound': 3,
              'frozenBaselineSha256': digest(args.baseline),
              'kitManifestTrustAnchor': receipt['kitManifestSha256'],
              'limitation': 'The allowlist receipt is a post-execution attestation against the private original manifest. Public recomputation does not disclose or independently re-hash that private manifest or its secret entries.',
              'includedInOriginalRto': False}
    with args.output.open('x') as stream:
        stream.write(json.dumps(result, indent=2) + '\n')
    print(json.dumps({'status': 'PASS', 'sourceFilesBound': 4, 'retainedImageIdsBound': 3}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--checkpoint', type=Path, required=True)
    parser.add_argument('--receipt', type=Path, required=True)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--baseline', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    validate(parser.parse_args())
