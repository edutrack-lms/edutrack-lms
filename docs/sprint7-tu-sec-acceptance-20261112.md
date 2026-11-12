# Tú — report SEC-01–08 sau merge PR #157

Refs #45 #46 #47 #50. Ngày 12/11/2026; Codex hỗ trợ Tú tổng hợp bằng chứng, chưa gửi nhận xét hoặc đóng issue. Đây là bản gửi Quân peer review, không phải quyết định nghiệm thu cuối.

## Revision và bằng chứng được sử dụng

- PR [#157](https://github.com/edutrack-lms/edutrack-lms/pull/157) đã merge lúc `2026-11-12T16:06:56Z`; main merge commit `59a203cc1a3a6df8747b2493b6a577bf0540bd15`, head Tú `536251cbad597f15a639fd0e2f3168964dbb933f`.
- **A — HTTP delta cũ:** [126 probes](evidence/sprint7-tu-pr157-review-20261112/api-probes.json), Backend `0304f480429265034afaf2c07895f4eab33717dd`, runner snapshot `298620c1568baa685b02550ac8a794923be7d363`. Manifest đã đối chiếu 50 file; inventory 16 bảng trước/sau GET khớp. [Map record](evidence/sprint7-tu-ci-sync-20261112/sec-probe-map.json): 24 JWT + 43 role/access + 59 validation = 126; 9 isolation nằm trong 43, không cộng thêm. Giữ nguyên nguồn này, không đổi thành main mới.
- **B — local tích hợp trước commit:** [verification](evidence/sprint7-tu-ci-sync-20261112/verification.json) ghi HEAD `1a1b8b6` + prepared main `d5af764`, working tree chưa commit lúc chạy. Giữ nguyên timestamp, SHA và label lịch sử.
- **C — CI độc lập:** [run 43176683904, attempt 1](https://github.com/edutrack-lms/edutrack-lms/actions/runs/43176683904), event head `536251c`; **checkout thực trong cả hai job là PR merge candidate `c60ae714b8c5bd330ae859b68a14814c2f1aa3c3`**. `c60ae71`, head `536251c` và main `59a203c` có cùng Git tree `674375932a867e18aae9086539f59075fe641a2c`. Đây là chứng cứ cùng nội dung, không phải lượt chạy mới trên merge commit main.
- **D — CORS local cũ:** [cors.json](evidence/sprint7-tu-resume-20261111/cors.json), Backend `0304f48`; hai OPTIONS/header checks. Trường `browserReadable` là suy ra từ header, không có lượt browser negative-origin fetch trong file này.

[Verification bổ sung](evidence/sprint7-tu-sec-acceptance-20261112/verification.json) lưu nguồn, hash, snapshot trạng thái CI và phạm vi kiểm. Không sửa raw report A/B/D.

## Kết quả CI đã xác minh

| Phạm vi | Actual | Nguồn C |
| --- | --- | --- |
| Backend | 345/345; 0 fail, 0 skip; line coverage 94.53% | [test-and-build](https://github.com/edutrack-lms/edutrack-lms/actions/runs/43176683904/job/131042508374) |
| Frontend | 76/76; lint và build thành công | Cùng job trên |
| Migration / install | Migration test DB chạy thành công; Chromium thành công lần 1/3 trên Ubuntu 24.04.5 | [sprint4-api-tests](https://github.com/edutrack-lms/edutrack-lms/actions/runs/43176683904/job/131042508823) |
| Progress/video/player/quiz E2E | 115 passed | Cùng job API tests |
| Official S6 API/DB/Snapshot/UI | 6 passed; bước build và verification đều success | Cùng job API tests; không thay expected độc lập S7 |

Hai job đều completed/success; migration/E2E/official thực sự chạy, không skip. [Trích log có timestamp](evidence/sprint7-tu-sec-acceptance-20261112/ci-log-excerpts.txt). Đây là tái sử dụng kết quả đã chạy, không mở một lượt test mới chỉ để lập report.

## SEC-01–08: expected, actual và giới hạn

PASS trong bảng chỉ áp dụng cho phạm vi được nêu. PENDING là phần chưa có bằng chứng/nghiệm thu, không được tự suy từ các ca khác. Không ghi nhận FAIL sản phẩm mới qua đợt tổng hợp này.

| SEC / phạm vi | Expected | Actual / bằng chứng | Nguồn SHA | Trạng thái và giới hạn |
| --- | --- | --- | --- | --- |
| **SEC-01 JWT** — bốn GET Analytics/Risk, flag on/off | Guest, token hỏng/hết hạn →401; token hợp lệ đi tiếp RBAC | A: 24 ca JWT đều401; C: token/auth regression đạt | A `0304f48`/`298620c`; C checkout `c60ae71` | **PASS** HTTP authentication và token suite đã kiểm. Cấu hình/credential trên target triển khai: **PENDING** |
| **SEC-02 RBAC** — student, owner, foreign instructor, admin | Owner/admin200 khi bật; student/foreign403; owner/admin503 khi tắt, sau auth/ownership | A: 43 role/access records gồm basic API và 9 lần luân phiên course; flag-off không che401/403; C: Analytics/Risk targeted suites đạt | A `0304f48`/`298620c`; C `c60ae71` | **PASS** role/ownership/flag precedence trên fixture. Không lấy việc ẩn nút UI làm bằng chứng quyền |
| **SEC-03 object-level** — submission/progress A/B và sequential access | Student B không đọc/nộp bài A hoặc ghi progress lesson chưa enroll; dữ liệu response phải thuộc đúng course/cohort | C: E2E quiz `SEC-01/02` kiểm read/submit chéo student403; progress chéo course403 và không ghi DB. A: `TU-GET-118..126` kiểm status, safe DTO và no-store khi đổi actor/course | C `c60ae71`; A `0304f48`/`298620c` | **PASS** access denial và các assertion nêu trên. **PENDING** advanced response-body isolation: 9 probes chưa assert `body.courseId` hoặc learner membership, chưa chứng minh không trộn nội dung giữa course/user |
| **SEC-04 instructor ownership** — GET mới và mutation course hiện hữu | Instructor khác không được đọc/mutate course; denied không đổi dữ liệu/sinh audit giả | A: foreign instructor403. C: course routes, Analytics foundation và official audit suites kiểm quyền/no-op/denied; A inventory 16 bảng trước/sau GET khớp | A `0304f48`/`298620c`; C `c60ae71` | **PASS** trên các route đã kiểm. Không nhận capability hoặc route ngoài contract đã được hỗ trợ |
| **SEC-05 password/secrets** — password service, DTO, lỗi và probe CLI | Bcrypt cost≥10; xác thực đúng/sai password; DTO không lộ đáp án/hash/token/stack; CLI không lộ private input | C: password/auth tests đạt; A: safe DTO qua126 records; C: negative tests đệ quy `isCorrect`/`is_correct`, cả false/null trong object/array; chuỗi văn bản hợp lệ không bị chặn nhầm; CLI/provenance failure tests đạt | A `0304f48`/`298620c`; C `c60ae71` | **PASS** trong phạm vi test và output đã rà. Không phải audit mọi log/history/production; key blacklist không chứng minh mọi secret ẩn dưới key hoặc text khác |
| **SEC-06 validation/SQL** — bốn GET và công cụ DB local | UUID/query invalid/repeated/nested/array/unknown/injection-like →400; bind parameters; lỗi không lộ SQL/driver/private details | A: 59 ca đều400; C: query parser/read-failure/source anomaly suites đạt. Guard CLI chặn URI query override trước kết nối | A `0304f48`/`298620c`; C `c60ae71` | **PASS** tập input/source đã kiểm. Guard URI là finding của công cụ đã sửa, không gán thành lỗ hổng HTTP Backend. Không tuyên bố chống mọi injection |
| **SEC-07 CORS/CSRF** — policy local | Allow-origin khớp frontend được duyệt; origin khác không có allow-origin tương ứng; đánh giá CSRF theo cơ chế auth | D: hai OPTIONS204; localhost5173 có ACAO khớp, origin khác nhận ACAO localhost5173 nên không khớp. Source dùng Bearer, không có cookie-session auth | D `0304f48`; source tương ứng tại C `c60ae71` | **PASS** header policy local. **PENDING** domain target và browser fetch thực nếu cần nghiệm thu browser; không gọi hai header checks là browser test. Cookie-session CSRF: **N/A** trong cơ chế hiện tại |
| **SEC-08 audit** — course published/unpublished/deleted | Successful transition có actor từ JWT; spoof actor bị bỏ qua; denied/no-op không thêm audit; lỗi audit rollback mutation | C: `analytics-official-datasets.integration.test.js`, case `successful publish/unpublish/delete have JWT audit; denied, no-op and forced failures roll back`; foundation bổ sung denied/no-op/rollback. Kiểm cả publish thành công, delete204 rồi404 và actor/resource | C `c60ae71` | **PASS** ba action hiện hữu và transaction semantics. Role-change/grading-policy chưa có route: **N/A**, không nhận đã audit. Target rollout smoke: **PENDING** |

## Phần cần hoàn tất và cách bổ sung an toàn

1. **SEC-03:** bổ sung test hẹp trên schema synthetic mới của DB test riêng: hai course/cohort có ID phân biệt, xen kẽ owner A/admin/owner B trên cùng client; assert `courseId` trên cả bốn response, `moduleId` ở overview, `videoId`/`lessonId` ở videos, `quizId`/`lessonId` ở quizzes và `studentId` thuộc cohort đúng ở risk; không có ID course khác. Giữ nguyên raw126; ghi nguồn và kết quả lượt mới riêng. Đây là lỗ hổng bằng chứng của probe, chưa chứng minh Backend đang lộ dữ liệu. Đợt lập report này chưa chạy hoặc sửa test.
2. **SEC-07:** Quân/An chốt domain test được duyệt trước kiểm browser. Không tự dựng production, đổi CORS hoặc thêm cookie/CSRF feature ngoài contract.
3. Quân peer review phạm vi PASS/PENDING/N/A; **#45 tiếp tục mở** cho tới đủ nghiệm thu. Expected nghiệp vụ độc lập của Linh/#47 không được thay bằng implementation hoặc official S6.
4. **#46:** [inventory raw sáu lượt tải](sprint7-tu-load-raw-inventory-20261112.md); chưa đủ raw/monitoring/reset để tái tính hoặc quyết định sửa pool/index. **#50 ROLLOUT_PENDING**.

Bản này sửa cách diễn đạt quá rộng trong map trước: “9 request không lẫn dữ liệu” chưa được assertion body chứng minh; “browser đọc được/bị chặn” trước đây chỉ là suy từ header. Source raw giữ nguyên. Đợt này chỉ tổng hợp tài liệu, đọc Git/API/log; không sửa mã chạy, migration, DB hoặc dữ liệu.
