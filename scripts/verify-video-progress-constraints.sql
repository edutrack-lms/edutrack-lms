BEGIN;

DO $$
DECLARE
  v_instructor uuid;
  v_student    uuid;
  v_course     uuid;
  v_module     uuid;
  v_lesson     uuid;
BEGIN
  INSERT INTO users (name, email, password_hash, role) VALUES ('Chk Instructor', 'chk-i-' || gen_random_uuid() || '@example.test', 'x', 'instructor') RETURNING id INTO v_instructor;
  INSERT INTO users (name, email, password_hash, role) VALUES ('Chk Student', 'chk-s-' || gen_random_uuid() || '@example.test', 'x', 'student') RETURNING id INTO v_student;
  INSERT INTO courses (instructor_id, title) VALUES (v_instructor, 'Chk course') RETURNING id INTO v_course;
  INSERT INTO modules (course_id, title, order_index) VALUES (v_course, 'Chk module', 0) RETURNING id INTO v_module;
  INSERT INTO lessons (module_id, title, type, order_index) VALUES (v_module, 'Chk lesson', 'video', 0) RETURNING id INTO v_lesson;

  -- ===== video_assets.duration =====
  BEGIN
    INSERT INTO video_assets (lesson_id, storage_url, duration) VALUES (v_lesson, 'https://example.test/v.mp4', 0);
    RAISE EXCEPTION 'FAIL: duration = 0 được chấp nhận';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS: duration = 0 bị từ chối'; END;

  BEGIN
    INSERT INTO video_assets (lesson_id, storage_url, duration) VALUES (v_lesson, 'https://example.test/v.mp4', -5);
    RAISE EXCEPTION 'FAIL: duration = -5 được chấp nhận';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS: duration = -5 bị từ chối'; END;

  INSERT INTO video_assets (lesson_id, storage_url, duration) VALUES (v_lesson, 'https://example.test/v.mp4', 600);
  RAISE NOTICE 'PASS: duration = 600 được chấp nhận';

  -- ===== lesson_progress =====
  INSERT INTO lesson_progress (student_id, lesson_id, percent, completed, last_position) VALUES (v_student, v_lesson, 50, false, 300);
  RAISE NOTICE 'PASS: percent = 50, completed = false được chấp nhận';

  BEGIN
    UPDATE lesson_progress SET completed = true WHERE student_id = v_student AND lesson_id = v_lesson;
    RAISE EXCEPTION 'FAIL: completed = true với percent = 50 được chấp nhận';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS: completed = true với percent = 50 bị từ chối'; END;

  BEGIN
    UPDATE lesson_progress SET completed = true, percent = 89.99 WHERE student_id = v_student AND lesson_id = v_lesson;
    RAISE EXCEPTION 'FAIL: completed = true với percent = 89.99 được chấp nhận';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS: completed = true với percent = 89.99 bị từ chối'; END;

  UPDATE lesson_progress SET completed = true, percent = 90 WHERE student_id = v_student AND lesson_id = v_lesson;
  RAISE NOTICE 'PASS: completed = true với percent = 90 (biên) được chấp nhận';

  UPDATE lesson_progress SET percent = 100 WHERE student_id = v_student AND lesson_id = v_lesson;
  RAISE NOTICE 'PASS: completed = true với percent = 100 được chấp nhận';

  -- CÁC CASE MỚI QUÂN YÊU CẦU
  UPDATE lesson_progress SET completed = false, percent = 90 WHERE student_id = v_student AND lesson_id = v_lesson;
  RAISE NOTICE 'PASS: percent = 90, completed = false được chấp nhận';

  UPDATE lesson_progress SET completed = true, percent = 92, last_position = 60 WHERE student_id = v_student AND lesson_id = v_lesson;
  RAISE NOTICE 'PASS: percent = 92, completed = true, last_position = 60 được chấp nhận';
END
$$;

ROLLBACK;