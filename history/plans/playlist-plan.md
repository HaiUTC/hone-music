# Playlist (user) — đặc tả chốt 2026-12-03 (theo ảnh Spotify của Alex)

**Mục tiêu:** user tạo / quản lý playlist, mời người khác cùng chỉnh, chia sẻ bằng link.

## Giao diện (theo ảnh)
- **Create** (sidebar) → popover chỉ có mục **Playlist** ("Create a playlist with songs") → tạo ngay playlist **"My Playlist #n"** rồi chuyển tới trang playlist. Sidebar hiện playlist đó.
- **Trang `/playlist/[id]`:** ảnh bìa (khối xám + icon ♫ nếu chưa có), nhãn "Public Playlist"/"Private Playlist", tên rất lớn, mô tả (bio), hàng thành viên (nút **+** và avatar + tên). Hàng điều khiển: nút play, icon **user+** (copy link mời), **"…"**. Khi trống: nút **Add** và **Name & details**; mục "Let's find something for your playlist" có ô tìm bài để thêm.
- **"…" popover:** Edit details · Delete · Make private / Make public · Share (copy link playlist vào clipboard).
- **Name & details / Edit details → modal:** tên, mô tả, ảnh bìa (Choose photo), nút Make private/public, Save.
- **Add → panel trượt từ bên phải** ("Add to playlist"): ô Search; mặc định là danh sách **bài đã nghe gần đây** (tối đa 20, tạm lưu ở localforage — `stores/recently-played.ts`, ghi mỗi khi một bài bắt đầu phát); gõ → kết quả tìm bài; mỗi dòng có nút ⊕ để thêm (đã thêm thì đánh dấu). Có nút đóng.
- Mỗi dòng bài trong playlist có "…" → **Remove from this playlist**.

## Quy tắc
- Playlist mới mặc định **private** (khác ảnh Spotify đang mặc định Public — đổi bằng Make public; nếu Alex muốn mặc định public thì sửa default).
- **Thành viên:** chủ + người vào bằng **link mời** (`/invite/<code>`, trang xem trước + nút Join). Thành viên được thêm/bỏ bài; **mọi thành viên** (được mời) sửa được tên/mô tả/ảnh bìa/public-private và thêm/bỏ bài; chỉ việc chuyển quyền "chủ" bị hạn chế (migration `0003_member_edit_details.sql`).
- **Delete:** còn thành viên khác → chỉ **rời** playlist (chủ rời thì quyền chủ chuyển cho người vào sớm nhất); chỉ còn 1 thành viên → **xoá vĩnh viễn**. (hàm `leave_playlist`, xoá trực tiếp chỉ admin).
- Share ("…") = copy link `/playlist/[id]` (người xem được nếu playlist public); icon user+ = copy link **mời** (cho phép vào chỉnh sửa). Mã mời chỉ thành viên đọc được (kể cả playlist public).
- Ảnh bìa lưu ở R2 → cần bucket + CORS; **chưa có R2** nên nút Choose photo sẽ báo chưa cấu hình cho tới khi có bucket.

## DB (migration `0002_playlist_collab.sql`)
`playlists` + `description`, `cover_key`; `playlist_tracks` + `added_by`; bảng `playlist_members`, `playlist_invites`; hàm `is_member`, `playlist_invite_preview`, `join_playlist`, `leave_playlist`; trigger tạo thành viên + mã mời khi tạo playlist; RLS: đọc nếu thành viên/public/featured, ghi bài nếu thành viên, xoá trực tiếp chỉ admin.

## Bổ sung sau khi làm (2026-12-03)
- **Bảng bài** (playlist + Liked Songs): `# · Title · Date added · ⏱`, không cột Album; hàng nút **Add + Name & details** luôn nằm dưới nút play (mọi thành viên).
- **Tim → popover "Add to playlist"**: chưa thích → bấm = vào Liked Songs (xanh); đã xanh → bấm = popover chọn nhiều nơi (Liked Songs + playlist là thành viên), Done áp dụng, bỏ chọn hết = gỡ hết; "New playlist" = tên + ảnh bìa lấy từ bài. Có ở mọi bảng bài và thanh player.
- **Ảnh bìa**: chọn ảnh bất kỳ ≤15 MB → client cắt vuông, ≤800px, WebP 85% → R2 (`covers/playlists/<id>/<uuid>.webp`).
- Thành viên sửa được mọi thứ (kể cả public/private); chỉ chặn chuyển quyền chủ cho người ngoài và bật `is_featured` (admin).

## Chia bước
E1 DB + Create + trang playlist + sidebar · E2 "…" menu + modal + Delete/leave · E3 panel Add + Remove · E4 link mời + Join · E5 ảnh bìa (cần R2) + Liked Songs (tim ở dòng bài).

## Chưa làm / hỏi sau
- Cho chủ gỡ thành viên khác; thu hồi / tạo lại link mời.
- Nút "…" ở bảng artist/search (chưa có chức năng bên trong).
