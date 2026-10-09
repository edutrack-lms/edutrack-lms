# BE-PROGRESS-01 (#92): Update Lesson Progress API

## Scope and dependency

- `POST /api/v1/lessons/{lessonId}/progress`, following `docs/openapi-spec.yaml` and Sprint 4 log-only rules in `docs/analytics-events.md`.
- Branch: `feature/BE-PROGRESS-01-update-progress-api`, based on #91 commit `9911e6d` (which includes #90 / PR #98). Neither earlier branch is changed.
- For stacked review before the dependencies merge, compare against the #91 branch. Merge #90 → #91 → #92 in order; update the base and rerun CI after prior reviews/merges. If a parent is squash-merged, update branch history so only #92 changes appear against `main`.
- No changes to migrations, OpenAPI, existing tests, frontend or CI workflow. New tests are implementation drafts for Tài, not final QA acceptance.
- No GET progress endpoint, Course Detail progress reads, course completion percentage, dashboards or `watch_sessions` writes. Course Detail still has `progress: null`; #93 owns resume reads.

## Request and response

Authenticated student, valid enrollment (`active` or `completed`), published course, video lesson and ready VideoAsset:

```http
POST /api/v1/lessons/{lessonId}/progress
Authorization: Bearer <student-access-token>
Content-Type: application/json

{"watchedSeconds":540}
```

For a 600-second video:

```json
{"percent":90,"completed":true,"lastPosition":540}
```

Only `watchedSeconds` is required. Unlike older Sprint 4 planning examples, `totalSeconds` is not required or trusted. Identity comes from the authenticated user, course/asset relationships and duration from DB. Extra client fields (including studentId, totalSeconds, percent, completed, sessionId and timestamp) are ignored and not copied into logs; the frozen request schema does not forbid additional properties.

The 200 response references OpenAPI `LessonProgress`, whose required fields are
`percent`, `completed`, and `lastPosition`. `lessonId` is a path parameter, not a
required response field; QA must not require it in the response. Percent is a
JSON number rounded to two decimal places, not a fixed-width string (`90` is
valid; it need not be serialized as `90.00`). The OpenAPI description now makes
this existing implementation behavior explicit; the response shape is unchanged.

- `watchedSeconds` must be a nonnegative integer, at most the current DB duration (and within PostgreSQL INTEGER range).
- Store percent rounded to two decimals, retaining `max(previousPercent, currentPercent)` atomically.
- Completion uses the **raw** 90% threshold before rounding; once true, it stays true.
- Store the processed request's watchedSeconds as lastPosition, even on seek-back. This is processing order, not client chronological order; there is no client sequence/timestamp contract. Frontend should retry only its latest pending position.
- Example: 539/600 → 89.83%, incomplete; 540/600 → 90%, complete; 541/600 → 90.17%, complete. After 552 then 60 seconds: `{percent:92, completed:true, lastPosition:60}`.
- 89999/100000 rounds to percent 90 but remains incomplete until 90000 seconds. FE must use `completed`, not infer completion from rounded percent.

## Authorization and errors

| Condition | Result |
| --- | --- |
| Missing/invalid JWT or inactive account | 401, existing auth error envelope |
| Instructor/admin, no enrollment, dropped enrollment, enrollment only in another course | 403 FORBIDDEN |
| Invalid lesson UUID | 400 INVALID_UUID, consistent with other lesson routes |
| Missing lesson / lesson in draft course | 404 NOT_FOUND; draft visibility follows existing Course Detail behavior |
| Invalid watchedSeconds, above DB duration, quiz, missing/non-ready asset, invalid DB duration | 400 INVALID_PROGRESS; no progress mutation |

Every error uses the existing `{code, message, requestId}` envelope. Malformed JSON is handled by existing Express middleware. Readiness/draft preconditions are explicit implementation choices within existing status codes for Linh/Tài to review; no new public API/schema has been added.

## Transaction and concurrency

- One checked-out PostgreSQL connection per write; BEGIN/COMMIT, rollback on error, release always. A failed rollback discards the connection.
- Shared locks hold the lesson/course/module and asset metadata stable while validating/writing.
- Lock the enrollment row for update. This serializes writes per student/course, including concurrent first inserts, and prevents dropping that enrollment in the middle of an accepted write. Different students have different enrollment locks.
- Read prior completion under a row lock, then use `ON CONFLICT (student_id, lesson_id) DO UPDATE` with SQL `GREATEST` / boolean OR. Save last_position from the processed request and updated_at with `clock_timestamp()`.
- Same-student writes to different lessons in one course also serialize: a deliberate simple Sprint 4 trade-off, not a high-throughput optimization.

## Backend log-only events

- After a successful commit: structured JSON `video_progress_updated` with server-generated eventId/timestamp, trusted student/course/lesson/asset IDs, currentTime, DB duration and `metadata.positionPercent`.
- `video_completed` only on a new false/absent → true transition, with `{thresholdRatio:0.9,isSticky:true}`. Concurrent requests/retries do not create another transition.
- Invalid progress records an operational warning named `video_progress_rejected` with IDs/code, without raw body or untrusted timestamps. This is a validation warning, not a new client analytics endpoint.
- Never log tokens, credentials, video URLs, sessionWatchSeconds or an invented sessionId.
- Logs are best effort, emitted after commit, with no durable outbox/exactly-once delivery guarantee. Sink failures must not turn a saved progress update into a failed API response; a process crash between commit and logging can lose an event.

## QA and frontend handoff

- `tests/progress.test.js`: input/ratio boundaries, trusted identity, rollback/release, sticky response and failing log sinks.
- `tests/progress.integration.test.js`: PostgreSQL + signed JWT + HTTP; role/enrollment matrix, forged identity/duration, 539/540/541 boundaries, rounding, retries/seek-back, independent students, concurrent first inserts, rollback of new/existing state, log timing and scope boundaries.
- An: send only `{watchedSeconds}` to this endpoint; display returned completed/percent, and retain latest position for retries. Resume from Course Detail is still pending #93.
- Tài: review test drafts and reproduce with an explicit disposable DB before attaching final evidence. Do not use production for tests.

```sh
# From backend/, with migrations 001 → 002 → 003 applied to a disposable DB.
DATABASE_URL=postgresql://... \
VIDEO_TEST_DATABASE_URL=postgresql://... \
PROGRESS_TEST_DATABASE_URL=postgresql://... \
npm run coverage
```

All three variables should point to that disposable test database. Progress integration uses `PROGRESS_TEST_DATABASE_URL`, or CI's `DATABASE_URL` only when `CI=true`; without these it is skipped locally. Video integration uses its existing separate opt-in variable. Integration fixtures clean up their own generated schemas.

## Local verification (2026-10-08)

- Node.js 26.5.0 / disposable PostgreSQL 18.4; migrations 001 → 002 → 003 applied. Project database untouched.
- Full coverage run: **134 passed, 0 failed, 0 skipped**; backend line coverage **89.37%**. New progress route/service line coverage: **100%**.
- Includes regression coverage of #90/#91, auth and enrollment, plus concurrent progress HTTP requests and real SQL rollback.
- Syntax checks and `git diff --check` passed. No streaming/playback performance claim is made.
- Local results are not CI/acceptance evidence. CI Node.js 22 / PostgreSQL 14 and Linh/Tài review remain required on the PR.
