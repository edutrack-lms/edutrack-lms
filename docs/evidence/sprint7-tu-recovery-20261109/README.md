# Tú — local recovery drill, 09/11/2026 ICT

Refs #50 #51. Actual: **LOCAL_RECOVERY_DRILL_PASS** trên Node22.23.4/PostgreSQL14.24, source app `adacf731a6e9a1c0638415d0905e7d710a761d1c` (không đổi mã app so baseline1fa32e5). Script chưa commit lúc chạy; exact script SHA256 có trong [report.json](report.json). Không gán kết quả này cho CI, môi trường chung hoặc người khác.

## Thực hiện

Nguồn là fixture synthetic do #149 tạo, schema `s7_tu_d0_final` trong container riêng `edutrack-s7-tu-d0`. Script [sprint7-local-recovery.cjs](../../../scripts/sprint7-local-recovery.cjs) chỉ nhận cấu hình private dưới `/tmp/edutrack-s7-tu-private/`, kiểm source loopback/DB test/binding container và target tên mới. Không phải script vận hành production.

Backup schema custom-format có owner/ACL, **không dùng `--no-owner --no-acl`**. Role backup dùng `pg_dumpall --roles-only --no-role-passwords` từ cluster synthetic được guard tên role; không mang hash mật khẩu PostgreSQL. Restore role trước, đặt password mới qua private config, giữ database/schema/object owner, rồi `pg_restore --exit-on-error` sang container mới cùng image ID. Đích bật SCRAM host/local và chỉ bind loopback. Ứng dụng dùng runtime, capture dùng operator; owner chỉ làm kiểm catalog/preflight.

Schema dump vẫn chứa `users.password_hash` của account ứng dụng synthetic, vì cần kiểm đăng nhập sau restore. Dump, role SQL, target.env và connection/password output đều mode0600 trong thư mục0700 ngoài Git. Chỉ hashes và report đã che bí mật được công bố.

Private input JSON (không credential inline) có dạng:

```json
{
  "sourceFixtureFile": "/tmp/edutrack-s7-tu-private/fixture-final.json",
  "sourceContainer": "edutrack-s7-tu-d0",
  "targetContainer": "edutrack-s7-tu-recovery-UNIQUE",
  "outputDirectory": "/tmp/edutrack-s7-tu-private/recovery-UNIQUE"
}
```

Đổi UNIQUE thành suffix chữ thường/số/gạch ngang chưa tồn tại; input mode0600; source fixture đã được seed trên DB test riêng. Đợi source healthy, cài dependencies backend theo lockfile, dùng Node22, chạy:

```sh
node scripts/sprint7-local-recovery.cjs /tmp/edutrack-s7-tu-private/recovery-config.json
```

Nếu dùng dependencies từ cache khác, đặt cả `S7_BACKEND_DIR=/absolute/backend` và `NODE_PATH=/absolute/backend/node_modules`; mã app vẫn lấy từ worktree chứa script. Source không được ghi; target bị thay đổi bởi smoke có giới hạn rồi dừng trong finally. Không xóa/reuse target sẵn có. Khi thất bại, script in stage/code an toàn; private catalog-difference có thể được giữ để chẩn đoán. Không đăng private output/dump lên PR.

## Kết quả và giới hạn

- [Raw report](report.json):16 bảng exact count/hash trước smoke;65 object owner,94 cột,49 index,56 constraint,7 role flags,181 ACL bảng,4 ACL schema và1 grant UPDATE(id) theo cột được đối chiếu. Membership/default ACL nguồn rỗng; chưa chứng minh mọi topology kế thừa hoặc default grant tùy ý.
- Nguồn không đổi sau backup và sau smoke. Preflight nguồn/đích trước/đích sau đều PASS.
- Ba probe quyền ghi trái policy bị `42501`;12 HTTP checks và capture/retry frozen6 metric đạt; watch retry không cộng đôi; Audit đúng hai action/actor. Đây là smoke vận hành một student/instructor, không phải nghiệm thu toàn bộ API hoặc load.
- [Guards](guards.json): từ chối source remote, source có query override và target có sẵn, không tạo container mới. Các container target và source test được dừng sau lượt này; dữ liệu private giữ để kiểm tra lại.
- Hai lượt đầu dừng do so sánh text constraint quá chặt: PG14 dump/restore biến array-cast thành casts từng phần tử cho `questions.chk_question_type`. Script chỉ công nhận đúng **hai biểu thức tương đương đã biết của constraint này**, vẫn so tên/type/validated/deferrability và mọi constraint khác. Probe runtime trên đích xác nhận `single`/`multiple` được chấp nhận, `invalid` bị `23514`; mọi thay đổi probe rollback. Không sửa migration001–006 hoặc data để vượt kiểm.

Chưa kiểm extensions ngoài schema đã chọn, full DB recovery/PITR, hạ tầng cloud, recovery đáp ứng RPO/RTO, các role ứng dụng trên target thật hoặc rollout Neon. Owner synthetic ở source là bootstrap admin local; đây không phải quyết định cấp superuser trên deployment target. #50 vẫn mở. Không nhận kết quả thành #45 hoàn tất hoặc NFR-05 đạt.
