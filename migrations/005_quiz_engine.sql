-- Sprint 5: additive upgrade, preserving legacy single-choice answers.
BEGIN;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS type VARCHAR(16) NOT NULL DEFAULT 'single';
-- Infer legacy multi-answer questions once, before enforcing the new contract.
UPDATE questions q SET type='multiple' WHERE type='single' AND
  (SELECT count(*) FROM options o WHERE o.question_id=q.id AND o.is_correct)>1;
CREATE TABLE IF NOT EXISTS answer_options (
  answer_id UUID NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES options(id) ON DELETE RESTRICT,
  PRIMARY KEY (answer_id, option_id)
);
INSERT INTO answer_options(answer_id,option_id)
SELECT id,selected_option_id FROM answers WHERE selected_option_id IS NOT NULL
ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS idx_answer_options_option ON answer_options(option_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_submission_in_progress
ON submissions(quiz_id,student_id) WHERE status='in_progress';
DO $$ BEGIN
 -- Check each constraint on its own target table. A partially upgraded schema
 -- may already contain any subset; one existing CHECK must not hide the rest.
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_question_type' AND conrelid='questions'::regclass) THEN
  ALTER TABLE questions ADD CONSTRAINT chk_question_type CHECK(type IN ('single','multiple'));
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_question_points' AND conrelid='questions'::regclass) THEN
  ALTER TABLE questions ADD CONSTRAINT chk_question_points CHECK(points>0);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_quiz_attempts' AND conrelid='quizzes'::regclass) THEN
  ALTER TABLE quizzes ADD CONSTRAINT chk_quiz_attempts CHECK(max_attempts>0);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_submission_score' AND conrelid='submissions'::regclass) THEN
  ALTER TABLE submissions ADD CONSTRAINT chk_submission_score CHECK(score IS NULL OR score BETWEEN 0 AND 100);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_submission_attempt_no' AND conrelid='submissions'::regclass) THEN
  ALTER TABLE submissions ADD CONSTRAINT chk_submission_attempt_no CHECK(attempt_no>0);
 END IF;
END $$;
COMMIT;
