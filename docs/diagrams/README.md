# Bộ sơ đồ UML — EduTrack LMS

Bộ thiết kế phục vụ báo cáo môn Công nghệ phần mềm, do Quân phụ trách. Nội dung được đối chiếu với mã nguồn tại **`7a0547a80015e29e88ba60edba7c86dd97e0cf7c`**, ngày **02/12/2026**, và schema sau migrations **001–006**. Đây là mô hình mô tả chức năng đã triển khai tại revision này; không xác nhận mọi chức năng dự kiến trong SRS hay mọi tiêu chí nghiệm thu Sprint 7/8 đã hoàn thành.

## 1. Mở và sử dụng

- Đọc [đặc tả 25 use case chi tiết](use-cases.md) để hiểu actor, điều kiện, luồng chính, ngoại lệ và API.
- Đọc [giải thích mô hình và quy tắc nghiệp vụ](design-notes.md) để phân biệt tiến độ, Watch Time, chấm điểm, quyền, Snapshot và Audit.
- Đọc [bảng truy vết tới source](traceability.md); [source-map.json](source-map.json) lưu revision, line và SHA-256 của các tệp đối chiếu.
- Mở SVG để phóng to và chèn vào báo cáo; dùng PNG khi công cụ soạn thảo không hỗ trợ SVG. Sửa sơ đồ tại `source/*.puml`, rồi render lại cả hai định dạng.

## 2. Danh mục 11 sơ đồ

| Số | Nội dung | Nguồn sửa được | SVG | PNG |
| --- | --- | --- | --- | --- |
| 01 | Use Case tổng quan, ba vai trò | [PlantUML](source/01-use-case-overview.puml) | [SVG](svg/01-use-case-overview.svg) | [PNG](png/01-use-case-overview.png) |
| 02 | Use Case học viên: học, tiến độ, Watch Time, quiz | [PlantUML](source/02-use-case-student.puml) | [SVG](svg/02-use-case-student.svg) | [PNG](png/02-use-case-student.png) |
| 03 | Use Case giảng viên và quản trị viên | [PlantUML](source/03-use-case-authoring.puml) | [SVG](svg/03-use-case-authoring.svg) | [PNG](png/03-use-case-authoring.png) |
| 04 | Class: nội dung, ghi danh, tiến độ | [PlantUML](source/04-class-content-progress.puml) | [SVG](svg/04-class-content-progress.svg) | [PNG](png/04-class-content-progress.png) |
| 05 | Class: quiz, câu hỏi, lựa chọn, bài làm | [PlantUML](source/05-class-assessment.puml) | [SVG](svg/05-class-assessment.svg) | [PNG](png/05-class-assessment.png) |
| 06 | Class: Watch Session, Snapshot, Audit, Risk DTO | [PlantUML](source/06-class-analytics-audit.puml) | [SVG](svg/06-class-analytics-audit.svg) | [PNG](png/06-class-analytics-audit.png) |
| 07 | Class ở mức thiết kế: trách nhiệm và phụ thuộc module | [PlantUML](source/07-class-service-modules.puml) | [SVG](svg/07-class-service-modules.svg) | [PNG](png/07-class-service-modules.png) |
| 08 | Sequence: mở video → resume → lưu tiến độ | [PlantUML](source/08-sequence-video-progress.puml) | [SVG](svg/08-sequence-video-progress.svg) | [PNG](png/08-sequence-video-progress.png) |
| 09 | Sequence: Watch Time và retry riêng | [PlantUML](source/09-sequence-watch-time.puml) | [SVG](svg/09-sequence-watch-time.svg) | [PNG](png/09-sequence-watch-time.png) |
| 10 | Sequence: bắt đầu lượt → nộp quiz → chấm điểm | [PlantUML](source/10-sequence-quiz-submit.puml) | [SVG](svg/10-sequence-quiz-submit.svg) | [PNG](png/10-sequence-quiz-submit.png) |
| 11 | Sequence: gửi lại bài, concurrent request và rollback | [PlantUML](source/11-sequence-quiz-retry-errors.puml) | [SVG](svg/11-sequence-quiz-retry-errors.svg) | [PNG](png/11-sequence-quiz-retry-errors.png) |

Ba hình Class 04–06 cùng biểu diễn **16 thực thể lưu trữ**, không phải ba mô hình dữ liệu riêng. `User`, `Lesson`, `Course`, `VideoAsset` xuất hiện lại ở hình khác dưới stereotype `reference` chỉ để nối quan hệ. Hình 07 bổ sung hành vi xử lý của các module; không tăng số bảng.

## 3. Cách đọc ký hiệu

| Ký hiệu | Ý nghĩa trong bộ tài liệu |
| --- | --- |
| Actor Student / Instructor / Admin | Vai trò tương tác; chưa đăng nhập vẫn có thể là người học tương lai ở luồng public. Không phải ba lớp kế thừa hay ba bảng người dùng. |
| `<<include>>` | Hành vi được gọi bắt buộc trong mục tiêu use case đã nêu. ST-10 chỉ là **nộp mới**; gửi lại bài submitted đi theo hình 11, không chấm lần nữa. AU-02 là **chuyển trạng thái thực tế**, không gồm PATCH giữ nguyên status. |
| `<<extend>>` | Hành vi chỉ xuất hiện khi điều kiện bảo vệ đúng; ST-14 xem đáp án cần đủ điều kiện reveal. |
| `<<entity: ...>>` | Lớp nghiệp vụ ánh xạ bảng SQL. Tên thuộc tính camelCase giúp đọc; tên cột thật dùng snake_case trong migration. FK được biểu diễn bằng association thay vì lặp mọi `...Id` trong từng hộp. |
| `1`, `0..1`, `0..*` | Bội số tối thiểu/tối đa. Quan hệ tùy chọn vẫn có thể chưa được tạo ở draft. |
| Hình thoi đặc | Quan hệ sở hữu vòng đời của dữ liệu con; thao tác xóa vẫn chịu các guard nghiệp vụ và FK cụ thể. |
| `<<derived DTO>>` | Kết quả tính khi đọc; không có bảng tương ứng. |
| `<<module>>` | Nhóm hàm CommonJS hoặc factory đang tồn tại. Các dấu `+` là hàm public/export được biểu diễn ở mức thiết kế, không khẳng định có class JavaScript/ORM. |
| `alt` / `opt` / `loop` / `ref` | Nhánh loại trừ / tùy điều kiện / lặp / tham chiếu tương tác đã tóm tắt. Số message cho biết thứ tự trong chính hình đó. |
| `BEGIN` / `COMMIT` / `ROLLBACK` | Ranh giới transaction thật; xác thực HTTP và log best effort được vẽ riêng khi nằm ngoài transaction. |

Các đối tượng DTO như `CourseProgressSummary`, `RiskStudentRow` không được tính vào 16 bảng. Kiểu `Timestamp` là `timestamp without time zone`; `Timestamptz` là `timestamp with time zone`. `[0..1]` trên thuộc tính biểu diễn khả năng null. Chi tiết `VARCHAR`, default, index và FK vẫn xem migration/ERD.

## 4. Đưa vào báo cáo

Đề xuất bố cục để giữ được độ đọc:

1. **Phân tích chức năng:** hình 01, sau đó hình 02–03; dẫn tới các đặc tả ST/AU tương ứng trong [use-cases.md](use-cases.md).
2. **Thiết kế lớp:** hình 04–06 theo từng nhóm, giữ chú thích khóa/constraint. Hình 07 trình bày cách service phối hợp thực hiện nghiệp vụ.
3. **Thiết kế tương tác:** hình 08 và 10 là hai luồng SRS §11 yêu cầu. Hình 09 và 11 là phần chi tiết bổ sung cho Watch Time, retry và tính nguyên tử.
4. **Thiết kế dữ liệu:** giữ [ERD hiện có](../ERD_Topic16.md) và [ảnh ERD](../erd_diagram.drawio.png), đối chiếu migrations 001–006. ERD có thể mang thời điểm lịch sử khác; không dùng riêng ảnh ERD để suy ra toàn bộ schema hiện tại.

Chèn **từng hình**, giữ tỷ lệ gốc. Hình sequence nên dùng trang ngang hoặc khổ lớn/phụ lục nếu chữ bị nhỏ. Không ép cả 11 hình vào một trang. SVG là bản vector ưu tiên; PNG render ở 160 DPI là phương án tương thích. Một số chức năng ở sơ đồ có API nhưng không có màn hình chuyên biệt; phần use case mô tả khả năng của hệ thống, không hứa đã có đầy đủ UI cho mọi endpoint.

Mẫu chú thích:

> Hình X. Luồng nộp quiz và chấm điểm tự động của EduTrack LMS. Nguồn: mã nguồn dự án tại revision `7a0547a`, schema migrations 001–006; mô hình hóa ngày 02/12/2026.

Tại SRS, `QuizAttempt` tương ứng `Submission`, `Progress` tương ứng `LessonProgress`; tiến độ khóa là DTO suy ra. Không tạo thêm hai bảng theo tên trong SRS.

## 5. Render lại hoàn toàn local

Cần Python 3, Java, Graphviz (`dot`) và PlantUML **1.2025.10**. Tải JAR từ [release chính thức 1.2025.10](https://github.com/plantuml/plantuml/releases/tag/v1.2025.10); lưu ngoài repository. Không phải upload source lên dịch vụ render.

Chạy tại root repository, thay đường dẫn JAR bằng vị trí thực tế trên máy:

```sh
python3 docs/diagrams/render.py --jar /absolute/path/plantuml-1.2025.10.jar
python3 docs/diagrams/render.py --verify-only
```

Lệnh đầu kiểm SHA-256 của source đã đối chiếu, kiểm syntax 11 hình, render SVG/PNG và tạo [verification.json](verification.json). Lệnh thứ hai kiểm lại source, artifact và liên kết local mà không cần Java/Graphviz. Kết quả render có thể khác byte khi đổi font/JDK/Graphviz; nếu đổi môi trường, chạy render lại và review hình trước khi nhận bộ artifact mới. `verification.json` lưu hash của bản artifact đang bàn giao, không giả định các máy đều tạo PNG giống byte.

Nếu source sản phẩm thay đổi, không chỉ sửa hash để vượt kiểm: cần đối chiếu hành vi mới, cập nhật hình/đặc tả/truy vết, rồi ghi revision mới. `source-map.json` là mốc của bộ thiết kế, không phải lịch sử commit thay thế cho Git.

Tài liệu cú pháp chính thức: [Use Case](https://plantuml.com/use-case-diagram), [Class](https://plantuml.com/class-diagram), [Sequence](https://plantuml.com/sequence-diagram), [CLI](https://plantuml.com/command-line).

## 6. Phạm vi kiểm tra của gói tài liệu

- Đối chiếu router → middleware → service → transaction → SQL và frontend của hai luồng chính.
- Kiểm đủ 16 entity của schema, ba vai trò, 25 use case chi tiết và 11 hình.
- Kiểm syntax/render, hash source, file SVG/PNG, liên kết local; kiểm hình trực quan trước bàn giao.
- Không chạy migration, seed, test ghi dữ liệu, campaign tải hay thao tác Neon cho công việc tài liệu này. Kết quả kiểm tài liệu không thay thế evidence nghiệm thu API/DB/UI hoặc NFR đã có.

Không thêm `Closes` cho issue sản phẩm: bộ sơ đồ chỉ bổ sung thiết kế và tài liệu báo cáo.
