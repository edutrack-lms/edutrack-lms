"""Bind new selected-data checkpoint to exact V2 bytes in a new private recovery kit."""
from pathlib import Path
import json,hashlib,os,secrets,shutil,subprocess
HERE=Path(__file__).resolve().parent;BASE=Path('/private/tmp/quan-mac-release-final-20261202')
PUBLIC=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-rb-v2')
assert not (HERE/'new-recovery-kit-location.private.json').exists(),'DO_NOT_REPEAT_KIT_PREPARATION'
cl=json.loads((HERE/'new-data-checkpoint-location.private.json').read_text());backup=Path(cl['backup'])
rl=json.loads((HERE/'release-location.private.json').read_text());promoted=Path(rl['promoted'])
native=json.loads((HERE/'mac-native-proof.json').read_text());assert native['status']=='V2_ACTUAL_MAC_LOADER_AND_NATIVE_COMPONENTS_PASS'
comparison=json.loads((HERE/'v1-v2-filesystem-comparison.json').read_text())
assert all(v['runtimeSubtreeDifferences']==0 for v in comparison['services'].values())
def sha(p):
 with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
manifest=json.loads((backup/'manifest.json').read_text());assert sha(backup/'manifest.json')==cl['manifestSha256']
for name,value in manifest['files'].items():assert sha(backup/name)==value['sha256'] and (backup/name).stat().st_size==value['bytes']
assert sha(promoted/'release-manifest.json')==rl['manifestSha256']==native['macManifestSha256']
parent=Path('/Users/mac/.local/share/edutrack-lms/recovery-kits');assert parent.resolve()==parent and parent.stat().st_uid==os.getuid()
kit=parent/('20261202-rb-v2-current-data-'+secrets.token_hex(4));kit.mkdir(mode=0o700);(kit/'config').mkdir(mode=0o700)
copies={'database.dump.aesgcm':'database.dump.aesgcm','encryption.json':'encryption.json','dump.key':'dump.key',
 'source-support.tar':'source.tar','frozen-catalog-data.json':'frozen-catalog-data.json','roles-without-passwords.sql':'roles-without-passwords.sql',
 'runtime.env':'runtime.env','educational-video.mp4':'educational-video.mp4','media-nginx.conf':'media-nginx.conf'}
for source,dest in copies.items():shutil.copyfile(backup/source,kit/dest);os.chmod(kit/dest,0o600)
shutil.copyfile(promoted/'release-manifest.json',kit/'release-manifest.json');os.chmod(kit/'release-manifest.json',0o600)
for p in (backup/'config').iterdir():
 assert p.is_file() and not p.is_symlink() and p.stat().st_uid==os.getuid() and not p.stat().st_mode&0o077
 shutil.copyfile(p,kit/'config'/p.name);os.chmod(kit/'config'/p.name,0o600)
source=BASE/'release-recovery-source';newsource=HERE/'new-recovery-source';newsource.mkdir(mode=0o700)
oldrecover=(source/'recover.py').read_text()
assert oldrecover.count('7a0547a80015e29e88ba60edba7c86dd97e0cf7c')==1 and oldrecover.count('97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965')==1
newrecover=oldrecover.replace('7a0547a80015e29e88ba60edba7c86dd97e0cf7c',rl['applicationSha']).replace('97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965',rl['manifestSha256'])
for name in ('recover.py','verifier.cjs','inventory.cjs','crypt.cjs'):
 data=newrecover.encode() if name=='recover.py' else (source/name).read_bytes()
 for folder in (newsource,kit):(folder/name).write_bytes(data);os.chmod(folder/name,0o600)
images={'database':'sha256:8c09255f70126bbf4797edd5f25821cad8151c24536dccd100b3b7df7cd30b42',
 'backend':native['bindings']['backend']['loadedStoreId'],'frontend':native['bindings']['frontend']['loadedStoreId']}
p=subprocess.run(['docker','save','--output',str(kit/'images.tar'),*images.values()],capture_output=True,text=True,timeout=300)
assert p.returncode==0,'PINNED_IMAGE_ARCHIVE_FAILED';os.chmod(kit/'images.tar',0o600)
km={'kind':'QUAN_SOURCE_FREE_RELEASE_RECOVERY_KIT_V2','scope':'FROZEN_RELEASE_DATASET_VERIFICATION_NOT_ACCEPTANCE',
 'applicationSha':rl['applicationSha'],'executionToolingSha':native['executionTooling']['toolingCommitSha'],'releaseManifestSha256':rl['manifestSha256'],
 'sourceSystemIdentifier':manifest['sourceSystemIdentifier'],'checkpointAlias':backup.name,'checkpointManifestSha256':cl['manifestSha256'],
 'checkpointSourceActiveApplicationSha':manifest['sourceActiveApplicationSha'],'frozenAt':manifest['frozenAt'],'database':manifest['database'],'images':images,
 'media':{'url':'http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4','sha256':manifest['files']['educational-video.mp4']['sha256'],
 'bytes':manifest['files']['educational-video.mp4']['bytes'],'durationSeconds':120},
 'retention':'UNTIL_QUAN_REQUESTS_DELETE_NO_AUTO_PRUNE','rpo':'EXACT_USER_SELECTED_NEW_FROZEN_DATASET','rtoTargetSeconds':900,
 'files':{str(p.relative_to(kit)):{'sha256':sha(p),'bytes':p.stat().st_size} for p in sorted(kit.rglob('*')) if p.is_file()}}
(kit/'manifest.json').write_text(json.dumps(km,indent=2)+'\n');os.chmod(kit/'manifest.json',0o600)
location={'kit':str(kit),'manifestSha256':sha(kit/'manifest.json'),'checkpoint':str(backup),'fileCount':len(km['files'])}
(HERE/'new-recovery-kit-location.private.json').write_text(json.dumps(location,indent=2)+'\n');os.chmod(HERE/'new-recovery-kit-location.private.json',0o600)
operator={'kind':'RECOVERY_OPERATOR_BINDING_DELTA','previousSource':'PR187 head3194874','changedFiles':['recover.py'],
 'changes':['Exact application SHA pin 7a0547a8 -> b8898364','Exact release manifest pin 97e4e3e8 -> '+rl['manifestSha256']],
 'otherThreeSourceFilesByteIdentical':True,'guardsRelaxed':False,'files':{name:{'sha256':sha(newsource/name),'bytes':(newsource/name).stat().st_size} for name in ('recover.py','verifier.cjs','inventory.cjs','crypt.cjs')}}
(PUBLIC/'recovery-operator-source-binding.json').write_text(json.dumps(operator,indent=2)+'\n')
public={'kind':km['kind'],'applicationSha':km['applicationSha'],'releaseManifestSha256':km['releaseManifestSha256'],
 'checkpointManifestSha256':cl['manifestSha256'],'kitManifestSha256':location['manifestSha256'],'payloadFiles':len(km['files']),
 'baselineSha256':km['files']['frozen-catalog-data.json']['sha256'],'dumpSha256':km['files']['database.dump.aesgcm']['sha256'],
 'imagesArchiveSha256':km['files']['images.tar']['sha256'],'images':images,'sourceActiveApplicationAtSnapshot':manifest['sourceActiveApplicationSha'],
 'privateConfigHashesExported':False,'restoreOfThisCheckpoint':'NOT_RUN','gate50V2Approved':False}
(PUBLIC/'new-recovery-kit-trust-anchor.json').write_text(json.dumps(public,indent=2)+'\n');print(json.dumps(public))
