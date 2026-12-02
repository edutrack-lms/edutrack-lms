Quân — V2 artifact + new selected-data checkpoint/recovery peer packet, 02/12/2026

Refs #50 #51; original V1 peer #187 remains historical. This packet does not approve Gate50 V2, deploy the live V2 target, complete R-B, or accept browser/audio/UI.

Why a new checkpoint
The live demo accumulated legitimate activity after V1 deployment: seven table fingerprints changed while catalog/roles/ACL stayed identical. Quân explicitly selected KEEP CURRENT DATA and CREATE A NEW BASELINE/CHECKPOINT. No reset/deletion was performed. Outsider still has zero enrollment, quiz attempts and progress in the planned course. Historical baseline/checkpoint/kit/receipts remain unchanged.

Source and artifact
V2 application/actual CI checkout/tooling: b8898364a5fcc1c71862f9cc10942f38b3a27046.
Run46899598924 / attempt1 / numeric job143525237846 / artifact15615273644.
ZIP113768480bytes / SHA25697ba9e7669a1f524d4220a5180c6c9b426d8df96cd7f194a2f9aea41c5e28cb2; CRC and actual checkout log verified.
Mac promotion manifest: 044e4daf06f27a207e27b4f5e8498e6a1c4834adb07b1e40dc952472c61b9322; no rebuild or tar change. This is distinct from Tai's promoted44c5580d… . Actual loader observes containerd OCI IDs88260a1c… /4d29ad64…; config IDs38c0c6cc… /849fb454… remain separate.

Filesystem/native limits
Three Git trees, two lockfiles and base descriptors match V1. Full layer overlay comparison preserves content/mode/owner/link facts and records timestamp differences separately. Backend has668 build/cache/log semantic differences (114npm cache/log entries and554Node compile-cache entries); runtime subtree differences=0. Frontend semantic map differences=0. Thus do not claim every filesystem byte is identical or that the artifact label is the only raw-image difference. Runtime config except artifact label matches. Actual Linux/arm64 Node22.23.5/bcrypt6.0.0/pg8.23.0 component control passes cost12/correct/wrong; default Node compile cache disabled and target private env has no compile-cache/NODE_OPTIONS overrides. These are component checks, not a new NFR benchmark or full regression suite.
Initial isolated Nginx probe failed because its capability-free root process attempted chown on a root-owned tmpfs; retry as UID101 with owned tmpfs passes. Images/product code were not changed. Already loaded images were verified and reused; no redundant reload was performed for that retry.

New data checkpoint
Checkpoint manifest: bf8aa37bd62316d31e5974582dabb261e0ff2b755db239b413a85a3563cb19e7.
Encrypted dump:109bfc13da5efb61020805a50c16fc66619d13f6e048b87131eb1e385e9c697c.
Frozen baseline:9befbf6d3bd1aca81a7dc64e845463807dab7f8f11e387f64216d97415dfa8da.
Snapshot was taken while active live application remained V1(7a0547a8/97e4e3e8); the checkpoint is not relabeled as a live V2 execution. Recovery kit binds this data to exact V2 images/manifest for the separate drill.
Kit anchor: 68b05cb3cab49c67f9ea1262b1190fb4f0ba88d0d2b32138b642a10389c0e1dd;21payload files+manifest, private outside repo on this Mac.

Actual new recovery
New isolated target, authenticated kit only; no live source/config lookup, build, seed/migration execution or live DB join.
Verification-ready RTO: 13.059074834s; whole operator including retained-target stop: 13.987232750s. Scope remains same Mac, prepared OS/Docker/Node/Python and warm image cache; kit preparation excluded. Historical13.4279s/14.3882s evidence is not replaced or retimed.
Restore inventory matches all16table counts/hashes and catalog/owner/ACL/default ACL/roles. Runtime/snapshot preflight, kit-restored media GET/Range and gateway checks pass. Mutation ledger is Snapshot+6/Audit+2/Watch+1, with13other table hashes and catalog/roles unchanged; negative SQL42501 controls retained. Mutations run only on the new restored DB; the original live DB remains unchanged relative to the new selected baseline. Both live5174 and old precheck5173 remain healthy and original media5180 is restored after the drill. Restore target/volume/evidence retained, no prune.

Operator delta
operator/recover.py changes only two exact hardcoded pins from the #187 operator: application SHA and Mac manifest SHA. No guard is weakened. Other three operator files are byte-identical. Seven negative integrity controls pass; those controls do not invoke Docker/recovery. observer/ contains actual checkpoint, component, comparison and read-only witness source for transparent peer, not instructions to auto-execute on another machine.

Requested peer
Tu: verify original/new baseline catalog equivalence, selected data/checkpoint/kit/dump/image/manifest bindings, exact operator pins, new restored inventory/ACL/default ACL/preflights/mutation ledger/RTO boundary and current live target witness. Tai: verify CI/promotion/portable identities/state/gate fields. Public gate50-v2-pending-peer.json remains gate50Approved=false. Approval is a code/evidence peer, not a claim that the reviewer reran Mac recovery or that R-B/browser/NFR passed.

Next owner action after appropriate peer/authorization
Create a NEW private approved V2 receipt for this exact data/manifest/target; retain historical public false receipts. Use canonical existing state/lock: live V1 -> V2 -> rollback-active V1, dbAction=NONE_NO_RESTORE_OR_DROP, compare state/actual IDs and16tables/catalog/ACL at each boundary, then redeploy accepted V2 for final browser candidate. Do not fabricate state, restore/drop the live DB, or call same-artifact redeploy a two-version rollback. V1 state keeps its historical deployment Gate50 reference; the new checkpoint/witness separately proves the current data before and after R-B.

No raw DB rows, passwords/tokens/env/config, dump, key or image binaries are exported. Config file hashes are not exported. Per-file public hashes use Git blob LF/raw bytes; .gitattributes disables newline conversion in this evidence directory. Retention: Mac-only, until Quân explicitly asks deletion; no spare-machine or PITR claim. NFR01 FAIL, #46 campaign0/6/NFR05 NOT_EVALUATED remain separate. Presentation13:00 on03/12.
