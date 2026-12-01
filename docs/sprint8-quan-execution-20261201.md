# Quân — thực hiện phân công chốt release ngày 01/12/2026

Refs #49 #47 #48 #46 #50 #51. Snapshot sau implementation đầu tiên, chưa phải kết luận Sprint 7/8 PASS.

## Quyết định và môi trường

- Người dùng đã chọn **Mac hiện tại của Quân làm máy demo chính; Quân vận hành; không có máy dự phòng**. Môi trường triển khai là Docker Compose. Việc dùng máy thứ hai trong bảng phân công trước được thay bằng quyết định này; không tự ghi đã kiểm máy dự phòng.
- Docker Desktop 4.60.1 / Engine 29.2.0 đang hoạt động, Linux/arm64, Engine thấy 8 CPU logic và 8.217.600.000 bytes RAM. Đây là capacity quan sát, không phải tài nguyên rảnh hoặc qualification NFR. Có các stack cũ đang chạy; không dừng/sửa chúng trong lượt này.
- Chọn **campaign #46 trên candidate mới sau merge và qualification lại**, để sáu run gắn đúng release. Trước khi có candidate, Tú tiếp tục xác minh host/collector. Nguồn lịch sử `b521e7f...` và smoke cũ giữ nguyên; chưa có SHA campaign mới được freeze.
- Role/grants, backup/recovery/RPO/RTO theo target do Tú/nhóm chốt ở #50; không tự đặt giá trị chưa được nhận. Private config/credentials không đưa vào repo hoặc nhóm.

## Implementation đã làm

Code commit `7dc24dfefd338e0b2b8345c56cd8a3e768c1a2bc`, từ main `7d67f35ebb909b28de36bac568e6e3e094ba7158`.

| Việc Quân | Kết quả hiện tại | Phần còn cần nhận |
| --- | --- | --- |
| Q01 | Chốt máy chính/người vận hành và kiểm Docker; giữ riêng project/DB test | Candidate demo và DB policy theo handoff #50/#51 |
| Q02 | Hiện thực phương án giữ hai GET trong SRS, theo đề xuất #173 và phân công người dùng giao | Peer contract/code của Tú/Linh; chưa tự Approve |
| Q03/Q04 | GET `/api/v1/lessons/{lessonId}` và GET `/api/v1/courses/{courseId}/progress` có router/service | CI và peer trước merge |
| Q05 | Local Backend 433/433, zero fail/skip; coverage dòng 95,76%, service/router mới 100% | CI Node22/Linux là nguồn riêng |
| Q06 | Canonical OpenAPI/SRS đồng bộ hai GET; kiểm 15 response kỹ thuật và 3 negative schema controls; 215 internal refs resolve | Không coi đây là audit toàn bộ OpenAPI meta-schema hoặc raw nghiệp vụ độc lập |
| Q07 | 19 profile / 18 operation; owner profile dùng student enrolled thật trong khóa instructor; aggregator cần 57 report | Host/resource/reset/coverage và benchmark chưa thực hiện |
| Q08 | Có code commit và hồ sơ để mở PR implementation; có review cụ thể #174/#175 ở các head đã nhận | #174 vẫn là thiết kế, chưa có pipeline implementation mới để nghiệm thu; candidate cuối chờ peer/CI/merge |
| Q09 | Chuẩn bị runner/tests và điểm nhận raw COV-04/11/12 | Chưa nhận fixture độc lập chạy được của Linh; NOT_RUN cho lượt này |
| Q10 | Harness và profile đã chuẩn bị, controls 7/7 | Chưa có Linux Node22/PG14 host được qualification/peer cho NFR-01; chưa có baseline P95 sản phẩm |
| Q11 | Sẵn sàng xử lý finding từ QA và số đo, giữ ngưỡng và evidence | Chờ raw/benchmark/finding thực tế; không tối ưu suy đoán |
| Q12 | Hồ sơ/code để peer đã có | Chờ toàn bộ gate và report; chưa chốt release/đóng Sprint |

## Hành vi hai GET

- Lesson: auth bắt buộc; query bị từ chối. Student chỉ đọc lesson của khóa published với enrollment active/completed và progress của chính mình. Owner instructor/admin đọc draft/published, progress null. Video chỉ có URL khi ready; không legacy URL hoặc quiz answers/questions/result.
- Progress: một object cho một học viên. Student không truyền studentId kể cả chính mình; owner/admin bắt buộc chỉ rõ một UUID target student enrolled active/completed trong đúng khóa. Foreign instructor bị chặn trước target lookup. Target account status không tự làm đổi cohort; caller vẫn active theo auth.
- Mọi query dữ liệu của từng GET dùng cùng client/snapshot `REPEATABLE READ READ ONLY`; không sync enrollment hoặc tạo activity/progress/watch/audit. Error và success có `Cache-Control: no-store`; lỗi server không lộ driver detail.
- Không đổi Frontend callers, migrations, grants, pool, grading hoặc workload #46. Global JSON parser/error policy giữ nguyên.

## Bằng chứng và giới hạn

[Hồ sơ local](evidence/sprint8-quan-read-api-20261201/README.md). Functional tests chạy Node24.19.0 trên macOS, PostgreSQL14.24 trong container test mới, 2CPU/1536MiB cho DB. Đây không phải envelope Node22/Linux hoặc benchmark NFR-01.

Tests chạy khi checkout còn là `7d67f35...` với file đang sửa. Hash các file thực chạy được đối chiếu khớp code commit `7dc24df...`; việc ghi commit không tạo lượt test mới. CI/checkout PR sau này phải dẫn riêng theo run/job/head/merge checkout thực tế, không gán local 433/95,76% thành số CI.

19 profile gồm đủ 13 operation SRS12.1 và 5 read operation UI bổ sung; progress có self/owner riêng. Watch/auth register/me, history/authoring và các mutation khác còn ngoài bộ đo. `fullNfr01Accepted=false` tiếp tục giữ tới khi peer coverage và environment phù hợp. 57 report là yêu cầu coverage, không phải số report đã chạy.

## Bàn giao cần thiết để tiếp tục

1. Tú peer code/tests/contract; gửi qualification #46 và phương án host NFR-01, không gửi credential/config công khai. Chỉ freeze SHA campaign sau khi candidate được merge/nhận và qualification nguồn mới đạt.
2. Linh giao fixture/delta raw COV-04/11/12 có hash/clock/ID/mapping/expected. Không thay bằng test kỹ thuật trong Backend hoặc chỉ phép tính/timestamp trong #175.
3. Tài cập nhật mapping #174 theo review và đưa pipeline implementation lên PR. Quân review delta, sau đó mới nghiệm thu pipeline/target execution. Không chờ Tài replay accepted24/11 để đóng QA Sprint7.
4. Khi các đầu vào đủ: Quân chạy phần biên, phép đo #49 theo nguồn sạch và kiểm lại phần ảnh hưởng sau sửa. Report cuối phải giữ từng nguồn/SHA/owner và các gate chưa đạt.
