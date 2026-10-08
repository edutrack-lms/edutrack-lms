# BE-PROGRESS-02 (#93): resume progress in Course Detail

## Scope and branch dependency

`feature/BE-PROGRESS-02-resume-progress` starts from #92 commit `a077338`.
The dependency chain is #98 (#90) → #99 (#91) → #100 (#92) → this change (#93).
None of those PRs needs to be merged to develop this branch. Review this change
against `feature/BE-PROGRESS-01-update-progress-api` while dependencies are open.
After dependencies merge, update the branch and rerun CI before merging #93.

This implements D2 using the existing `GET /api/v1/courses/{courseId}`. There is
no separate GET progress endpoint, new migration, course completion percentage,
dashboard, analytics event transport, or watch_sessions write. The frozen
OpenAPI remains unchanged. The older backlog's Sprint 5 BE-PROGRESS-02 label is
not the scope of Sprint 4 issue #93; see Sprint4_plan.md and the frozen contract.

## Response and authorization

- Only the authenticated student with an `active` or `completed` enrollment
  receives their own saved video lesson progress. Identity comes from the
  verified token/account, never query parameters or request data.
- Guests, unenrolled/dropped students and other instructors retain the public
  outline policy. Their `progress` is null and progress is not queried.
- Owner/admin retain privileged content access, including draft courses, but
  receive `progress: null`. An enrollment row does not give a non-student access
  to progress. Drafts remain hidden from students.
- Saved progress is `{ percent, completed, lastPosition }`. PostgreSQL DECIMAL
  is converted to a JSON number. No raw DB identity/timestamps are returned.
- `lastPosition` is read from `last_position`, not derived from max `percent`.
  For a 600-second video watched to 552 then rewound to 60, the response is
  `{ "percent": 92, "completed": true, "lastPosition": 60 }`.
- `completed` is read as stored, not inferred from rounded percent. A rounded
  `percent: 90` can still have `completed: false` under the raw-ratio rule.
- Missing progress is `null` (the nullable contract), not a newly inserted row.
  A saved zero is `{ "percent": 0, "completed": false, "lastPosition": 0 }`.
  Quiz progress is not exposed by this video-only feature.
- Saved history remains visible to its authorized student even if an asset is
  missing, processing or failed. This does not grant playback: #91 still hides
  unready metadata/URLs. GET neither resets progress nor clamps it to a changed
  video's duration. Progress reset/versioning on media replacement is a separate
  product decision, not introduced here.

## Implementation and FE handoff

The route passes an enrolled student ID to `findCourseWithContent`. One additional
parameterized query reads progress for that student and the current course's video
lesson IDs across all modules. Empty/quiz-only courses need no progress query.
The existing module/lesson order and video metadata rules are preserved. This
batches progress reads only; it does not refactor the existing lesson queries.

GET is read-only: no new progress rows, timestamp updates or analytics events.
A failed progress query returns the existing sanitized error response rather
than pretending that the student has no saved history.

FE can resume from `progress?.lastPosition ?? 0` when `videoStatus === 'ready'`
and the player metadata has loaded. Resume is a player operation; this backend
change supplies the saved position but does not implement browser playback.

## Verification / QA handoff

New tests are implementation drafts for Tài to review, not Sprint acceptance.

- Unit tests cover numeric serialization, sticky/max state, lower resume position,
  rounded threshold, null versus saved zero, batch scope, ordering and DB errors.
- Real PostgreSQL/HTTP/JWT tests cover active/completed enrollments, student/course
  isolation, attempted identity spoofing, dropped enrollment, public/owner/admin
  reads, invalid/expired tokens, suspended accounts, drafts and read errors.
- End-to-end API tests POST progress via #92 then GET Course Detail to verify
  0/539/540/552/60-second positions, retries and independent student history.
- Existing #91/#92 tests that intentionally expected null before #93 are updated
  only for authorized students with saved progress; access assertions remain.

Use only a disposable test database with migrations 001 → 002 → 003 applied:

```sh
# From backend/. All three variables must point to a disposable test database.
# DATABASE_URL enables user-service integration tests; VIDEO_TEST_DATABASE_URL
# and PROGRESS_TEST_DATABASE_URL enable the video/progress integration suites.
npm run coverage
```

CI automatically uses DATABASE_URL for these suites when CI=true, as configured
by the existing Node.js 22 / PostgreSQL 14 GitHub workflow. Local test success
does not replace CI evidence or an actual browser/player resume demo.

## Local verification (2026-10-08)

- Node.js 26.5.0 / PostgreSQL 18.4, disposable cluster on port 55493; no project
  database was used. Migrations 001, 002 and 003 applied successfully.
- Full `npm run coverage` with all three test database variables set:
  **154 passed, 0 failed, 0 skipped**; overall backend line coverage **89.56%**.
- New resume suite: 7 unit tests and 12 PostgreSQL/HTTP subtests. Existing video,
  progress, authentication and enrollment suites also passed.
- `git diff --check` passed. GitHub CI (Node.js 22 / PostgreSQL 14) and real
  frontend/player resume verification remain pending after push/review.
