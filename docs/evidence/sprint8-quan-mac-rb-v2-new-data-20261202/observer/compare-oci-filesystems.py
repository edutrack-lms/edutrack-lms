"""Compare actual image filesystem semantics by applying layers in memory; never extract or execute."""
from pathlib import Path,PurePosixPath
import tarfile,json,hashlib
HERE=Path(__file__).resolve().parent;PUBLIC=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-rb-v2')
def hstream(stream):return hashlib.file_digest(stream,'sha256').hexdigest()
def canonical(name):
 while name.startswith('./'):name=name[2:]
 name=name.rstrip('/')
 if name in ('','.'):return ''
 p=PurePosixPath(name);assert not p.is_absolute() and '..' not in p.parts and '\\' not in name
 return str(p)
def image(archive):
 fs={};mtimes={}
 with tarfile.open(archive,'r:') as outer:
  idx=json.load(outer.extractfile('index.json'));assert len(idx['manifests'])==1
  md=idx['manifests'][0]['digest'];manifest=json.load(outer.extractfile('blobs/'+md.replace(':','/')))
  config=json.load(outer.extractfile('blobs/'+manifest['config']['digest'].replace(':','/')))
  for layer in manifest['layers']:
   assert layer['mediaType']=='application/vnd.oci.image.layer.v1.tar'
   changed={};mtime={};removals=[];opaque=[]
   with outer.extractfile('blobs/'+layer['digest'].replace(':','/')) as stream,tarfile.open(fileobj=stream,mode='r|') as tf:
    for m in tf:
     name=canonical(m.name)
     if not name:continue
     p=PurePosixPath(name)
     if p.name=='.wh..wh..opq':opaque.append(str(p.parent));continue
     if p.name.startswith('.wh.'):
      removals.append(str(p.parent/p.name[4:]));continue
     value={'mode':m.mode,'uid':m.uid,'gid':m.gid}
     if m.isfile():
      value.update(type='file',bytes=m.size)
      with tf.extractfile(m) as f:value['sha256']=hstream(f)
     elif m.isdir():value.update(type='directory')
     elif m.issym():value.update(type='symlink',target=m.linkname)
     elif m.islnk():value.update(type='hardlink',target=m.linkname)
     elif m.ischr() or m.isblk():value.update(type='device',major=m.devmajor,minor=m.devminor)
     elif m.isfifo():value.update(type='fifo')
     else:raise AssertionError('UNSUPPORTED_FILESYSTEM_MEMBER')
     changed[name]=value;mtime[name]=m.mtime
   for target in removals:
    for name in list(fs):
     if name==target or name.startswith(target+'/'):fs.pop(name);mtimes.pop(name,None)
   for target in opaque:
    for name in list(fs):
     if target=='.' or name.startswith(target+'/'):fs.pop(name);mtimes.pop(name,None)
   fs.update(changed);mtimes.update(mtime)
 assert 'app/backend/.env' not in fs
 return {'map':fs,'mtimes':mtimes,'config':config,'configDigest':manifest['config']['digest'],'ociManifestDigest':md,'layers':manifest['layers']}
v1loc=json.loads(Path('/private/tmp/quan-release-intake-20261202/release-location.private.json').read_text())
v2loc=json.loads((HERE/'release-location.private.json').read_text())
manifests=[json.loads((Path(l['promoted'])/'release-manifest.json').read_text()) for l in (v1loc,v2loc)]
result={'scope':'COMPLETE_FINAL_FILESYSTEM_CONTENT_MODE_OWNER_LINK_MAP_EXCLUDES_TIMESTAMPS_PAX_AND_RAW_LAYER_METADATA','services':{},'imageFilesExecuted':False}
for role in ('backend','frontend'):
 cache=HERE/(role+'-v1-fs-cache.json')
 if cache.exists():
  cached=json.loads(cache.read_text());assert cached['tarSha256']==manifests[0]['services'][role]['tarArchive']['sha256'];old=cached['image']
 else:old=image(Path(v1loc['promoted'])/manifests[0]['services'][role]['tarArchive']['file'])
 newcache=HERE/(role+'-v2-fs-cache.json')
 if newcache.exists():
  cached=json.loads(newcache.read_text());assert cached['tarSha256']==manifests[1]['services'][role]['tarArchive']['sha256'];new=cached['image']
 else:new=image(Path(v2loc['promoted'])/manifests[1]['services'][role]['tarArchive']['file'])
 images=[old,new]
 a,b=images;diff=[name for name in sorted(set(a['map'])|set(b['map'])) if a['map'].get(name)!=b['map'].get(name)]
 runtime_prefixes=('app/backend','usr/local/bin/node') if role=='backend' else ('etc/nginx','usr/share/nginx/html','usr/sbin/nginx')
 runtime_diff=[name for name in diff if any(name==p or name.startswith(p+'/') for p in runtime_prefixes)]
 assert not runtime_diff,('RUNTIME_FILESYSTEM_SEMANTIC_DELTA_REQUIRES_REVIEW',role,runtime_diff[:10])
 unclassified=[name for name in diff if not name.startswith(('root/.npm/','home/node/.npm/','tmp/node-compile-cache/'))]
 assert not unclassified,('UNCLASSIFIED_FILESYSTEM_DELTA_REQUIRES_REVIEW',role,unclassified[:10])
 ca=json.loads(json.dumps(a['config']['config']));cb=json.loads(json.dumps(b['config']['config']))
 labela=ca.get('Labels',{}).pop('org.edutrack.artifact-label');labelb=cb.get('Labels',{}).pop('org.edutrack.artifact-label')
 assert ca==cb and labela=='release-46762743151-1' and labelb=='release-46899598924-1'
 assert a['configDigest']!=b['configDigest'] and a['ociManifestDigest']!=b['ociManifestDigest']
 digests=[hashlib.sha256(json.dumps(x['map'],sort_keys=True,separators=(',',':')).encode()).hexdigest() for x in images]
 selected={name:a['map'][name] for name in ('usr/local/bin/node','app/backend/node_modules/bcrypt/package.json',
 'app/backend/node_modules/bcrypt/prebuilds/linux-arm64/bcrypt.glibc.node','app/backend/node_modules/pg/package.json','usr/sbin/nginx') if name in a['map']}
 result['services'][role]={'finalEntries':len(a['map']),'regularFiles':sum(v['type']=='file' for v in a['map'].values()),
  'semanticMapSha256V1':digests[0],'semanticMapSha256V2':digests[1],'contentModeOwnerLinkDifferences':len(diff),
  'runtimeSubtreeDifferences':len(runtime_diff),'runtimeSubtrees':runtime_prefixes,
  'npmCacheOrLogDifferences':sum(name.startswith(('root/.npm/','home/node/.npm/')) for name in diff),
  'nodeBuildCompileCacheDifferences':sum(name.startswith('tmp/node-compile-cache/') for name in diff),
  'nonruntimeDifferencePathsSha256':hashlib.sha256(json.dumps(diff,sort_keys=True).encode()).hexdigest(),
  'nonruntimeDifferenceSample':diff[:10],'mtimeDifferences':sum(a['mtimes'].get(k)!=b['mtimes'].get(k) for k in a['map']),
  'runtimeConfigExceptArtifactLabelEqual':True,'artifactLabels':[labela,labelb],
  'v1ConfigDigest':a['configDigest'],'v2ConfigDigest':b['configDigest'],'v1OciDigest':a['ociManifestDigest'],'v2OciDigest':b['ociManifestDigest'],
  'rawLayerDigestsIdentical':[x['digest'] for x in a['layers']]==[x['digest'] for x in b['layers']],
  'selectedNativeFiles':selected}
 (HERE/(role+'-v2-filesystem-map.json')).write_text(json.dumps(b['map'],sort_keys=True)+'\n')
(HERE/'v1-v2-filesystem-comparison.json').write_text(json.dumps(result,indent=2)+'\n')
(PUBLIC/'v1-v2-filesystem-comparison.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
