from pathlib import Path
import hashlib,json,os,secrets,shutil
here=Path(__file__).resolve().parent
checkpoint=json.loads((here/'release-checkpoint-location.private.json').read_text());backup=Path(checkpoint['backup'])
assert checkpoint['status']=='CHECKPOINT_CREATED_RESTORE_NOT_RUN'
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
manifest=json.loads((backup/'manifest.json').read_text())
assert sha(backup/'manifest.json')==checkpoint['manifestSha256']
for name,info in manifest['files'].items():
 p=backup/name;assert p.is_file() and not p.is_symlink() and sha(p)==info['sha256'] and p.stat().st_size==info['bytes']
parent=Path('/Users/mac/.local/share/edutrack-lms/recovery-kits');assert parent.resolve()==parent and parent.stat().st_uid==os.getuid()
kit=parent/('20261202-release-7a0547a-v2-'+secrets.token_hex(4));kit.mkdir(mode=0o700);(kit/'config').mkdir(mode=0o700)
copies={'database.dump.aesgcm':'database.dump.aesgcm','encryption.json':'encryption.json','dump.key':'dump.key',
 'images.tar':'images.tar','source-support.tar':'source.tar','frozen-catalog-data.json':'frozen-catalog-data.json',
 'roles-without-passwords.sql':'roles-without-passwords.sql','runtime.env':'runtime.env',
 'release-manifest.json':'release-manifest.json','educational-video.mp4':'educational-video.mp4','media-nginx.conf':'media-nginx.conf'}
for source,dest in copies.items():shutil.copyfile(backup/source,kit/dest);os.chmod(kit/dest,0o600)
for name in ('database_password','runtime_password','snapshot_password','jwt_access','jwt_refresh','demo_password'):
 p=backup/'config'/name;assert p.stat().st_uid==os.getuid() and not p.stat().st_mode&0o077 and not p.is_symlink()
 shutil.copyfile(p,kit/'config'/name);os.chmod(kit/'config'/name,0o600)
source=here/'release-recovery-source'
for name in ('recover.py','verifier.cjs','inventory.cjs','crypt.cjs'):
 shutil.copyfile(source/name,kit/name);os.chmod(kit/name,0o600)
km={'kind':'QUAN_SOURCE_FREE_RELEASE_RECOVERY_KIT_V2','scope':'FROZEN_RELEASE_DATASET_VERIFICATION_NOT_ACCEPTANCE',
 'applicationSha':manifest['applicationSha'],'executionToolingSha':manifest['executionToolingSha'],
 'releaseManifestSha256':manifest['releaseManifestSha256'],'sourceSystemIdentifier':manifest['sourceSystemIdentifier'],
 'checkpointAlias':backup.name,'frozenAt':manifest['frozenAt'],'database':manifest['database'],'images':manifest['images'],
 'media':{'url':'http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4','sha256':manifest['files']['educational-video.mp4']['sha256'],
          'bytes':manifest['files']['educational-video.mp4']['bytes'],'durationSeconds':120},
 'retention':'UNTIL_QUAN_REQUESTS_DELETE_NO_AUTO_PRUNE','rpo':'EXACT_NEW_FROZEN_DATASET','rtoTargetSeconds':900,
 'files':{str(p.relative_to(kit)):{'sha256':sha(p),'bytes':p.stat().st_size} for p in sorted(kit.rglob('*')) if p.is_file()}}
p=kit/'manifest.json';p.write_text(json.dumps(km,indent=2)+'\n');os.chmod(p,0o600)
location={'kit':str(kit),'manifestSha256':sha(p),'checkpoint':str(backup),'fileCount':len(km['files'])}
dest=here/'release-kit-location.private.json'
with dest.open('x') as f:os.chmod(dest,0o600);json.dump(location,f,indent=2);f.write('\n')
public={'kind':km['kind'],'manifestSha256':location['manifestSha256'],'fileCount':len(km['files']),
 'applicationSha':km['applicationSha'],'releaseManifestSha256':km['releaseManifestSha256'],
 'baselineSha256':km['files']['frozen-catalog-data.json']['sha256'],'mediaSha256':km['media']['sha256'],
 'privateConfigHashesExported':False,'restoreStatus':'NOT_RUN','gate50Approved':False}
Path('/Users/mac/edutrack-lms/outputs/quan-20261202-release-acceptance/release-kit-trust-anchor.json').write_text(json.dumps(public,indent=2)+'\n')
print(json.dumps(public))
