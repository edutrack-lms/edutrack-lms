'use strict';
const fs=require('node:fs'),path=require('node:path');
const folder=__dirname,loc=JSON.parse(fs.readFileSync(path.join(folder,'release-target-location.private.json')));
const lib=require('/private/tmp/quan-execution-20261201/pr178-test-checkout/scripts/release/lib/release-common.cjs');
const output='/Users/mac/edutrack-lms/outputs/quan-20261202-release-acceptance';
const checkpoint=JSON.parse(fs.readFileSync(path.join(output,'release-checkpoint.json')));
const recovered=JSON.parse(fs.readFileSync(path.join(output,'new-release-recovery/report.json')));
const {strict:assert}=require('node:assert');
assert.equal(recovered.status,'PASS');assert.equal(recovered.releaseManifestSha256,loc.manifestSha256);
const env=lib.validateRuntimeEnvFile(path.join(loc.target,'runtime.env'),'/private/tmp/quan-execution-20261201/pr178-test-checkout');
const value={kind:'EDUTRACK_GATE50_RECEIPT',gate50Approved:false,operatorVerified:true,
 verifiedBy:'Nguyen Minh Quan — actual operator; independent Tu target/delta peer PENDING',
 verifiedAtUtc:new Date().toISOString(),targetAlias:'quan-mac-demo-20261202',composeProject:loc.project,targetPlatform:'linux/arm64',
 dbName:env.dbName,dbHost:env.dbHost,dbPort:env.dbPort,dbSchema:env.dbSchema,dbRole:env.dbRole,dbTargetFingerprint:env.dbTargetFingerprint,
 schemaFingerprint:'671e473c3b2ee7f15845897581a8d0eddb0bae42',releaseSha:loc.applicationSha,manifestSha256:loc.manifestSha256,
 backupSha256:checkpoint.files['database.dump.aesgcm'].sha256,
 checkpointBaselineSha256:checkpoint.files['frozen-catalog-data.json'].sha256,
 mediaSha256:checkpoint.files['educational-video.mp4'].sha256,
 recoveryVerificationReadySeconds:recovered.rtoObservedSeconds,
 recoveryScope:recovered.rtoScope,independentPeer:'PENDING',releaseTargetAccepted:false,
 evidence:['target-preflight.json','post-recovery-target-readonly.json','release-checkpoint.json','new-release-recovery/report.json',
 'new-release-recovery/preflight-before.json','new-release-recovery/preflight-after.json','new-release-recovery/mutation-result.json','new-release-recovery/restored-media-http.json'],
 remaining:['Independent peer of new release checkpoint/operator delta/target receipt','Gate50 approval before release deploy','T07-T09 and A04/A05/A07 actual browser acceptance']};
fs.writeFileSync(path.join(loc.target,'gate50-pending-peer.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
fs.writeFileSync(path.join(output,'gate50-pending-peer.json'),JSON.stringify(value,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'GATE50_OPERATOR_EVIDENCE_READY_PENDING_INDEPENDENT_PEER',gate50Approved:false,operatorVerified:true,dbTargetFingerprint:env.dbTargetFingerprint}));
