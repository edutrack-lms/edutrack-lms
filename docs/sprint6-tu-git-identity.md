# Danh tính commit của Tú — PR #140

Năm commit trước review ghi author/committer `tú <52400252@student.tdtu.edu.vn>`. Không có author Codex trong năm commit đó, nhưng email này khác email đã dùng trong các commit GitHub của tài khoản `vantu242006-wq` (ví dụ `34cea1e`, `8f32d04`). Đã đổi metadata sang **Pham Van Tu <vantu242006@gmail.com>** theo yêu cầu của chủ tài khoản. Author/committer không quyết định credential xác thực push; dùng remote/credential hiện có, không tạo hoặc dùng nick AI.

Chỉ viết lại năm commit riêng của nhánh `feature/DB-AUDIT-01-sprint6-schema`. Nội dung cây mã, message và thời điểm cũ được giữ nguyên; parent/hash đổi vì sửa metadata. Các sửa lỗi review ở commit tiếp theo. Không viết lại main hoặc commit của thành viên khác. Backup local: `refs/backup/pr140-before-identity-20261030`; push nhánh PR dùng lease khóa head cũ để không ghi đè cập nhật khác.

| SHA trước | SHA sau sửa danh tính |
| --- | --- |
| `2c6f79b` | `fc265d0` |
| `111fb8f` | `23e7760` |
| `f929cdb` | `8dd1fd9` |
| `188cfd3` | `4307543` |
| `897b4bd` | `e8627e2` |

## Cấu hình cho clone của Tú

Trong đúng repository EduTrack, chạy bằng Git Bash/terminal:

```bash
git config --local user.name "Pham Van Tu"
git config --local user.email "vantu242006@gmail.com"
git config --local user.useConfigOnly true
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

Cả hai dòng phải hiện đúng danh tính trên trước khi commit. Email cần được xác minh trong GitHub Settings → Emails của tài khoản Tú để GitHub gắn đúng avatar/tài khoản; thay tên author riêng lẻ không đủ. Lịch sử repo là căn cứ chọn email, chưa truy cập trực tiếp Settings của GitHub.

Đã cài guard **local trong workspace EduTrack này**: pre-commit kiểm danh tính thực tế (kể cả biến môi trường override); pre-push chặn email mặc định AI hoặc email sinh viên cũ ở các commit mới đẩy. Đã kiểm guard chấp nhận danh tính Tú và từ chối author Codex. Hook nằm trong Git common directory, áp dụng cho các worktree dùng chung repository; không tự cài lên máy Windows hoặc clone mới và không đổi cấu hình người khác. Với clone mới, áp cấu hình và kiểm hai dòng trên trước commit/push.

Danh tính commit không chứng minh ai tự chạy kiểm thử. Nguồn local/CI, hỗ trợ AI và giới hạn QA vẫn ghi đúng trong hồ sơ.
