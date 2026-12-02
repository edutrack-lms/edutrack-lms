# An — delta Mac/media intake, 01/12/2026

Refs #16 #47 #50 #51. Base nhánh chuẩn bị: `49013ec4c7a17a85c030f6bd6998a26a2b4297cd`. Đây là **chuẩn bị và kiểm helper**, không phải execution Mac, build/deploy release hoặc lượt UI mới.

## Đã làm

- Đối chiếu nguồn mới: Git trees frontend/backend/migrations của49013ec4 bằng94b3f412. Giữ nguyên38/38 local, ảnh và manifest của #179; không rerun accepted AB/C/D hoặc đổi source của evidence cũ.
- Xác minh Git blob Nginx release tại tooling `f8336f9706277e1dd6378448b82997ac9ffe59ec`: `/fixtures/` trả404. Không sửa cấu hình này hoặc dùng WSL launcher để seed/reset Mac.
- Chuẩn bị `mac-media-preflight.cjs`, template private input và checklist delta. Helper chỉ GET media được operator duyệt; kiểm bytes/SHA-256/MIME/206/Content-Range/prefix, deadline gồm body, từ chối redirect/fixture path; không log signed query hoặc arbitrary metadata.
- **17/17 controls đạt trên mỗi môi trường** Node Windows và Node22.23.5 Linux/x64. Lượt Linux dùng container source read-only/network none (chỉ loopback), log tại `linux-node22-controls.txt`. Bytes synthetic **không phải video đã duyệt**, không chứng minh MP4 decode/playback hoặc CORS/target Mac. Không cộng các controls vào38 nhóm UI.
- CLI chạy với template private0600 ngoài repo trả **PENDING exit2, requests0**, `macAcceptance=false`. Không liên hệ origin/media trên Mac, không dùng verification bundle làm release artifact.

Các controls gồm pending zeroHTTP, `/fixtures/` và encoded path, checksum/size, full/range MIME, Range status/header/prefix, URL query/metadata redaction, redirect và deadline full/range body. Lần đầu dưới sandbox không truy cập được loopback; chạy có quyền local network và sửa handling DOMException numeric code trước khi đủ17/17. Đây là phát triển helper mới, không finding hoặc sửa app/release tooling của Tài.

## Chưa có / cần tiếp nhận

`intake.json` ghi riêng các nguồn Quân báo: application49013ec4, toolingf8336f9, manifest7c684ab… verification/deployable=false. An chưa nhận hoặc verify bytes native ARM64 bundle đó. Sau #178 sửa và được peer, cần artifact/manifest binding mới, target/deployment receipt và origin/fixture/media được duyệt.

A04/A05/A07 Mac vẫn **NOT_RUN/PENDING**. Helper media PASS sau này cũng chỉ là component check; vẫn cần browser play/pause/save/resume và peer trên actual target. Candidate/source labels trong input chỉ là operator declaration, không runtime attestation hoặc Gate50. NFR-01 còn FAIL, #46/NFR-05 chưa đánh giá và #50/#51 còn mở.

Policy mới: chỉ Mac Quân, Quân vận hành, không máy dự phòng; backup/checkpoint giữ đến khi Quân yêu cầu xóa, không auto-delete/prune. RPO frozen dataset/RTO≤900giây;19,4015giây thuộc warm drill cũ. Không có thao tác backup/restore/deploy/load trong delta này.

## File và tái tạo

- `intake.json`: tree equality, nguồn bundle được báo và các Pending, link review/issue.
- `pending-input-check.json`: output thật của CLI Pending,0HTTP.
- `verification.json`: counts/scope/source hashes và bảo toàn manifest #179.
- Hướng dẫn Mac/template/mẫu handoff: `docs/sprint8-an-mac-intake-20261201.md`, `docs/examples/sprint8-an-mac-media-input.example.json`, `handoff.md`.

Controls không cần Docker/DB hoặc credential:

```sh
node --test tests/sprint8/mac-media-preflight.test.cjs
```

Windows sandbox có thể cần quyền loopback cho các HTTP controls. Không bỏ tests/deadline để làm xanh. Operator chỉ chạy actual media check theo checklist sau khi đã có đầu vào thực, không tự điền URL/hash/approval hoặc đổi deployable flag của bundle cũ.
