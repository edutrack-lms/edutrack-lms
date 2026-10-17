# Sprint 5 backend handoff — #35 and #39

Baseline: main `0d21755` (PR #108). Product decisions confirmed by Quân in chat on 2026-10-16. Migration and backend test changes are explicitly authorized for this branch; frontend and workflow remain owned by An/Tài.

## Contract and workflow

`docs/openapi-spec.yaml` is the API source of truth. All routes below are under `/api/v1` and require Bearer authentication. Errors retain `{code,message,requestId}`.

| Action | Method/path | Result |
| --- | --- | --- |
| Create quiz for existing quiz lesson | POST `/lessons/{lessonId}/quiz` | 201, draft definition |
| Replace draft definition | PUT `/quizzes/{quizId}` | 200; replaces questions/options and returns new IDs; resets draft |
| Publish | POST `/quizzes/{quizId}/publish` | 200; rejects empty/invalid quiz |
| Read quiz | GET `/quizzes/{quizId}` | Student-safe questions; author/admin additionally see answer keys |
| Delete unattempted quiz | DELETE `/quizzes/{quizId}` | 204 |
| Start/resume | POST `/quizzes/{quizId}/attempts` | 201 new / 200 same in-progress attempt |
| History | GET `/quizzes/{quizId}/attempts` | Own attempts, newest first |
| Submit | POST `/submissions/{submissionId}/submit` | Result; immutable after first submission |
| Read attempt/result | GET `/submissions/{submissionId}` | Owner student or course owner/admin |
| My Courses | GET `/me/courses` | Published enrolled courses, progress, latest submitted result |
| Instructor dashboard | GET `/courses/{courseId}/analytics` | Enrolled learners, progress, best-score metrics |

History/My Courses/analytics accept `page` (default 1) and `limit` (default 20, max 100), returning `{items,page,limit,total}`. Analytics headline metrics cover all eligible students, not only the current page.

Course Detail adds `courseProgress` (null for callers without enrolled student context), quiz lesson `quizId`/`quizStatus` for authorized content readers, and includes saved quiz progress. No separate GET course-progress endpoint. Existing video progress and resume fields remain unchanged.

### Definition example (An and Tài use the same DTO)

```json
{
  "title": "Module 1 quiz",
  "maxAttempts": 3,
  "questions": [
    {"text":"Choose one","type":"single","points":1,"options":[{"text":"Correct","isCorrect":true},{"text":"Incorrect","isCorrect":false}]},
    {"text":"Choose all correct","type":"multiple","points":3,"options":[{"text":"A","isCorrect":true},{"text":"B","isCorrect":true},{"text":"C","isCorrect":false}]}
  ]
}
```

Use returned question/option IDs, never array positions, in submit:

```json
{"answers":[{"questionId":"<returned UUID>","selectedOptionIds":["<returned option UUID>"]}]}
```

`answers: []` and omitted questions are valid and score zero. Omitted `answers`, foreign/duplicate question or option IDs, and multiple selections on single choice return 400. Question weights are integer 1–999 (compatible with existing `answers.awarded_points NUMERIC(5,2)`); definitions allow up to 100 questions and 2–20 options each, subject to existing 32 KB HTTP payload limit.

## Frozen behavior

- One active attempt per student/quiz. Start retries return that attempt; maxAttempts includes first attempt. Exhaustion => 403 ATTEMPTS_EXHAUSTED. No timer/deadline.
- Multiple choice is exact-set all-or-nothing. The displayed/stored score is rounded to two decimals on a 0–100 scale, but passing compares the unrounded weighted ratio: earnedPoints * 100 >= totalPoints * 60. For example, 11999/20000 displays score 60 but passed=false; 12000/20000 displays score 60 and passed=true. Clients must use passed, not infer it from the rounded score.
- Same attempt + same normalized selections (including reordered arrays) returns saved score/time. Different selections => 409 SUBMISSION_LOCKED. Missing and explicitly empty answers are equivalent.
- Answer keys/per-question awardedPoints are withheld until the student has passed, or all attempts are used with none active. Author/admin may review their course's submissions. A student cannot inspect/submit another student's attempt.
- Definition, configuration and quiz lesson edits are locked after first attempt. Course/module/lesson/quiz deletes that would remove attempt history return 409 QUIZ_LOCKED.
- Submit saves answers, scores, lesson progress and enrollment completion in one transaction. Concurrent start/submit are serialized. Backend keeps shared pool/injected database and existing middleware.
- Quiz progress is 0 until a pass, then 100 forever; quiz score lives separately in submissions. This satisfies migration 004's `completed => percent >=90` constraint without weakening video rules.
- Course progress counts completed required video/quiz lessons / all required lessons. Optional lessons never enter either count. No required lessons => 0%, completed=false.
- Completing all required lessons through a video/quiz write sets enrollment completed and preserves its first completedAt. Aggregate reads do not mutate data. Completion timestamp is historical; aggregate reflects current required content if instructors later add lessons.
- Analytics uses best submitted score per enrolled student/quiz pair. Mean and pass rate use submitted pairs only; no submissions => null metrics. My Courses uses the most recently submitted result, even if it is lower than a prior pass.
- Pass-rate membership and solution disclosure use the same unrounded rule as submit/completion. Result reads and retries derive it from immutable answers.awarded_points and locked question weights, without rewriting stored scores or submittedAt and without a new migration. Best-score averages remain based on rounded stored scores; two students can both display 60 while only one passes.

## Migration 005 — Tú review

Run after 001–004 before starting new backend. Adds questions.type, answer_options, positive points/quota/attempt checks, score bounds, and one-in-progress partial unique index. Backfills existing selected_option_id without deleting it or modifying historical scores. Existing questions with multiple correct options are classified multiple. Safe rerun is tested.

Legacy duplicate active attempts or invalid points/quota/scores cause migration failure and transaction rollback; review/fix the data with the owner rather than silently discard history. Do not roll back by dropping answer_options once new multiple-choice attempts exist. No production database was migrated by this task.

Each CHECK is detected independently by constraint name and target table, so rerunning 005 restores missing checks in a partially upgraded schema. Tests cover every possible single retained CHECK and same-name constraints on unrelated tables. Legacy multiple-choice classification preserves the historical selection and score; it never invents additional selections from the answer key. Migration failure tests use one connection, explicitly roll back the failed script, verify legacy rows and schema are unchanged, then retry after repairing only the test fixture. These are separate from API transaction rollback tests.

## Verification — Tài handoff

Disposable PostgreSQL 18 on port 55495 was used locally; existing CI targets PostgreSQL 14 / Node 22. CI already applies all migrations and runs `npm run coverage`; new integration suites use QUIZ_TEST_DATABASE_URL locally or DATABASE_URL when CI=true. No workflow edits required.

```sh
# These URLs MUST target a disposable test database with 001–005 applied to public.
DATABASE_URL=<test-db-url> \
VIDEO_TEST_DATABASE_URL=<test-db-url> \
PROGRESS_TEST_DATABASE_URL=<test-db-url> \
QUIZ_TEST_DATABASE_URL=<test-db-url> npm run coverage
```

New tests cover fresh/upgrade migrations, preserved legacy answers, rerun, authoring, enrollment/ownership, one active attempt under concurrency, simultaneous submit, conflicting submit, rollback via injected DB trigger failure, empty answers, exact-set grading, 60-point boundary, sticky completion, disclosure timing, parent history protection, history/latest/best-score distinctions and 0/25/50/75/100 required-only progress. Existing Sprint 4 tests retain access/resume assertions while updating obsolete video-only/no-course-completion expectations.

`tests/quiz-threshold.integration.test.js` additionally exercises real HTTP/JWT/PostgreSQL at 59.995% versus exactly 60%: submit, GET/retry timestamps, prior-result classification, answer disclosure during another active attempt and after exhaustion, sticky lesson/enrollment completion, and class/per-student pass rates with equal displayed scores. These cases must run with QUIZ_TEST_DATABASE_URL (or CI=true and DATABASE_URL).

Local full-suite result and CI link are recorded in the PR. Local timings are diagnostic, not production/load-test claims. An/Tài still own browser Quiz/Player E2E and final shared-SHA acceptance; skipped or unrun browser checks are not represented as passed.

## Integration order

1. Tú reviews/runs 005 on the shared test DB and supplies demo seed using the definition above.
2. An uses OpenAPI and returned IDs for editor, Quiz/Result/History, Course Detail and dashboards; Catalog should call the existing real API.
3. Tài runs full backend/API suites and real-browser Quiz/Player flows; sends production bugs to Quân.
4. Linh records acceptance per evidence and SHA, including carried Sprint 4 checks. At-risk spec and advanced watch/drop-off analytics remain outside this implementation.

## Local verification record — 2026-10-16

- Node 26.5.0 / PostgreSQL 18.4, disposable DB only; public schema initialized with 001–005, integration suites use isolated schemas.
- Full `npm run coverage` with the four explicit test database variables above: **170 passed, 0 failed, 0 skipped**, backend line coverage **92.10%**.
- Includes Start vs parent-delete race (five iterations), two concurrent same-answer submissions and conflicting submissions. Diagnostic same-answer concurrent requests completed in 20 ms in this run.
- OpenAPI YAML parsed and all local `$ref` targets resolved. Production/browser performance remains unmeasured.
