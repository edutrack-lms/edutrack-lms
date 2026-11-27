# API-01 — phương án hai GET còn thiếu, 27/11/2026

Refs #49. **Đề xuất để peer chốt contract; chưa triển khai route, chưa sửa SRS/OpenAPI chính thức.** Nguồn: main `7d67f35ebb909b28de36bac568e6e3e094ba7158`, đã merge #172. [OpenAPI nháp](proposals/sprint8-api01.openapi.yaml), [phiếu kiểm tra đầu vào của Tú/Tài](sprint8-peer-intake-20261127.md).

## Quyết định đề xuất

**Khuyến nghị bổ sung đúng hai GET trong SRS**, giữ yêu cầu ban đầu và tái sử dụng công thức/quyền hiện có. Không đổi frontend trong bước đầu. Lựa chọn thay thế là cập nhật SRS để bỏ hai route và dẫn sang các API hiện hành, nhưng lựa chọn đó thay yêu cầu cần được nhóm nhận rõ; audit không tự cho phép xóa yêu cầu.

| Phương án | Kết quả | Tác động |
| --- | --- | --- |
| A — đề xuất | Thêm lesson read và đọc tiến độ một học viên, có kiểm quyền | Giữ 13 operation SRS, cần code/regression/OpenAPI và thêm profile NFR sau review |
| B — thay thế | Sửa yêu cầu, dùng course detail/MyCourses/Analytics thay hai GET | Ít code mới; phải xác nhận người dùng/chấm nghiệm thu chấp nhận đổi yêu cầu và khác biệt role/cohort |

Điểm cần peer chốt trong A: lesson cho enrolled student + owner/admin; progress là **một học viên**, student đọc chính mình, owner/admin bắt buộc chỉ rõ `studentId`. Danh sách học viên vẫn đi qua Analytics đã có, không dùng cùng endpoint để trả hai kiểu object/list tùy role.

## Dữ liệu và hành vi đang có

| Nguồn hiện hành | Điều phải tái sử dụng |
| --- | --- |
| [course.routes.js](../backend/routes/course.routes.js) | Guest đọc outline/metadata published; full content chỉ enrolled student hoặc course owner/admin |
| [course.service.js](../backend/services/course.service.js) | Lesson content, video chỉ từ asset ready, progress theo đúng student; không fallback legacy URL video |
| [course-summary.service.js](../backend/services/course-summary.service.js) | `requiredLessons`, `completedLessons`, percent và completed; không gọi syncEnrollment từ GET |
| [auth.middleware.js](../backend/middleware/auth.middleware.js) | Bearer được xác minh, tìm lại user active trong DB; role/identity không lấy từ query/body |
| [quiz.service.js](../backend/services/quiz.service.js) | Read lesson không thay quyền xem quiz/questions/results hoặc chính sách reveal đáp án |

`CourseDetail.tsx` hiện dùng `GET /courses/{courseId}` và chọn lesson từ modules; `StudentDashboard.tsx` dùng `GET /me/courses`; `InstructorDashboard.tsx` dùng `GET /courses/{courseId}/analytics`; QuizPlayer đọc quiz/attempt/result riêng. Không thấy caller frontend cho hai GET đề xuất trong source đã freeze. Đây là đối chiếu code, không phải lượt UI acceptance mới.

## GET /api/v1/lessons/{lessonId}

Request: Bearer bắt buộc, `lessonId` UUID, không query và không có requestBody trong contract. Bất kỳ query nào (`studentId`, `role`, `asOf`...) trả 400 INVALID_REQUEST; không lấy identity hoặc duration từ body. Global JSON parser/error policy của #172 vẫn áp dụng.

| Người gọi | Published course | Draft course | Progress trả về |
| --- | --- | --- | --- |
| Chưa đăng nhập / token sai / account inactive | 401 | 401 | Không payload bài học |
| Student, enrollment active/completed | 200 | 404 | Đúng user.id; chưa có row thì null |
| Student chưa enroll hoặc dropped | 403 | 404 | Không payload bài học |
| Instructor chủ course | 200 | 200 | null, không đọc tiến độ student mặc định |
| Instructor khác | 403 | 404 | Không payload bài học |
| Admin | 200 | 200 | null |

Lesson/course bị thiếu trả 404; draft course ẩn với mọi caller không phải owner/admin theo course detail hiện hành. Auth chạy trước kiểm UUID; sau auth UUID sai trả 400 INVALID_UUID. Permission được kiểm trước khi đọc content/video/progress. `Cache-Control: no-store` cho response có dữ liệu theo identity.

Response 200 có envelope ổn định, ví dụ student:

```json
{
  "courseId": "00000000-0000-4000-8000-000000000001",
  "lesson": {
    "id": "00000000-0000-4000-8000-000000000003",
    "moduleId": "00000000-0000-4000-8000-000000000002",
    "title": "Bài video",
    "type": "video",
    "orderIndex": 0,
    "required": true,
    "content": null,
    "videoAsset": {
      "id": "00000000-0000-4000-8000-000000000004",
      "lessonId": "00000000-0000-4000-8000-000000000003",
      "storageUrl": "https://media.example.test/lesson.mp4",
      "duration": 600,
      "status": "ready"
    },
    "videoStatus": "ready",
    "progress": {"percent": 92, "completed": true, "lastPosition": 60}
  }
}
```

- Video processing/failed/missing: vẫn 200 cho người đủ quyền; `videoAsset=null`, `videoStatus=processing/failed/null`. Không trả `contentUrl` cho video.
- Quiz lesson: có `quizId/quizStatus` (null khi chưa có quiz); videoAsset/videoStatus null. Không đưa questions, correct answers hoặc result vào response. Quiz draft có thể có metadata như course detail hiện hành; `GET /quizzes/{id}` tiếp tục kiểm quyền/published riêng.
- `progress` giữ dữ liệu đã lưu: percent cao nhất, completed sticky, lastPosition mới nhất có thể thấp hơn. Owner/admin nhận null; không có tham số để đọc student khác qua lesson read.
- GET không tạo watch session, không ghi last activity/progress/completion/audit hoặc sync enrollment.

## GET /api/v1/courses/{courseId}/progress

Request: Bearer bắt buộc, `courseId` UUID. Query whitelist chỉ `studentId`; nếu có phải một chuỗi UUID duy nhất, không rỗng/lặp/array. Không pagination/cohort query và không requestBody trong contract.

| Người gọi | Query | Điều kiện course/enrollment | Kết quả |
| --- | --- | --- | --- |
| Student | Không studentId | Course published, chính user.id có enrollment active/completed | 200 tiến độ của mình |
| Student | Có studentId, kể cả ID của mình | Query không được phép cho role này | 400 INVALID_REQUEST; không đọc target khác |
| Student | Không query, chưa enroll/dropped | Course published | 403 FORBIDDEN |
| Student | Không query, course draft | Không được đọc course draft | 404 NOT_FOUND |
| Instructor owner | studentId bắt buộc | Target là student có enrollment active/completed trong đúng course | 200 tiến độ target |
| Instructor khác | Bất kỳ query hợp lệ về cú pháp | Không là course owner | 403 trước khi tìm target student |
| Admin | studentId bắt buộc | Target là student có enrollment active/completed trong đúng course | 200 tiến độ target |
| Owner/admin | Thiếu studentId | Đã qua quyền course | 400 INVALID_REQUEST |
| Owner/admin | Target thiếu/ngoài course/dropped/không phải student | Không đủ điều kiện target | 404 NOT_FOUND, không phân biệt nguyên nhân |

Owner/admin được đọc course draft như basic Analytics hiện có. Không bổ sung filter active-account cho target làm đổi cohort theo risk; người **gọi** vẫn phải active theo auth. Target enrollment active/completed dùng cùng policy core; không sửa cohort của Analytics/risk.

Thứ tự kiểm: auth → UUID/query syntax → course tồn tại và quyền course → quy tắc chọn subject theo role → enrollment/target → summary. Với syntax sai vẫn trả 400 sau auth; instructor không sở hữu course, query hợp lệ nhưng thiếu subject vẫn nhận 403 trước lookup target. Response header `Cache-Control: no-store`.

```json
{
  "courseId": "00000000-0000-4000-8000-000000000001",
  "studentId": "00000000-0000-4000-8000-000000000005",
  "enrollmentStatus": "active",
  "courseProgress": {
    "requiredLessons": 4,
    "completedLessons": 3,
    "percent": 75,
    "completed": false
  }
}
```

Công thức giữ đúng summary hiện hành: mẫu số là toàn bộ lesson required của course; tử số là các row completed của student đó. Percent làm tròn hai chữ số thập phân. Không có lesson required: 0/0, percent=0, completed=false. Optional lessons không vào mẫu số. Không lấy percent=100 hoặc enrollmentStatus làm nguồn để tự suy completed; không sync/UPDATE enrollment trong GET.

## Mã lỗi chung và read-only

| HTTP/code | Ý nghĩa |
| --- | --- |
| 400 INVALID_UUID | UUID path hoặc studentId sai |
| 400 INVALID_REQUEST | Query không hỗ trợ/lặp/sai role hoặc owner/admin thiếu studentId |
| 401 AUTH_REQUIRED / INVALID_TOKEN / TOKEN_EXPIRED / AUTH_ACCOUNT_INACTIVE | Theo auth hiện hành |
| 403 FORBIDDEN | Sai course owner hoặc student không có enrollment hợp lệ |
| 404 NOT_FOUND | Thiếu lesson/course, draft bị ẩn theo ma trận quyền hoặc target student không đủ điều kiện |
| 500 INTERNAL_ERROR | Lỗi máy chủ; không đưa SQLSTATE/driver detail ra ngoài |

Error giữ `{code,message,requestId}` và `x-request-id`. Hai route thuộc core, không phụ thuộc advanced flag; tắt Analytics nâng cao không làm chúng trả 503. Global JSON parser có thể trả INVALID_JSON/413 trước auth nếu client gửi body sai hoặc quá lớn; hai route không khai báo requestBody.

Đề xuất mỗi read dùng một client, transaction `REPEATABLE READ READ ONLY` cho course/enrollment/content/progress cùng snapshot, release đúng client khi lỗi. Không thêm migration, grants, index, pool override hoặc lock ghi. Auth có thể dùng lookup user hiện hành trước transaction. Không tái dùng toàn bộ course detail để tải mọi lesson chỉ nhằm trả một lesson; tái sử dụng mapper/query semantics và batch dữ liệu cần thiết.

## Ma trận nghiệm thu cần thực thi sau khi code được review

Đây là **kế hoạch test**, chưa phải kết quả API. Cần route-level và DB test riêng; sau cùng UI smoke chỉ khi đổi caller hoặc finding liên quan.

| Nhóm | Ca cần kiểm |
| --- | --- |
| Auth/error order | Guest, invalid/expired token, suspended caller; path UUID sai sau auth; requestId header/body; driver 500 không lộ detail |
| Lesson authorization | Enrolled active/completed; unenrolled/dropped; owner/other/admin; published/draft; lesson/course thiếu; query spoof studentId/role/asOf |
| Lesson projection | Ready/processing/failed/no asset; quiz/no quiz/draft quiz; không legacy video URL, questions/isCorrect/awardedPoints; progress student vs owner/admin/null |
| Progress subject | Student self; cấm studentId kể cả chính mình; owner/admin target bắt buộc; instructor khác bị chặn trước target; target foreign/dropped/nonstudent/missing |
| Query safety | UUID empty/junk/repeated, unknown pagination/asOf/role; parameters qua bind SQL, không ghép query vào SQL |
| Summary consistency | Required/optional; zero required; raw quiz chưa pass nhưng display 60 không completed; sticky video; lastPosition giảm; đối chiếu course detail/MyCourses/basic Analytics cùng fixture |
| Isolation/read-only | Snapshot cùng client; rollback/release trên lỗi; full inventory 16 bảng trước/sau GET không đổi; không tạo activity/watch/progress/audit/snapshot hoặc syncEnrollment |
| Core compatibility | Advanced flag off vẫn đọc hai core GET; route mount không làm guest Catalog/course metadata bị auth; POST progress/watch/quiz vẫn cùng behavior |

Không chạy lại official AB/C/D, 41 UI groups hoặc restore cũ chỉ để đổi ngày. Evidence mới phải có SHA code implementation, DB/test identity, expected/actual và raw hashes riêng.

## Tác động tài liệu, UI và phép đo

- Sau nhóm chốt A và implementation được review: thêm hai operation/schema vào OpenAPI chính thức; thay hai nhãn thiếu trong SRS; cập nhật API-01 status bằng link PR/evidence mới, giữ audit 25/11 là snapshot lịch sử.
- Frontend tiếp tục course detail/MyCourses/Analytics; không chuyển caller trước khi route mới được tích hợp. Nếu chuyển sau này, phải kiểm video/resume, quiz reveal, progress và quyền owner/student theo phần thay đổi.
- NFR-01: hiện có **16 profile / 16 operation**, hai GET thiếu chưa đo. Đề xuất thêm `lesson_read_student`, `course_progress_self`, `course_progress_owner`: **19 profile / 18 operation**, 57 report nếu vẫn 3 replica. `course_progress_owner` phải dùng student thật enrolled trong course của instructor; không dùng row instructor/student không cùng course từ matrix cũ.
- Chưa sửa harness/aggregator hiện có (vẫn 48 report), seed/fingerprint/clock hoặc phép đo. Khi có implementation, cần PR riêng cập nhật profile/materializer/shape validators/coverage và dataset fingerprint nếu fixtures thay đổi; đo nguồn release mới, không mix report khác SHA. Chưa có target được qualification hoặc kết quả P95.
- Các API ngoài bộ profile chọn vẫn cần chốt coverage trước kết luận NFR-01 toàn hệ thống. Đề xuất hai GET không tự chứng nhận coverage của mọi CRUD/watch/auth.
- #46 giữ riêng nguồn `b521e7f676bf465a30ca0bcf47df2c0992fd1701` đã được Quân gửi nhóm, workload và 3 cặp 100/1.000 VU không đổi. Merge docs đề xuất hoặc #172 không đổi nguồn campaign đó.

## Trình tự để triển khai

1. Nhóm peer quyết định A/B và ký rõ subject/role/status/response ở trên; merge PR tài liệu chỉ ghi phương án đề xuất, chưa tự đóng API-01.
2. Nếu nhận A: implementation/service/router + test ma trận + canonical OpenAPI/SRS trong PR riêng; thành viên khác Approve trước merge.
3. Cập nhật bộ đo, qualification host, baseline mới và đo từng profile; tối ưu sau số đo và ghi hai SHA trước/sau. Giữ #49 mở tới khi đủ scope/metrics/evidence.
