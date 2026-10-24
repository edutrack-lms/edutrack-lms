# An — Neon runtime and CDN sticky completion, 2026-10-25 (UTC+07)

Operator: An. Frontend/backend SHA: `33b52d750d1dd5c2026954c2d3c77316519ae276` (main as announced by Quan). The current runtime process had `DATABASE_URL` and connected successfully; this evidence does **not** attest which password/config revision it used. No URL, password or token is included.

## Connection and login

- `npm run db:check` exited 0: database `edutrack_integration`, role `edutrack_backend_an`, PostgreSQL 17.11. `/health` returned HTTP 200, `Database connected`.
- New isolated student and instructor accounts both logged in through the API (HTTP 200). Student browser login opened the own course; instructor browser login routed to `/instructor/dashboard`. No original eight demo accounts were used for writes.
- The read-only runtime checker on this SHA returned PASS before and after testing. Its scoped baseline fingerprint was identical at both points (`10922ee130b3c23597f86fd6b723b1f1cf603a55838ad9821b21be1f395f3be1`), as were metrics, progress and protected fixture status. This is scoped baseline evidence, not proof the entire database was unchanged.

## Isolated CDN fixture

Tag `[AN-CDN-STICKY-20261025]`: course `77d4e3fb-b839-4177-86f6-aaa79a03a3bc`, video lesson `94630425-988d-4c2a-91d3-79d90f854a3e`, student `9e1e5893-4490-420f-a080-dea6146e7488`. The source is the same public CDN media from the earlier evidence, `https://vjs.zencdn.net/v/oceans.mp4`. Current browser metadata reported 46.613333 seconds and play/seek to ~25 seconds succeeded without media error. The asset stores integer duration 46 seconds; this new asset alone was marked `ready` after manual media review.

## Browser/API/DB result

- CDN Player saved 42/46 seconds: POST HTTP 200, `lastPosition=42`, 91.30%, `completed=true`; DB agreed.
- After rewinding to 20 seconds: a **new POST HTTP 200** stored `lastPosition=20`, while `percent=91.30` and `completed=true` stayed sticky. DB agreed. This verifies a new write, rather than accepting the previous seeded position.
- Reloading the course restored the player at 20 seconds (`readyState=4`, no media error); GET Course Detail reported lesson `lastPosition=20`, `completed=true` and course progress 100%; DB still recorded the same values.
- The screenshot after reload was captured in a separate browser session because the CDP screenshot call in the assertion run closed the target page. The functional assertions had already passed; `cdn-sticky-ui.json` retains this diagnostic as `finalScreenshot=unavailable-after-functional-assertions`.

This run verifies CDN rewind/reload after completion. The earlier `2026-10-23` evidence covers fresh 41/46 below threshold, 42/46 completion and a simulated failed progress POST followed by successful retry. This run did not simulate loss of the CDN media stream itself. No seed, reset, migration or automated test suite was run against shared Neon. Issue #116 remains open for independent QA and other outstanding ACs.
