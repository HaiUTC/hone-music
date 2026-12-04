# Admin — chốt 2026-12-04

**Mục tiêu:** admin tự quản lý toàn bộ nội dung và người dùng. Chỉ role `admin` vào được `/admin` (3 lớp: `proxy.ts`, layout `/admin`, mỗi Server Action gọi `requireAdmin()`; RLS đã cho admin ghi artists / tracks / playlists / profiles từ `0001`).

**Giao diện:** `/admin` nằm trong layout app (giữ sidebar + player), tab ngang: Users · Artists · Tracks · Playlists. Link "Admin" trong menu avatar (chỉ admin thấy). Làm gọn, bảng đơn giản, không cần giống Spotify.

## Chia bước (mỗi bước test xong mới sang bước sau)
- **F1** khung `/admin` + guard + **Users**: danh sách (tên, email, role, ngày tạo), đổi role (không tự đổi mình), xoá user (không tự xoá mình; xoá luôn playlist do họ sở hữu — DB cascade).
- **F2** **Artists**: tạo / sửa (tên, bio, ảnh) / xoá. Xoá nghệ sĩ còn nhạc → mặc định **chặn** (DB `on delete restrict`); nút Delete mở hộp xác nhận nêu số bài / playlist / like bị ảnh hưởng, bấm **Delete everything** thì xoá hết bài (+ file `tracks/<id>/…` trên R2, bỏ qua link ngoài) rồi xoá nghệ sĩ.
- **F3** **Tracks** theo nghệ sĩ: thêm (upload mp3 + ảnh bìa lên R2, tự đọc thời lượng), sửa, xoá (xoá luôn file R2). Form có **Find lyrics** (LRCLIB, chọn kết quả; ưu tiên Synced > Plain > tự dán/upload `.lrc`) — chi tiết [lyrics-plan.md](lyrics-plan.md); migration `0004` thêm `tracks.lyrics` + `lyrics_source`.
- **F4** **Playlists** (`/admin/playlists`): bảng mọi playlist + công tắc **Featured** (hiện ở Home). **Chỉ playlist public mới featured được** (check constraint + trigger, migration `0005`); chủ chuyển playlist về private thì featured tự tắt. Thẻ featured ở Home / trang khách lấy ảnh của **nghệ sĩ bài đầu tiên** (theo `added_at`), không có thì ảnh bìa riêng của playlist.

## Quy tắc upload nhạc
- Định dạng: **mp3 / m4a** (m4a phải faststart: `moov` trước `mdat`) · tối đa **15 MB** · mp3 có thẻ ID3 ≤ 512 KB (ảnh bìa nhúng quá nặng bị từ chối) · ảnh: JPG/PNG/WebP ≤ 5 MB (tự chuyển WebP như ảnh bìa playlist). Không encode lại — lý do trong [audio-streaming-plan.md](audio-streaming-plan.md).
- Presigned PUT ký `cache-control: public, max-age=31536000, immutable` + `content-type` (đã thử: thiếu/sai → 403).
- Key R2: `tracks/<trackId>/<uuid>.<mp3|m4a|webp…>` (nhạc và ảnh bìa, uuid mới mỗi lần upload), `artists/<artistId>/<uuid>.webp`. Presigned PUT có khoá dung lượng, chỉ admin xin được.
- Cần thêm CORS R2 cho origin production khi deploy.

## Cách có admin đầu tiên
Chạy SQL một lần ở Supabase: `update profiles set role = 'admin' where email = '<email>';` (trigger `guard_role` cho phép khi chạy từ SQL editor).
