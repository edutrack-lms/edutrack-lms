# Tú — hoàn tất phần kiểm độc lập Sprint 7 trên local

Refs #45 #46 #47 #50. Codex hỗ trợ Tú thực thi trên Node22.23.4 và PostgreSQL14.24 test riêng, loopback5547. Thay đổi mới chưa commit/push tại lúc chạy; checkout `eedaa0f726e22195c6b230f560152072a7040c44`. Source hash từng công cụ/test và artifact được ghi trong [verification](evidence/sprint7-tu-completion-20261112/verification.json), không gán lượt mới cho một commit tương lai.

## Kết quả mới

| Phần việc | Actual | Kết luận local |
| --- | --- | --- |
| SEC03 — body isolation | 6/6 test; 32 GET trên cùng1 kết nối,24 thành công/8 foreign403; hai chủ course/cohort khác nhau, admin luân phiên; exactcourse/content/studentIDs, safeDTO/no-store;4 negativecontrols bắt body khóa khác dù đổi courseId ngoài | PASS phạm vi local; không cần expected KPI của Linh |
| SEC07 — browser CORS | 12/12 browser fetch checks +1 harness control; originlocalhost5173 đọc được bốn GET, origin local khác bị browser chặn trước GET; real Authorization preflight và HTTP | PASS policy local; deployment-domain acceptance còn pending |
| Backend regression | 354/354,0 fail/skip; line coverage94.53% | PASS |
| Guard/harness/tooling targeted | 76/76,0 fail/skip; gồm11 evidence tests mới, tổng harness/evidence19 | PASS; có ca trùng Backend, không cộng thành tổng test duy nhất |
| k6 smoke riêng | 10VUs ×1 iteration;69 requests;59/59 checks;0% HTTP failure | PASS transport smoke; không phải NFR-05 |
| Collector/snapshot |16 bảng trước/sau; schema/DB/PG/UTC/read-only đúng; monitoring host/cgroup,generator/SUT/DB,PG,VU,pool depth thực | Đường thu chạy được; full-run validity cần review riêng |

Evidence: [SEC03](evidence/sprint7-tu-completion-20261112/sec03-tests.txt), [CORS](evidence/sprint7-tu-completion-20261112/cors-browser.json), [Backend](evidence/sprint7-tu-completion-20261112/backend-summary.txt), [tools](evidence/sprint7-tu-completion-20261112/tools-summary.txt), [smoke metrics](evidence/sprint7-tu-completion-20261112/load-smoke-summary.json), [monitor](evidence/sprint7-tu-completion-20261112/load-monitor.json).

## SEC03 và CORS đã bổ sung phần thiếu

- `backend/tests/sprint7-tu-course-isolation.integration.test.js` tạo schema/reader mới bằng helper hiện có, hai owner và hai tập tài nguyên/cohort không giao nhau. Assert `courseId` trên cả bốn response; moduleId,videoId/lessonId,quizId/lessonId,studentId ở đúng DTO; marker số lượng/score/watch phân biệt hai course. Negative controls tránh validator chỉ tin courseId ngoài. Cleanup chỉ schema/role của chính suite.
- `scripts/sprint7-tu-cors-browser.cjs` dùng Chromium với hai document HTTP local thật, SELECT-only reader và JWT synthetic. Không tắt bảo vệ browser. Origin bị từ chối vẫn đọc được HTTP harness control cho phép nó, nên kết quả chặn được neo vào CORS của product, không suy từ lỗi kết nối. Runner giữ outputwx/privateconfig/loopback guards;3 test CLI an toàn bổ sung.
- Giữ raw126 cũ nguồn Backend0304f48/runner298620c. Hai lượt mới bổ sung bằng chứng tại runtime có byte source khớp main59a203c, không đổi nhãn nguồn cũ. Đây là kiểm isolation/security kỹ thuật, không thay expected nghiệp vụ của Linh.

## Readiness tải và giới hạn đã quan sát

[Guide](sprint7-load-evidence-guide.md) mô tả snapshot/monitor, nguồn metrics và lệnh chạy. `start-local.cjs` dùng runtime role, pool5, clock fixture cố định và sampler trong chính process; verification liên kết PID/info, hash launcher/sampler và pool points. Official `workload.js`390s, comparator và ngưỡng giữ nguyên.

Hai lượt smoke nhỏ dùng **hai schema synthetic mới**, cùng seed/asOf/fingerprint. Lượt cuối dùng token trong từng VU, không trả token qua setup_data. Summary public chỉ giữ allowlist metrics/root_group; file raw private luôn được kiểm trước công bố. Lượt đầu có setup_data chứa token synthetic trong summary private; bộ lọc từ chối công bố và file đó không vào Git.

Snapshot cuối trước chạy khớp seeded fields; `baselineClean:null` có nghĩa vẫn cần review trace/default fields, không tự chứng nhận sạch. Sau smoke chỉ `lesson_progress` và `watch_sessions` thay đổi;9 watch rows mới, cả3 invariant đều0. Fixture đã mutated được giữ lại và **không dùng làm baseline full load**. [Before](evidence/sprint7-tu-completion-20261112/load-before.json), [after](evidence/sprint7-tu-completion-20261112/load-after.json).

Monitor30s bao cả thời điểm generator hoàn tất. VU giảm khi các iteration kết thúc; generator không còn và VU stale ở phần đuôi được ghi thành omissions. Docker one-shot làm khoảng lấy mẫu thực dài hơn1s; timestamp/duration/gap thực giữ trong verification. Pool sample là queue depth từng thời điểm, không phải wait latency và có thể bỏ sót burst ngắn. Bố trí generator/SUT/DB cùng máy local chưa được nhận thành môi trường đủ cho1000VU.

## Việc còn cần phê duyệt/phối hợp

1. Chủ nhánh duyệt commit, sau đó duyệt push riêng bằng danh tính cá nhân `vantu242006-wq`. PR mới dùng main làm base, nhánh `chore/tu-s7-sec-acceptance-20261112`; [nội dung PR đã soạn](sprint7-tu-completion-pr-draft-20261112.md). CI của code/test mới chưa chạy, cần kiểm actualhead sau push/PR.
2. Quân review và nghiệm thu #45. Domain test/triển khai cần được chỉ định trước lượt CORS target; phần local không bị chặn bởi việc này.
3. Quân đối chiếu [raw tải cũ còn thiếu](sprint7-tu-load-raw-inventory-20261112.md), cùng chốt máy/revision/config và phương án điều tra trước ba cặp100/1000VU. Giữ targets median P95 degradation<20% từng endpoint/toàn workload; failures<1%,checks≥99% mỗi run hợp lệ. Chưa có kết luận NFR-05 đạt hoặc nguyên nhân duy nhất.
4. Expected S7-A/B/C/D và QA tích hợp theo phân công nhóm. #50 chỉ hoàn tất phần chuẩn bị Sprint7/local drill đã có; rollout giữ ROLLOUT_PENDING tới khi target/quyền/retention/RPO/RTO/window/approval đủ.

Chỉ thêm test/tooling/tài liệu/evidence; không sửa Backend sản phẩm, UI,001–006 hoặc thêm007. Không reset DB ứng dụng, xóa fixture cũ, chạy full1000VU hoặc thao tác Neon. Hai SUT smoke tạm đã dừng; các fixture test mới được giữ để đối chiếu.
