# ERD — EduTrack LMS (Topic 16)
**Tác giả:** M3 — Phạm Văn Tú | **Sprint:** 1 | **Chuẩn hóa:** 3NF | **Naming:** snake_case (DB layer)

> Đồng bộ với `openapi-spec.yaml` của M2 (camelCase ở tầng API, snake_case ở tầng DB, map qua ORM naming strategy).

---

## 1. Danh sách 15 Entity & Thuộc tính

### 1.1 `users`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(255) | NOT NULL |
| email | VARCHAR(255) | UNIQUE, NOT NULL |
| password_hash | VARCHAR(255) | NOT NULL (bcrypt cost ≥10) |
| role | ENUM('student','instructor','admin') | NOT NULL |
| status | ENUM('active','suspended') | NOT NULL, DEFAULT 'active' |
| created_at | TIMESTAMP | NOT NULL, DEFAULT now() |

### 1.2 `courses`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| instructor_id | UUID | FK → users.id, NOT NULL |
| title | VARCHAR(255) | NOT NULL |
| description | TEXT | |
| category | VARCHAR(100) | |
| status | ENUM('draft','published') | NOT NULL, DEFAULT 'draft' |
| created_at | TIMESTAMP | NOT NULL, DEFAULT now() |

### 1.3 `modules`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| course_id | UUID | FK → courses.id, NOT NULL |
| title | VARCHAR(255) | NOT NULL |
| order_index | INTEGER | NOT NULL |

### 1.4 `lessons`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| module_id | UUID | FK → modules.id, NOT NULL |
| title | VARCHAR(255) | NOT NULL |
| type | ENUM('video','quiz') | NOT NULL |
| order_index | INTEGER | NOT NULL |
| required | BOOLEAN | NOT NULL, DEFAULT true |

### 1.5 `video_assets`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| lesson_id | UUID | FK → lessons.id, UNIQUE, NOT NULL (quan hệ 1-1) |
| storage_url | VARCHAR(500) | NOT NULL |
| duration | INTEGER | NOT NULL (giây) |
| status | ENUM('processing','ready','failed') | NOT NULL |

### 1.6 `enrollments`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| student_id | UUID | FK → users.id, NOT NULL |
| course_id | UUID | FK → courses.id, NOT NULL |
| status | ENUM('active','completed','dropped') | NOT NULL |
| enrolled_at | TIMESTAMP | NOT NULL |
| completed_at | TIMESTAMP | NULL |
| | | **UNIQUE(student_id, course_id)** — chống đăng ký trùng |

### 1.7 `quizzes`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| lesson_id | UUID | FK → lessons.id, UNIQUE, NOT NULL (quan hệ 1-1) |
| title | VARCHAR(255) | NOT NULL |
| max_attempts | INTEGER | NOT NULL, DEFAULT 1 |
| status | ENUM('draft','published') | NOT NULL |

### 1.8 `questions`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| quiz_id | UUID | FK → quizzes.id, NOT NULL |
| text | TEXT | NOT NULL |
| points | INTEGER | NOT NULL |
| order_index | INTEGER | NOT NULL |

### 1.9 `options`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| question_id | UUID | FK → questions.id, NOT NULL |
| text | VARCHAR(500) | NOT NULL |
| is_correct | BOOLEAN | NOT NULL, DEFAULT false |

### 1.10 `submissions` (quiz attempts)
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| quiz_id | UUID | FK → quizzes.id, NOT NULL |
| student_id | UUID | FK → users.id, NOT NULL |
| attempt_no | INTEGER | NOT NULL |
| status | ENUM('in_progress','submitted') | NOT NULL |
| score | DECIMAL(5,2) | NULL |
| submitted_at | TIMESTAMP | NULL |
| | | **UNIQUE(quiz_id, student_id, attempt_no)** |

### 1.11 `answers`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| submission_id | UUID | FK → submissions.id, NOT NULL |
| question_id | UUID | FK → questions.id, NOT NULL |
| selected_option_id | UUID | FK → options.id, NULL |
| awarded_points | DECIMAL(5,2) | NOT NULL, DEFAULT 0 |
| | | **UNIQUE(submission_id, question_id)** |

### 1.12 `lesson_progress`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| student_id | UUID | FK → users.id, NOT NULL |
| lesson_id | UUID | FK → lessons.id, NOT NULL |
| percent | DECIMAL(5,2) | NOT NULL, DEFAULT 0 |
| completed | BOOLEAN | NOT NULL, DEFAULT false |
| last_position | INTEGER | NOT NULL, DEFAULT 0 |
| updated_at | TIMESTAMP | NOT NULL |
| | | **UNIQUE(student_id, lesson_id)** — chống trùng tiến độ (SRS 8.2) |

### 1.13 `watch_sessions`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| student_id | UUID | FK → users.id, NOT NULL |
| video_id | UUID | FK → video_assets.id, NOT NULL |
| started_at | TIMESTAMP | NOT NULL |
| ended_at | TIMESTAMP | NULL |
| max_position | INTEGER | NOT NULL, DEFAULT 0 |

### 1.14 `analytics_snapshots`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| course_id | UUID | FK → courses.id, NOT NULL |
| metric_type | VARCHAR(100) | NOT NULL |
| metric_value | DECIMAL(10,2) | NOT NULL |
| period_start | TIMESTAMP | NOT NULL |
| period_end | TIMESTAMP | NOT NULL |

### 1.15 `audit_logs`
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | UUID | PK |
| actor_id | UUID | FK → users.id, NOT NULL |
| action | VARCHAR(100) | NOT NULL |
| resource_type | VARCHAR(100) | NOT NULL |
| resource_id | UUID | NOT NULL |
| created_at | TIMESTAMP | NOT NULL, DEFAULT now() |

---

## 2. Giải thích lựa chọn chuẩn hóa 3NF

- **Tách `video_assets` và `quizzes` ra khỏi `lessons`**: nếu gộp chung, các cột như `storage_url`/`duration` (chỉ có nghĩa khi `type='video'`) hoặc `max_attempts` (chỉ có nghĩa khi `type='quiz'`) sẽ luôn NULL ở nhánh còn lại — đây là phụ thuộc không đầy đủ vào toàn bộ khóa, vi phạm 2NF/3NF. Tách bảng giúp mỗi cột phụ thuộc hoàn toàn vào khóa chính của đúng bảng chứa nó.
- **Tách `options` khỏi `questions`**: một câu hỏi có nhiều lựa chọn — nếu nhét vào `questions` sẽ tạo nhóm lặp (repeating group), vi phạm 1NF.
- **`answers` tham chiếu `selected_option_id`, không lưu lại text đáp án**: tránh dữ liệu suy diễn được từ bảng khác (transitive dependency qua `options.text`).
- **`role` là ENUM trong `users`** thay vì tách bảng `roles` riêng: vì SRS xác định RBAC đơn giản (mỗi User đúng 1 role cố định trong 3 giá trị) — tách bảng sẽ over-engineer cho MVP, không vi phạm chuẩn hóa vì `role` phụ thuộc hàm trực tiếp và đầy đủ vào `users.id`.
- **`password_hash`** không bao giờ lưu plaintext — kiểm tra sẽ nằm trong Sprint 2 (`DB-AUTH-01`).

---

## 3. Sơ đồ quan hệ (Mermaid ERD)

```mermaid
erDiagram
    users ||--o{ courses : "instructor_id"
    users ||--o{ enrollments : "student_id"
    users ||--o{ submissions : "student_id"
    users ||--o{ lesson_progress : "student_id"
    users ||--o{ watch_sessions : "student_id"
    users ||--o{ audit_logs : "actor_id"

    courses ||--o{ modules : "course_id"
    courses ||--o{ enrollments : "course_id"
    courses ||--o{ analytics_snapshots : "course_id"

    modules ||--o{ lessons : "module_id"

    lessons ||--o| video_assets : "lesson_id"
    lessons ||--o| quizzes : "lesson_id"
    lessons ||--o{ lesson_progress : "lesson_id"

    video_assets ||--o{ watch_sessions : "video_id"

    quizzes ||--o{ questions : "quiz_id"
    quizzes ||--o{ submissions : "quiz_id"

    questions ||--o{ options : "question_id"
    questions ||--o{ answers : "question_id"

    submissions ||--o{ answers : "submission_id"
    options ||--o{ answers : "selected_option_id"
```

---

## 4. Checklist Sprint 1 — DB-SETUP-01

- [x] ERD thiết kế đầy đủ 15 entity, chuẩn hóa 3NF
- [x] Setup PostgreSQL (Docker, image `postgres:14`)
- [x] Chọn migration tool: SQL thuần (`.sql` file), version theo số thứ tự `NNN_ten_migration.sql` — đơn giản, không phụ thuộc framework, mọi ORM (Prisma/TypeORM/Sequelize) đều đọc trực tiếp được nếu cần
- [x] Viết migration script khởi tạo (`001_init_schema.sql`) — 15 bảng, đầy đủ FK, UNIQUE, CHECK constraint
- [x] Commit file vào `/migrations/001_init_schema.sql` và ERD vào `/docs/ERD_Topic16.md`
- [ ] Tạo PR "Initial migrations", xin review từ 1 thành viên khác — **đang chờ leader approve PR hiện tại**

**Vị trí file chính thức trong repo:**
- Migration: `/migrations/001_init_schema.sql`
- ERD + tài liệu: `/docs/ERD_Topic16.md`
