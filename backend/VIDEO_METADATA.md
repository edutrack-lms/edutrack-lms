# BE-VIDEO-02 (#91): Video metadata in Course Detail

## Scope and dependency

- Endpoint: `GET /api/v1/courses/{courseId}`; no new video endpoint.
- Implements the frozen `videoAsset` / `videoStatus` names in `docs/openapi-spec.yaml`, not the older Sprint 4 plan's illustrative `video.url` payload.
- Built on #90 / PR #98, commit `5da9ce6`, on branch `feature/BE-VIDEO-02-expose-video-metadata`. The #90 branch is unchanged.
- Merge #98 first. If reviewed as a stacked PR beforehand, use the #90 branch as the comparison base and explicitly mark the dependency. After #98 merges, update/rebase this branch onto `main` and verify that the PR diff contains only #91 changes (especially if #98 was squash-merged).
- No changes to OpenAPI, migrations, frontend, CI workflow or #90's mutation/readiness code.

## Access and response

| Reader / state | Response |
| --- | --- |
| Guest, unenrolled/dropped student, non-owner instructor | Published outline only; `videoAsset`, `videoStatus`, `progress` are null. No private lesson content, video URL or video metadata query. |
| Student enrolled with `active` or `completed` status | Published course content and permitted video metadata. Enrollment in another course does not grant access. |
| Course owner / admin | Content and permitted video metadata, including draft courses. |
| Other readers of draft courses | Existing 404 behavior retained. |
| Invalid token / inactive account | Existing 401 behavior retained; no anonymous fallback. |

For an authorized reader:

- Ready video: `videoAsset = { id, lessonId, storageUrl, duration, status: "ready" }`, `videoStatus = "ready"`.
- Processing/failed video: `videoAsset = null`, `videoStatus = "processing"` / `"failed"`; no asset URL or duration is exposed.
- Video without asset: both fields are null. Never fall back to `lessons.content_url`.
- Quiz: both fields are null, even if an old video asset is retained after a type change. Existing authorized quiz content is preserved.
- Video lessons omit legacy `contentUrl` entirely, including old database rows.
- **`progress` remains null as a placeholder.** This issue does not read/write `lesson_progress` or implement resume; #92/#93 own those behaviors.

Authorized course reads add at most one parameterized batch query to `video_assets`, scoped to the video lesson IDs already loaded for this course. Module/lesson ordering and empty modules are preserved. Public reads do not query `video_assets` at all. This is not a redesign of the existing per-module lesson queries.

## QA handoff

New tests are implementation drafts for Tài to review:

- `tests/course-video.test.js`: ready/processing/failed/missing mapping, D1, quiz compatibility, no public metadata query, one batch query, course scoping, ordering and query failures.
- `tests/course-video.integration.test.js`: real PostgreSQL + signed JWT + HTTP; roles and enrollments, draft visibility, invalid auth, missing/invalid IDs, cross-course isolation and #90 → #91 integration.
- `tests/course.routes.test.js`: updates one obsolete Sprint 3 expectation that video content is returned via `contentUrl`. The test continues to assert that enrolled students receive private lesson text.

Use a **disposable test database**, with migrations 001 → 002 → 003 applied. Do not use production. The video integration suites create/drop their own generated schemas; the existing user integration suite uses a rollback transaction.

```sh
# From backend/; these variables must reference the disposable test database.
DATABASE_URL=postgresql://... VIDEO_TEST_DATABASE_URL=postgresql://... npm run coverage
```

In CI, the new integration suite uses `DATABASE_URL` only when `CI=true`, matching the existing #90 test convention. Locally, missing `VIDEO_TEST_DATABASE_URL` skips video integration; do not report such a run as full verification.

Frontend handoff: An should consume `lesson.videoAsset.storageUrl` / `.duration` only when `videoStatus === "ready"` and `videoAsset` is non-null. A null asset is not necessarily an API error; distinguish enrollment, processing/failed and missing asset states. Progress/resume integration is still pending #92/#93.

## Local verification (2026-10-08)

- Environment: Node.js 26.5.0, disposable PostgreSQL 18.4; project database untouched.
- Applied migrations 001 → 002 → 003; ran the full coverage command above with both database variables set to the disposable instance.
- Result: **99 passed, 0 failed, 0 skipped**; backend line coverage **88.12%** (configured threshold: 60%). This includes #90 and the existing auth/enrollment regressions.
- `node --check` and `git diff --check` passed.
- These are local implementation results, not CI or final Sprint acceptance evidence. Repository CI uses Node.js 22 / PostgreSQL 14; rerun on the #91 PR after updating its base. Tài remains responsible for final QA review.
- These tests verify metadata and access control, not actual media streaming/playback. Old video lessons without a ready VideoAsset intentionally remain unavailable; no legacy data migration is included.
