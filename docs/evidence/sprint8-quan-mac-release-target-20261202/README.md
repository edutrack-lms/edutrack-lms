# Mac release target, checkpoint và recovery — 02/12/2026

Refs #50 #51. **Operator evidence ready; independent peer PENDING; Gate50 chưa được chấp nhận.** Không đóng #50/#51 hoặc nhận toàn Sprint PASS từ gói này.

## Nguồn và binding

| Thành phần | Nguồn |
|---|---|
| Application trong hai image | `7a0547a80015e29e88ba60edba7c86dd97e0cf7c` |
| Tooling main đã tích hợp #185/#184/#181/#182 | `b8898364a5fcc1c71862f9cc10942f38b3a27046` |
| Migrations tree | `671e473c3b2ee7f15845897581a8d0eddb0bae42` |
| Manifest promoted thực dùng trên Mac | `97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965` |
| Encrypted dump mới | `ade8c20204a3b5ffdff43ab361899f9329b04ec3773f9777ab9cbea4a3ee2ba4` |
| Frozen baseline release mới | `8d56dc7b6b2c886a2f1a186497f8878e88fe005dd384723de9d09d47c0d0ba5f` |
| Kit v2 thực chạy PASS | `0ce79eaa94b786a465ead33afe527523f8d4877e82272aa8bccb8d6ca8ca3dbc` |
| Media MP4 | `198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245` |

`release-bindings.json` tách config digest, OCI manifest digest và loaded-store ID; bind bốn source operator và archive recovery mới. Archive `images.tar` chứa ba image đã pin, được save để recovery; không nhận là bytes của hai tar distribution gốc. Không rebuild application images hoặc sửa manifest promoted.

Backend/frontend/migrations giữa application7a0547a và tooling b889836 không đổi. Nguồn benchmark/các campaign cũ giữ nguyên SHA riêng.

## Target và dataset

- Tạo mới Compose project `edutrack-release-mac-20261202`, DB/volume/network riêng. DB không publish ra host; chưa chạy release Backend/Frontend của project này.
- Restore checkpoint đã peer, đối chiếu đủ16 bảng/catalog/owner/ACL/role memberships/column privileges/index/constraints; global và public default ACL có0 entries. Kết quả và identity runtime/snapshot mặc định ở `target-preflight.json`.
- Chỉ đổi `storage_url` của đúng2 video_assets demo sang media mới. Giữ duration120/statusready;15 bảng còn lại và catalog/quyền không đổi. `media-fixture-ledger.json` ghi delta công khai, không chứa password/raw user rows.
- Lấy snapshot repeatable-read/exported snapshot, đối chiếu16 bảng với baseline frozen và tạo dump đầy đủ có owner/ACL. AES-GCM/key/config/archives ở private Mac-only; giữ đến khi Quân yêu cầu xóa, không prune.
- Sau drill đã kiểm lại DB target nguồn:16 bảng/catalog/ACL và cluster ID giữ nguyên (`post-recovery-target-readonly.json`). Không dùng DB recovery đã mutation làm baseline sạch cho deployment.

## Media thực trên Mac

Origin media chỉ dùng tại Mac Quân: `http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4`.

File120s,320×240,24fps,H.264/AAC stereo48kHz,2.047.778bytes. Nginx media riêng chỉ đọc, non-root/cap-drop/no-new-privileges, bind loopback; cấu hình Nginx release và chặn `/fixtures/` giữ nguyên.

Helper #182 đúng source đã merge kiểm full GET/hash/MIME/Range206/Content-Range/prefix: PASS. HEAD200, POST405, fixtures404; ffprobe quaHTTP xác nhận120s và AAC. `media-http-check.json` giữ attempt1 FAIL: Docker Desktop không publish port trên network internal-only dù GET trong container200. `network-adjustment.json` ghi sửa riêng network target mới sang bridge chuẩn; giữ volume và stopped media attempt1. Attempt2 mới PASS. Chưa nhận browser play/pause/resume/audio hoặc A04/A05/A07 PASS.

## Recovery mới và phạm vi đo

`new-release-recovery/report.json`: **PASS**, verification-ready monotonic **13.42787737492472s** ≤900s. `release-recovery-wrapper.json`: toàn operator process, gồm retained-target stop, thoát0 sau **14.388186166994274s**. Hai mốc có phạm vi khác nhau.

Lượt này chỉ dùng kit gồm21 payload files và manifest đã authenticate, không đọc live baseline/config/source DB, không tạo backup trong phép đo, không pull/build/npm/git/seed/migration/cutover. Restore sang cluster/volume mới; đối chiếu16 bảng/catalog/database owner+ACL/global/public default ACL và preflight. Chạy entrypoint Backend production đúng image release và Frontend release; media được dựng từ kit tại chính origin5180, kiểm full GET/hash/Range. Media chuẩn bị được dừng trước timing và khôi phục sau drill; precheck5173 giữ health200 trước/sau.

Mutation có8 nhóm/15 HTTP: real login/roles, Snapshot concurrency/retry/frozen values, Watch start/update/retry/access, Audit transitions/ownership, negative SQL42501 và UPDATE(id) locking. Ledger chỉ tăng Snapshot6/Audit2/Watch1;13 bảng còn lại và catalog/roles giữ nguyên. Global/public defaults được kiểm trong lượt mới, không cộng coverage vào RTO cũ.

Same Mac, OS/Docker/Node/Python sẵn, image cache warm. Excludes kit preparation, source preparation-media stop và cleanup sau verification-ready. RPO đúng frozen dataset, không PITR hoặc bảo vệ khi mất Mac. Các recovery containers đã dừng; volume/evidence được giữ.

`new-release-recovery-attempt1/` giữ FAIL10.538601125124842s, source operator và anchorv1. Lượt đó dừng vì host socket.bind5180 xung đột với Docker Desktop forwarder. V2 để Docker publish/refuse port rồi chứng minh bằng HTTP thực; không bỏ kiểm bytes/Range, owner/ACL hoặc integrity.

## Cấu hình và Gate50

File runtime chuẩn bị ban đầu thiếu dòng explicit NODE_ENV. Lượt recovery đã chạy `--env NODE_ENV=production` và `PORT=3000`. Sau drill thêm `NODE_ENV=production` vào env target để đúng release validator; kit/checkpoint thực chạy giữ nguyên. `effective-runtime-config-equivalence.json` chứng minh hai effective key/value maps giống nhau với overrides đã chạy và inspect chỉ NODE_ENV thực của container; không xuất secret/hash config, không nhận đó là recovery mới.

`gate50-pending-peer.json`: operatorVerified=true, **gate50Approved=false**. Dry-run đã qua validation artifact/env và bị chặn đúng `DEPLOY_GATE50_NOT_APPROVED`, lock được nhả, chưa tạo release-state hoặc deploy app.

Tú cần peer binding, code delta, lần FAIL/PASS, source-free scope, ACL/ledger, config equivalence và target receipt. Sau peer mới chốt Gate50 và điều phối T07–T09/A04/A05/A07; mọi delta mới phải được đánh giá phạm vi kiểm lại.

Origin app dự kiến sau gate: `http://127.0.0.1:5174`; hiện chưa phục vụ release app. Tài cần chốt baseline/candidate hoặc kịch bản recover-failed-deploy có known-good activeRelease cho rollback; redeploy cùng bundle không thay bằng chứng rollback giữa hai bản, không tự dựng state/đổi manifest.

## Tái kiểm và giữ nguồn

`operator/release-recovery-source/` là bốn source đúng bytes của kit v2. Chạy guard controls không cần Docker:

```sh
python3 operator/test-release-kit-guards.py
```

7/7 synthetic negative controls đạt; không cộng vào integration/RTO/API/UI/NFR. Operator recovery cần kit private và trust anchor ngoài kit:

```sh
python3 /absolute/private/kit/recover.py --kit /absolute/private/kit --manifest-sha256 TRUSTED_SHA --check-only
python3 /absolute/private/kit/recover.py --kit /absolute/private/kit --manifest-sha256 TRUSTED_SHA --output /absolute/private/new-output
```

Chỉ chạy trên Mac test đã chốt layout/port và phải giữ output mới/owner-only. Các script prepare/checkpoint/wrapper trong `operator/` là nguồn tác vụ đã thực hiện với location pointers private; không gửi pointers/key/config/dump và không tự chạy lại để đổi ngày.

#183 đã được Quân Approve code/tooling, vẫn Draft/qualification NOT_RUN; #46 0/6, NFR-05 NOT_EVALUATED; NFR-01 FAIL với bcrypt12/500request/P95<500ms giữ nguyên. #186 chờ Linh peer. Không chốt toàn Sprint PASS.
