# BE-VIDEO-01 (#90): lesson + VideoAsset mutations

## Contract and behavior

- `POST /api/v1/courses/modules/:moduleId/lessons` creates a lesson, optionally with `videoAsset`.
- `PATCH /api/v1/courses/lessons/:lessonId` accepts `videoAsset` alone or alongside lesson fields.
- A supplied `videoAsset` must contain exactly `storageUrl` and `duration`. No client-managed status.
- URL: absolute HTTP(S), no embedded credentials, at most 500 characters. Duration: positive PostgreSQL INTEGER seconds.
- Only a course owner instructor or admin may write. Student, anonymous, and other instructors cannot write.
- `videoAsset` is invalid for a quiz. A PATCH without `type` uses the stored lesson type.
- Video writes reject legacy `contentUrl`; use `videoAsset.storageUrl`. Switching a legacy lesson to video clears `content_url`.
- Lesson + asset writes use one checked-out connection and transaction. Any failure rolls both back. Ownership is checked again with row locks inside the transaction.
- Upsert uses `ON CONFLICT (lesson_id) DO UPDATE`. The asset ID is retained.
- New assets and changed URL/duration start at `processing`. Resubmitting identical ready metadata preserves `ready`; resubmitting a failed asset restarts processing.
- Omitting `videoAsset` leaves the stored asset unchanged. Switching to quiz retains the asset but hides it in mutation responses; no implicit destructive cleanup of watch history.
- Mutation responses include `videoAsset` only for a ready video; otherwise null. `videoStatus` is processing/ready/failed/null and `progress` is null.
- Course Detail read integration belongs to #91. Progress writes/reads belong to #92/#93. This change does not implement these endpoints or migrate legacy video URLs.

## Demo readiness: trusted backend operator review

No storage provider/processing worker has been configured yet. API writes deliberately do not fetch arbitrary submitted URLs, and syntactically valid URLs do not automatically become ready.

For Sprint 4 demo, the backend operator uses a manual media review command. This is an explicit operator attestation, not an automatic media probe or production transcoder. The operator must check the *current* source using their trusted storage tools/player: it is accessible for the intended demo playback, plays/seeks successfully, and its duration matches the stored integer seconds. Record the check in the #90 QA handoff. Do not put JWTs, passwords, or signed URLs into evidence logs.

From `backend/` with a local/test `DATABASE_URL` (or `backend/.env`):

```sh
node scripts/review-video-asset.js <lessonId>
```

The output includes `review_version`. Read this token **before** checking the media. After verification:

```sh
node scripts/review-video-asset.js <lessonId> <review_version> ready --confirm-media-reviewed
```

If verification fails, use `failed` instead of `ready`. This operation is available only to someone with backend/database access; it is not exposed through HTTP. The command does not print storage URLs. Both result states require explicit confirmation that the media has been checked.

The token is PostgreSQL `xmin`, used only as a short-lived compare-and-set guard. If the asset changed during review or is no longer processing, the command refuses the update. Read a fresh token and recheck the source. Never reuse tokens across database restore or long-running jobs. A future worker may replace this manual review through the internal `reviewVideoAsset` service without changing the public API.

## QA handoff

New tests are implementation drafts for Tài to review; local results are not Sprint acceptance/CI evidence. Existing QA tests/workflow and migrations are unchanged.

Check owner/admin writes, wrong-role/non-owner denial, nested-only PATCH, quiz mismatch, invalid/empty asset, URL length/protocol, duration bounds, status injection, one asset per lesson, rollback, unchanged asset preservation, and stale review rejection. Verify a fresh database with migrations 001 → 002 → 003 before integration runs. Do not run integration fixtures against production.

```sh
# From backend/
npm test
npm run coverage
# Explicit test database only; see tests/video-asset.integration.test.js.
VIDEO_TEST_DATABASE_URL=postgresql://... node --test tests/video-asset.integration.test.js
```

## Local verification (2026-10-08)

- Node.js 26.5.0 and a disposable PostgreSQL 18 instance, separate from the project's database.
- Applied migrations 001, 002 and 003 before the full run.
- Ran `npm run coverage` with both `DATABASE_URL` and `VIDEO_TEST_DATABASE_URL` pointing to that test instance: **76 passed, 0 failed, 0 skipped**.
- Backend line coverage: **86.98%**. Both new lesson/video-asset services: **100% line coverage**.
- Includes HTTP ownership checks, real transaction rollback, concurrent upserts and a subprocess test of the operator CLI's confirmation/stale-token guard.
- Media playback itself is not verified by these tests; perform the manual demo review above with an actual video.
- Repository CI uses Node.js 22 / PostgreSQL 14; its result still needs checking on the PR. Tài should review the new test drafts before Sprint acceptance.
