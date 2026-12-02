# Optional Docker inspect Tmpfs field — host failure and parser delta

Refs #183 #46. Operator console diagnostic on Tú's existing host, following failed metadata attempt ZIP SHA256 `9e820bad415ac025ed65a59309947b7905d5bb6734495364c1b674eee29e5b40`. This note transcribes the supplied output; it is not a new host run by the reviewer.

Engine info succeeded with unchanged Engine ID ba5bab4e-7f15-44f9-bd2d-926071ecc279. DB inspect failed before launcher: `template parsing error ... at <.HostConfig.Tmpfs>: map has no entry for key "Tmpfs"`. SUT/generator inspect succeeded, IDs/PIDs/start times matched the reviewed plan. The old ZIP contains only summary/manifest, not host join evidence.

Only the optional Tmpfs access changes from direct map lookup to Go-template index. Missing/null becomes JSON null; present tmpfs maps retain values. No default tmpfs or security permission is fabricated. Independent Go template regression reads the real Python inspect action and exercises missingkey=error with absent/null/present fields. Python controls confirm diagnostic containers with missing required tmpfs still fail FIXED_TMPFS_REQUIRED and readonly mount guards remain enforced.

Local Python57/57 PASS. Go regression runs in existing pinned Go CI job; do not infer Go success from Python mocks. Native helper source/tests are unchanged. No application/auth/roles/config/permissions or historical packet bytes changed.

New preflight.py changes its tooling hash and collector payload: **old collector f91912c7 and wrapper pinning old bytes must not be used to claim this fix ran**. Request Quân peer the new source delta; then prepare a new collector from trusted pinned bases with fresh receipt/image/config binding, preserving prior receipts and failures. Submit the updated exact plan before launching. No bypass, privileged/cap/group changes, role restart or DB mutation is authorized by this fix.

Actual Engine-host preflight NOT_ACCEPTED; qualification NOT_RUN; campaign0/6; NFR05 NOT_EVALUATED. CI, parser success and role-local captures do not certify topology, resources or load.
