'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const ROOT='/private/tmp/quan-execution-20261201/pr178-test-checkout',HERE='/private/tmp/quan-rb-v2-20261202';
const PUBLIC='/Users/mac/edutrack-lms/outputs/quan-20261202-rb-v2';
const lib=require(ROOT+'/scripts/release/lib/release-common.cjs');
const loc=JSON.parse(fs.readFileSync(HERE+'/release-location.private.json'));
const artifact=lib.validateManifestArtifact(loc.promoted,{requireDeployable:true});assert.equal(artifact.manifest.targetPlatform,'linux/arm64');
assert.equal(artifact.manifestSha256,loc.manifestSha256);assert.equal(artifact.manifest.application.releaseSha,'b8898364a5fcc1c71862f9cc10942f38b3a27046');
for(const k of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH'])delete process.env[k];
const endpoint=cp.execFileSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}).trim();assert.ok(endpoint.startsWith('unix:///'));process.env.DOCKER_HOST=endpoint;
const tooling=lib.collectToolingBinding(ROOT);assert.equal(tooling.toolingCommitSha,'b8898364a5fcc1c71862f9cc10942f38b3a27046');assert.equal(tooling.toolingDirty,false);assert.equal(lib.detectDockerPlatform(),'linux/arm64');
const expected={backend:{config:'sha256:38c0c6cc5dca12b9011e38f2187f0d93063f71a51980441e56c7fd84678d83b9',oci:'sha256:88260a1c853665d5857c1f8cc7f471f50c726450397ac6e80c5a16736cb2f17d'},
 frontend:{config:'sha256:849fb4549a227c9803bf91304ec4c93cd2113c28c697cd1d2fd69da5a574989f',oci:'sha256:4d29ad649116e42cc16da01a2ce1dd3afb92d82239c587badf8e6bc731abcef8'}};
const bindings={};
for(const role of ['backend','frontend']){
 const s=artifact.manifest.services[role];const id=lib.inspectOciArchiveIdentity(artifact.tarPaths[role],{expectedConfigDigest:s.imageId,expectedPlatform:'linux/arm64'});
 assert.equal(id.configDigest,expected[role].config);assert.equal(id.ociManifestDigest,expected[role].oci);
 let loaded;let loadAction;
 const inspection=cp.spawnSync('docker',['--host',endpoint,'image','inspect','--format','{{json .}}',id.ociManifestDigest],{encoding:'utf8'});
 if(inspection.status===0){
  const img=JSON.parse(inspection.stdout);const storeIdentityType=lib.verifyLoadedImageIdentity(img,id,'V2_ALREADY_LOADED');
  loaded={...id,imageId:img.Id,storeIdentityType};loadAction='REUSED_ALREADY_LOADED_V2_IMAGE';
 }else{loaded=lib.loadTarAndVerifyImageId(artifact.tarPaths[role],s,role);loadAction='LOADED_AND_VERIFIED';}
 assert.equal(loaded.configDigest,id.configDigest);assert.equal(loaded.ociManifestDigest,id.ociManifestDigest);assert.equal(loaded.imageId,id.ociManifestDigest);assert.equal(loaded.storeIdentityType,'containerd-oci-manifest-digest');
 bindings[role]={configDigest:loaded.configDigest,ociManifestDigest:loaded.ociManifestDigest,loadedStoreId:loaded.imageId,
  storeIdentityType:loaded.storeIdentityType,platform:loaded.platform,rootfsDiffIds:loaded.rootfsDiffIds,tarSha256:s.tarArchive.sha256,loadAction};
}
const docker=(args)=>cp.execFileSync('docker',['--host',endpoint,...args],{encoding:'utf8',timeout:120000,maxBuffer:20*1024*1024});
const probe=String.raw`const fs=require('node:fs'),assert=require('node:assert/strict');(async()=>{
 assert.equal(process.platform,'linux');assert.equal(process.arch,'arm64');assert.equal(fs.existsSync('/app/backend/.env'),false);
 const bcrypt=require('/app/backend/node_modules/bcrypt'),pg=require('/app/backend/node_modules/pg/package.json');
 assert.equal(require('/app/backend/node_modules/bcrypt/package.json').version,'6.0.0');assert.equal(pg.version,'8.23.0');
 const hash=await bcrypt.hash('SyntheticNativeComponentControl@2026',12);assert.equal(bcrypt.getRounds(hash),12);
 assert.equal(await bcrypt.compare('SyntheticNativeComponentControl@2026',hash),true);assert.equal(await bcrypt.compare('WrongSyntheticOnly',hash),false);
 const cacheDir=require('node:module').getCompileCacheDir();assert.equal(cacheDir,undefined);
 console.log(JSON.stringify({status:'PASS',platform:process.platform,arch:process.arch,node:process.version,bcrypt:'6.0.0',pg:pg.version,cost:12,correctAccepted:true,wrongRejected:true,dotEnvAbsent:true,defaultNodeCompileCacheDir:null}));
 })().catch(()=>{console.error('V2_NATIVE_COMPONENT_FAILED');process.exitCode=1;});`;
const base=['run','--rm','--pull=never','--network','none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges'];
const backend=JSON.parse(docker([...base,'--entrypoint','node',bindings.backend.loadedStoreId,'-e',probe]));assert.equal(backend.node,'v22.23.5');
fs.writeFileSync(HERE+'/mac-native-components-before-nginx.json',JSON.stringify({bindings,backend},null,2)+'\n');
// nginx -t writes only its bounded tmpfs; no server or network is started.
docker([...base,'--user','101:101','--tmpfs','/run:rw,nosuid,nodev,size=16m,uid=101,gid=101','--tmpfs','/var/cache/nginx:rw,nosuid,nodev,size=16m,uid=101,gid=101','--entrypoint','nginx',bindings.frontend.loadedStoreId,'-t']);
const conf=docker([...base,'--entrypoint','cat',bindings.frontend.loadedStoreId,'/etc/nginx/conf.d/default.conf']);
assert.equal(lib.sha256Buffer(Buffer.from(conf)),artifact.manifest.pipelineTooling.files['deploy/release/nginx.conf']);
const result={status:'V2_ACTUAL_MAC_LOADER_AND_NATIVE_COMPONENTS_PASS',atUtc:new Date().toISOString(),applicationSha:artifact.manifest.application.releaseSha,
 macManifestSha256:loc.manifestSha256,executionTooling:tooling,bindings,backend,frontend:{nginxConfigTest:'PASS',nginxConfigSha256:lib.sha256Buffer(Buffer.from(conf))},
 network:'none',nginxProbeUser:'101:101',nginxProbeTmpfsOwner:'101:101',
 priorComponentProbeFailure:{attempt:1,stage:'nginx_config_test',cause:'Probe dropped CHOWN capability while tmpfs was root-owned; image/product code unchanged',retainedAsFailure:true},
 fullApplicationStarted:false,sourceDatabaseJoined:false,gate50V2Approved:false,newNfrBenchmark:false};
fs.writeFileSync(HERE+'/mac-native-proof.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
fs.writeFileSync(PUBLIC+'/mac-native-proof.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,applicationSha:result.applicationSha,macManifestSha256:loc.manifestSha256,bindings,backend,gate50V2Approved:false}));
