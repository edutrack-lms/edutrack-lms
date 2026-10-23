# An — Neon runtime and CDN acceptance, 2026-10-23

Operator: An. App/backend SHA: `48121b3b5031a5cf0274ae39625a54c857f18cc4` (main after #129). The cloud environment supplied `DATABASE_URL` before local `.env` loading. No URL/password/token is included here.

- `npm run db:check`: exit 0; database `edutrack_integration`, role `edutrack_backend_an`, PostgreSQL 17.11. `/health`: HTTP 200, `Database connected`.
- Read-only runtime checker before/after: PASS. Role can log in, is not superuser and has no CREATEROLE/CREATEDB/REPLICATION/BYPASSRLS; `public` USAGE=true and CREATE=false; database/schema/table ownership (including inherited) false; all 13 application tables SELECT/INSERT/UPDATE/DELETE=true. Seed date remains unverified.
- Original demo baseline scoped fingerprint before/after is unchanged: `10922ee130b3c23597f86fd6b723b1f1cf603a55838ad9821b21be1f395f3be1`. Five learners, three submitted pairs, average 83.33, pass rate 66.67; progress new/active/failed/passed/sticky 0/0/50/100/100. New test rows are outside this baseline scope, so this is not a database-wide invariant.
- Isolated fixture `[AN-CDN-20261023]`: course `06415af8-7c0d-4e47-893d-fed78f41a88c`, lesson `39c89c3c-546a-4967-9f30-868582a0a6fd`, student `ae76da99-d531-47ae-8e67-9affa1889082`. Original eight demo accounts and earlier evidence fixture were not used for writes.
- Media `https://vjs.zencdn.net/v/oceans.mp4`: browser metadata 46.613333 s, played and sought to 25.017737 s without media error. Asset stores integer duration 46 s; operator marked this *new fixture asset* ready only after reviewing the source.
- Player browser: 41/46 s -> POST HTTP 200, `lastPosition=41`, 89.13%, `completed=false`, DB agrees. Blocked one 42-s progress POST as a simulated network failure; UI showed retry warning and DB stayed at 41. Automatic retry -> POST HTTP 200, `lastPosition=42`, 91.30%, `completed=true`, DB agrees. Screenshots and JSON record request IDs. This tests progress POST loss while the CDN video remains playable; it does not simulate media streaming loss.
- CDN rewind/reload sticky completion was attempted but not confirmed by this browser run. The prior localhost MP4 sticky evidence remains separately scoped. This folder does not assert that missing CDN subcase passed.

No Neon migration, seed, reset, or automated integration suite was run. Issue #116 remains open for independent QA and remaining acceptance items.
