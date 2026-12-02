'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const HERE=__dirname,ROOT='/private/tmp/quan-execution-20261201/pr178-test-checkout';
const PUBLIC='/Users/mac/edutrack-lms/outputs/quan-20261202-rb-v2';
const lib=require(ROOT+'/scripts/release/lib/release-common.cjs');
const target=JSON.parse(fs.readFileSync('/private/tmp/quan-mac-release-final-20261202/release-target-location.private.json'));
const release=JSON.parse(fs.readFileSync(HERE+'/release-location.private.json'));
const checkpoint=JSON.parse(fs.readFileSync(PUBLIC+'/new-data-checkpoint.json'));
const kit=JSON.parse(fs.readFileSync(PUBLIC+'/new-recovery-kit-trust-anchor.json'));
const recovered=JSON.parse(fs.readFileSync(PUBLIC+'/new-data-recovery/report.json'));
const wrapper=JSON.parse(fs.readFileSync(PUBLIC+'/new-data-recovery-wrapper.json'));
const observer=JSON.parse(fs.readFileSync(PUBLIC+'/after-recovery-v1-target-observer.json'));
const native=JSON.parse(fs.readFileSync(PUBLIC+'/mac-native-proof.json'));
assert.equal(recovered.status,'PASS');assert.equal(recovered.releaseManifestSha256,release.manifestSha256);assert.equal(wrapper.operatorExitCode,0);
assert.equal(observer.status,'PASS');assert.equal(observer.database.baselineSha256,checkpoint.files['frozen-catalog-data.json'].sha256);
assert.equal(recovered.kitManifestSha256,kit.kitManifestSha256);assert.equal(native.macManifestSha256,release.manifestSha256);
const env=lib.validateRuntimeEnvFile(path.join(target.target,'runtime.env'),ROOT);
assert.equal(env.dbTargetFingerprint,'81cbc19cf4f026f866a1afe2467cd9a04b5e36874ba48ee610ba65e1b92eff67');
const privateEnv=fs.readFileSync(path.join(target.target,'runtime.env'),'utf8');
assert.ok(!/^NODE_(?:OPTIONS|COMPILE_CACHE|DISABLE_COMPILE_CACHE)=/m.test(privateEnv));
const value={kind:'EDUTRACK_GATE50_RECEIPT',gate50Approved:false,operatorVerified:true,
 verifiedBy:'Nguyen Minh Quan — actual operator; new selected-data/V2 binding peer PENDING',verifiedAtUtc:observer.atUtc,
 targetAlias:'quan-mac-demo-20261202',composeProject:target.project,targetPlatform:'linux/arm64',
 dbName:env.dbName,dbHost:env.dbHost,dbPort:env.dbPort,dbSchema:env.dbSchema,dbRole:env.dbRole,dbTargetFingerprint:env.dbTargetFingerprint,
 schemaFingerprint:'671e473c3b2ee7f15845897581a8d0eddb0bae42',releaseSha:release.applicationSha,manifestSha256:release.manifestSha256,
 backupSha256:checkpoint.files['database.dump.aesgcm'].sha256,checkpointBaselineSha256:checkpoint.files['frozen-catalog-data.json'].sha256,
 checkpointManifestSha256:checkpoint.checkpointManifestSha256,recoveryKitManifestSha256:kit.kitManifestSha256,
 mediaSha256:checkpoint.files['educational-video.mp4'].sha256,recoveryVerificationReadySeconds:recovered.rtoObservedSeconds,
 wholeOperatorExitSeconds:wrapper.wholeOperatorElapsedSeconds,recoveryScope:recovered.rtoScope,
 independentPeer:'PENDING_V2_AND_NEW_DATA_BINDING',sourceActiveApplicationAtSnapshot:checkpoint.sourceActiveApplicationSha,
 userSelectedCurrentData:true,releaseTargetAccepted:false,outsiderPrestate:checkpoint.outsiderPrestate,
 remaining:['Independent peer of exact new data/checkpoint/operator/artifact/target bindings','Explicit owner Gate50 V2 approval',
 'Actual live V1-V2-V1 R-B and final V2 redeploy','A04/A05/A07 Mac browser/audio/UI acceptance']};
fs.writeFileSync(path.join(target.target,'gate50-v2-pending-peer.json'),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
fs.writeFileSync(PUBLIC+'/gate50-v2-pending-peer.json',JSON.stringify(value,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'V2_AND_NEW_DATA_OPERATOR_EVIDENCE_READY_PENDING_PEER_OWNER',releaseSha:value.releaseSha,manifestSha256:value.manifestSha256,
 checkpointBaselineSha256:value.checkpointBaselineSha256,recoveryVerificationReadySeconds:value.recoveryVerificationReadySeconds,
 wholeOperatorExitSeconds:value.wholeOperatorExitSeconds,dbTargetFingerprint:value.dbTargetFingerprint,gate50Approved:false}));
