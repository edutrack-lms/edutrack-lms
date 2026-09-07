-- ============================================================
-- Migration: 001_init_schema.sql
-- Dự án: EduTrack LMS (Topic 16)
-- Tác giả: M3 - Phạm Văn Tú
-- Mô tả: Khởi tạo toàn bộ schema từ DB rỗng, chuẩn hóa 3NF
-- DB: PostgreSQL 14+
-- ============================================================

-- Cho phép sinh UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- ENUM TYPES
-- ============================================================
CREATE TYPE user_role AS ENUM ('student', 'instructor', 'admin');
CREATE TYPE user_status AS ENUM ('active', 'suspended');
CREATE TYPE course_status AS ENUM ('draft', 'published');
CREATE TYPE lesson_type AS ENUM ('video', 'quiz');
CREATE TYPE video_status AS ENUM ('processing', 'ready', 'failed');
CREATE TYPE enrollment_status AS ENUM ('active', 'completed', 'dropped');
CREATE TYPE quiz_status AS ENUM ('draft', 'published');
CREATE TYPE submission_status AS ENUM ('in_progress', 'submitted');

-- ============================================================
-- 1. users
-- ============================================================
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            user_role NOT NULL,
    status          user_status NOT NULL DEFAULT 'active',
    created_at      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_role ON users(role);

-- ============================================================
-- 2. courses
-- ============================================================
CREATE TABLE courses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    instructor_id   UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    title           VARCHAR(255) NOT NULL,
    description     TEXT,
    category        VARCHAR(100),
    status          course_status NOT NULL DEFAULT 'draft',
    created_at      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_courses_instructor_id ON courses(instructor_id);
CREATE INDEX idx_courses_status ON courses(status);
CREATE INDEX idx_courses_category ON courses(category);

-- ============================================================
-- 3. modules
-- ============================================================
CREATE TABLE modules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title           VARCHAR(255) NOT NULL,
    order_index     INTEGER NOT NULL
);

CREATE INDEX idx_modules_course_id ON modules(course_id);

-- ============================================================
-- 4. lessons
-- ============================================================
CREATE TABLE lessons (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_id       UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    title           VARCHAR(255) NOT NULL,
    type            lesson_type NOT NULL,
    order_index     INTEGER NOT NULL,
    required        BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX idx_lessons_module_id ON lessons(module_id);

-- ============================================================
-- 5. video_assets (1-1 với lessons)
-- ============================================================
CREATE TABLE video_assets (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id       UUID NOT NULL UNIQUE REFERENCES lessons(id) ON DELETE CASCADE,
    storage_url     VARCHAR(500) NOT NULL,
    duration        INTEGER NOT NULL, -- giây
    status          video_status NOT NULL DEFAULT 'processing'
);

-- ============================================================
-- 6. quizzes (1-1 với lessons)
-- ============================================================
CREATE TABLE quizzes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id       UUID NOT NULL UNIQUE REFERENCES lessons(id) ON DELETE CASCADE,
    title           VARCHAR(255) NOT NULL,
    max_attempts    INTEGER NOT NULL DEFAULT 1,
    status          quiz_status NOT NULL DEFAULT 'draft'
);

-- ============================================================
-- 7. questions
-- ============================================================
CREATE TABLE questions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quiz_id         UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    text            TEXT NOT NULL,
    points          INTEGER NOT NULL,
    order_index     INTEGER NOT NULL
);

CREATE INDEX idx_questions_quiz_id ON questions(quiz_id);

-- ============================================================
-- 8. options
-- ============================================================
CREATE TABLE options (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id     UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    text            VARCHAR(500) NOT NULL,
    is_correct      BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX idx_options_question_id ON options(question_id);

-- ============================================================
-- 9. enrollments
-- ============================================================
CREATE TABLE enrollments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    status          enrollment_status NOT NULL DEFAULT 'active',
    enrolled_at     TIMESTAMP NOT NULL DEFAULT now(),
    completed_at    TIMESTAMP,
    CONSTRAINT uq_enrollment_student_course UNIQUE (student_id, course_id)
);

CREATE INDEX idx_enrollments_student_id ON enrollments(student_id);
CREATE INDEX idx_enrollments_course_id ON enrollments(course_id);

-- ============================================================
-- 10. submissions (quiz attempts)
-- ============================================================
CREATE TABLE submissions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quiz_id         UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    student_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attempt_no      INTEGER NOT NULL,
    status          submission_status NOT NULL DEFAULT 'in_progress',
    score           DECIMAL(5,2),
    submitted_at    TIMESTAMP,
    CONSTRAINT uq_submission_quiz_student_attempt UNIQUE (quiz_id, student_id, attempt_no)
);

CREATE INDEX idx_submissions_quiz_id ON submissions(quiz_id);
CREATE INDEX idx_submissions_student_id ON submissions(student_id);

-- ============================================================
-- 11. answers
-- ============================================================
CREATE TABLE answers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id       UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
    question_id         UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    selected_option_id  UUID REFERENCES options(id) ON DELETE SET NULL,
    awarded_points      DECIMAL(5,2) NOT NULL DEFAULT 0,
    CONSTRAINT uq_answer_submission_question UNIQUE (submission_id, question_id)
);

CREATE INDEX idx_answers_submission_id ON answers(submission_id);
CREATE INDEX idx_answers_question_id ON answers(question_id);

-- ============================================================
-- 12. lesson_progress
-- ============================================================
CREATE TABLE lesson_progress (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id       UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    percent         DECIMAL(5,2) NOT NULL DEFAULT 0,
    completed       BOOLEAN NOT NULL DEFAULT false,
    last_position   INTEGER NOT NULL DEFAULT 0,
    updated_at      TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT uq_progress_student_lesson UNIQUE (student_id, lesson_id),
    CONSTRAINT chk_progress_percent_range CHECK (percent >= 0 AND percent <= 100)
);

CREATE INDEX idx_lesson_progress_student_id ON lesson_progress(student_id);
CREATE INDEX idx_lesson_progress_lesson_id ON lesson_progress(lesson_id);

-- ============================================================
-- 13. watch_sessions
-- ============================================================
CREATE TABLE watch_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    video_id        UUID NOT NULL REFERENCES video_assets(id) ON DELETE CASCADE,
    started_at      TIMESTAMP NOT NULL,
    ended_at        TIMESTAMP,
    max_position    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_watch_sessions_student_id ON watch_sessions(student_id);
CREATE INDEX idx_watch_sessions_video_id ON watch_sessions(video_id);

-- ============================================================
-- 14. analytics_snapshots
-- ============================================================
CREATE TABLE analytics_snapshots (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    metric_type     VARCHAR(100) NOT NULL,
    metric_value    DECIMAL(10,2) NOT NULL,
    period_start    TIMESTAMP NOT NULL,
    period_end      TIMESTAMP NOT NULL
);

CREATE INDEX idx_analytics_snapshots_course_id ON analytics_snapshots(course_id);
CREATE INDEX idx_analytics_snapshots_metric_type ON analytics_snapshots(metric_type);

-- ============================================================
-- 15. audit_logs
-- ============================================================
CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action          VARCHAR(100) NOT NULL,
    resource_type   VARCHAR(100) NOT NULL,
    resource_id     UUID NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_actor_id ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);

-- ============================================================
-- HẾT MIGRATION 001
-- Kiểm tra: chạy file này trên DB rỗng, expect không lỗi.
-- Rollback (nếu cần) nên viết ở file 001_init_schema_down.sql riêng.
-- ============================================================
