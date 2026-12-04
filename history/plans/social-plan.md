# Phần I — Profile, Follow nghệ sĩ, Lưu playlist (yêu cầu của Alex 2026-12-04)

Ba việc có chung một hướng: **thư viện cá nhân của user** (Your Library) ngày càng nhiều loại mục — playlist của mình, playlist đã lưu, nghệ sĩ đang theo dõi — và trang profile là nơi user chỉnh thông tin của mình.

## Yêu cầu gốc
1. **Trang profile user** (ảnh Spotify): avatar tròn lớn, chữ "Profile", tên to, "N Public Playlists", hàng "Public Playlists" (thẻ + Show all). **Bỏ icon bánh răng**; icon **ba chấm** bấm ra popover cho **sửa tên + avatar**.
2. **Trang nghệ sĩ**: thêm nút **Follow / Following** bên phải nút Play. Follow → nghệ sĩ vào **Your Library** (chỗ playlist của user). Nghệ sĩ có **3 ảnh**: `avatar`, `cover` (ảnh banner đầu trang), `about_cover` (ảnh nền khối About, khác ảnh trên).
3. **Lưu playlist của người khác**: vào playlist **public của người khác** hoặc **playlist của admin** → có nút "+" tròn (ảnh mẫu thứ 4 Alex gửi); bấm = lưu vào thư viện của user. Chỉ nghe, **không sửa được**.
4. **Header playlist hiện số lượt save + tổng thời lượng** (ảnh mẫu): `<chủ> • 1,362 saves • 31 songs, 2 hr 7 min`.

## Hiện trạng (đã đọc code)
- `/user/[id]` + `ProfileView` đã có (dùng chung với nghệ sĩ): hiện avatar, tên, "N songs" và danh sách bài Suno của user (đang trống vì Suno chưa làm). Chưa có popover sửa, chưa có danh sách playlist công khai.
- `profiles.avatar_key` đã có nhưng **chưa có chỗ nào upload / hiện** (menu user ở header chỉ hiện chữ cái đầu). `profiles.display_name` chưa có ràng buộc độ dài. RLS `profiles update` cho user sửa hồ sơ của mình; trigger chặn tự đổi `role`.
- `artists` chỉ có `image_key` (1 ảnh). Trang nghệ sĩ dùng ảnh đó cho cả đầu trang lẫn About. Modal admin chỉ có 1 ô ảnh.
- Playlist: `playlist_members` = thành viên **có quyền sửa**; trang playlist đã ẩn nút sửa nếu không phải thành viên (`isMember`). RLS cho đọc playlist `is_public` / `is_featured`. Library đọc từ `playlist_members`.
- `/api/upload-url` (POST cấp URL, DELETE xoá file tạm) hiện có 3 đích: playlist / artist / track. `uploadImage` cắt **vuông** ≤ 800 px.

## Quyết định thiết kế (đề xuất — Alex đổi được trước khi làm)
- **Lưu playlist ≠ tham gia playlist.** Dùng bảng riêng `saved_playlists`, KHÔNG thêm vào `playlist_members` (thành viên được sửa → trái yêu cầu "chỉ nghe"). Thành viên và "đã lưu" cùng hiện trong Library; nếu vừa là thành viên vừa đã lưu thì hiện một lần.
- **Số saves** = số hàng `saved_playlists` của playlist đó (chỉ tính lượt lưu, **không** tính thành viên / chủ). RLS của `saved_playlists` là "chỉ hàng của mình" nên đếm qua hàm `playlist_save_count(pid)` (security definer, chỉ trả con số — không lộ ai đã lưu; chỉ đếm cho playlist mà người gọi đọc được, còn lại trả 0). Hiện "1 save" / "N saves" (dấu phẩy ngăn nghìn); **ẩn khi 0**.
- **Tổng thời lượng** = tổng `duration` các bài người xem thấy được (bài bị RLS ẩn không tính). Định dạng như Spotify: ≥ 1 giờ → `2 hr 7 min`; < 1 giờ → `45 min 12 sec`; < 1 phút → `30 sec`; không có bài → không hiện. Gộp chung dòng với số bài: `31 songs, 2 hr 7 min`.
- **Follow** = bảng `artist_follows`. Library trộn 3 loại mục (playlist của mình, playlist đã lưu, nghệ sĩ) theo thứ tự mới nhất trước; **Liked Songs luôn ghim trên cùng**. Chưa làm chip lọc (Playlists / Artists) — để sau nếu thư viện dài.
- Playlist đã lưu mà chủ chuyển sang private → RLS tự ẩn khỏi Library (không báo lỗi); mục vẫn nằm trong bảng, hiện lại nếu chủ mở public. Playlist bị xoá → xoá theo (cascade).
- **3 ảnh nghệ sĩ**: thêm `cover_key`, `about_key` (giữ `image_key` = avatar). Nghệ sĩ cũ chưa có ảnh mới thì **fallback**: cover → avatar (làm mờ + gradient), about → avatar (như hiện tại) — không trang nào bị vỡ.
- Ảnh cover / about cắt **16:9** (tối đa 1600 px, WebP) thay vì vuông; avatar giữ vuông. Dùng chung đường upload R2 hiện có (cùng thư mục `artists/<id>/`), thêm tham số `kind`.
- **Avatar user**: key `avatars/<userId>/<uuid>.webp`, cắt vuông như ảnh playlist. Admin sửa tên trong profile chỉ có tác dụng ở trang admin (với người dùng admin luôn hiện là "Hone").
- Chưa làm: số người theo dõi / "monthly listeners", xác minh ✔, nút shuffle + ảnh nhỏ (có trong ảnh mẫu nhưng Alex chỉ yêu cầu Follow), theo dõi user khác.

---

## I0. Migration `0007_library.sql` (~1h) — Alex chạy trong SQL Editor
- [ ] `artists`: `cover_key text`, `about_key text`.
- [ ] `artist_follows (user_id → profiles, artist_id → artists, created_at, PK(user_id, artist_id))` + index `(user_id, created_at desc)`; RLS: chỉ đọc / ghi hàng của chính mình; xoá nghệ sĩ → cascade.
- [ ] `saved_playlists (user_id, playlist_id → playlists on delete cascade, saved_at, PK)` + index; RLS: chỉ hàng của mình; **insert chỉ khi playlist đọc được và user chưa phải thành viên** (policy kiểm `exists (select 1 from playlists p where p.id = playlist_id and (p.is_public or p.is_featured))`).
- [ ] Hàm `playlist_save_count(pid uuid) returns bigint` (`security definer`, `set search_path = ''`, `stable`): đếm `saved_playlists` nếu `exists` playlist đó thuộc loại người gọi đọc được (`is_public or is_featured or is_member(pid) or is_admin()`), không thì 0; `grant execute` cho `authenticated`.
- [ ] `profiles`: check `char_length(btrim(display_name)) between 1 and 50`; kiểm tra tên cũ không vi phạm trước khi thêm (nếu có thì cắt).
- [ ] Idempotent như các migration trước; chạy lại được.

## I1. Profile user (~3h)
**Giao diện** (`/user/[id]`, khách xem được như hiện tại):
- [ ] Header kiểu Spotify: avatar tròn 232 px, "Profile", tên cỡ lớn, "N Public Playlists". Admin: logo Hone (giữ).
- [ ] Hàng dưới header: **chỉ nút ba chấm** (không bánh răng), chỉ hiện ở **hồ sơ của chính mình**. Bấm → popover có **Edit profile** → modal: ảnh (bấm để chọn, có Remove photo) + ô tên + Save (cùng kiểu `edit-playlist-modal`).
- [ ] Khối **Public Playlists** (`CardRow` + Show all nếu > 1 hàng): playlist `owner_id = user` và `is_public`. Khối "Songs" (nhạc Suno) chỉ hiện khi có bài (Suno chưa làm).
- [ ] Menu user ở header: avatar thật (nếu có) thay chữ cái + mục **Profile** → `/user/<me>`.
- [ ] Avatar hiện ở mọi nơi đã dùng `<Avatar>` (đã nhận `src`) — kiểm tra thành viên playlist, "By …".

**Server**:
- [ ] `use-cases/profile-input.ts` (thuần logic): chuẩn hoá + kiểm tên (1–50, cắt khoảng trắng), `isAvatarKey(userId, key)`.
- [ ] Server action `updateProfile({ name, avatarKey })` (`user/actions.ts`): chỉ sửa hồ sơ của chính mình; avatar cũ bị xoá khỏi R2 khi đổi / gỡ; `refresh()`.
- [ ] `/api/upload-url` thêm đích `avatar: true` (user đăng nhập, key `avatars/<userId>/…`); DELETE ảnh tạm dùng lại `discardUpload`; `current` = `profiles.avatar_key`.
- [ ] `get-user-page.ts` trả thêm `publicPlaylists`, `isMe`.

**Test**: `test-profile-input` (thuần), `test-profile` (Supabase + server thật: sửa tên / avatar đúng, người khác không sửa được, tên rỗng / quá dài bị chặn, avatar key của người khác bị từ chối, private playlist không lộ, đếm đúng "N Public Playlists", file R2 cũ bị xoá), bổ sung `test-upload-url` cho đích avatar.

## I2. Follow nghệ sĩ + 3 ảnh (~4h)
**Follow**:
- [ ] `use-cases/artist-follow` + server action `followArtist(id)` / `unfollowArtist(id)` (upsert / delete, `refresh()`); id không hợp lệ / nghệ sĩ không tồn tại → lỗi.
- [ ] `follow-button.tsx` (client, optimistic, toast lỗi): "Follow" ↔ "Following" (viền trắng, kiểu Spotify), đặt vào slot `actions` của `TrackList` ngay sau nút Play; trạng thái ban đầu đọc server trong `getArtistPage` (`following`).
- [ ] **Library**: `use-cases/list-library.ts` (thay `list-my-playlists`) trả mảng mục `{ kind: "playlist" | "artist", id, name, image, subtitle, href, round, at }`; nghệ sĩ: ảnh tròn, phụ đề "Artist"; sắp theo `at` giảm dần. `library-list.tsx` vẽ theo `kind`.

**3 ảnh**:
- [ ] `image-to-webp.ts` nhận tuỳ chọn (tỉ lệ + cạnh tối đa): vuông 800 (avatar / playlist / bìa bài) hoặc 16:9 1600 (cover, about). `uploadImage` nhận `kind`.
- [ ] `/api/upload-url`: đích artist có thêm `kind: "avatar" | "cover" | "about"` (mặc định avatar để tương thích); key cùng thư mục `artists/<id>/`; `current` (DELETE ảnh tạm) kiểm cả 3 key.
- [ ] `artist-input.ts` + `createArtist` / `updateArtist`: nhận `imageKey`, `coverKey`, `aboutKey` (undefined = giữ, null = gỡ); ảnh cũ bị xoá khỏi R2 khi thay / gỡ; `deleteArtist` xoá cả 3 ảnh.
- [ ] `admin-artist-modal.tsx`: 3 ô ảnh có nhãn (Avatar tròn · Cover rộng · About rộng), mỗi ô Choose / Remove.
- [ ] `ProfileView` cho nghệ sĩ: **hero banner** = `cover` (fallback avatar mờ + gradient), tên to đè lên ảnh, "N songs"; hàng Play · Follow · …; khối **About** dùng `about_cover` (fallback avatar). Trang user vẫn dùng bố cục avatar tròn.
- [ ] Nơi khác dùng ảnh nghệ sĩ (thẻ, search, panel Now playing) vẫn dùng **avatar**.

**Test**: `test-follow` (follow / unfollow / lặp lại không lỗi, RLS: không đọc / ghi follow của người khác, xoá nghệ sĩ → cascade, Library có nghệ sĩ + thứ tự); mở rộng `test-admin-artists` (3 ảnh: tạo, thay, gỡ, xoá → R2 sạch, key sai kind / sai nghệ sĩ bị từ chối); `test-pages` (hero + About đúng ảnh, fallback khi chưa có).

## I3. Lưu playlist của người khác + saves + tổng thời lượng (~3h)
- [ ] `use-cases/saved-playlist` + server action `savePlaylist(id)` / `unsavePlaylist(id)`: chỉ playlist public / featured, không phải của mình / chưa là thành viên; lặp lại không lỗi.
- [ ] `save-playlist-button.tsx`: nút "+" tròn (ảnh mẫu thứ 4 Alex gửi) ↔ dấu ✓ xanh khi đã lưu (tooltip "Save to Your Library" / "Remove from Your Library"), optimistic; đặt ở slot `actions` cạnh Play. **Chỉ hiện** khi user không phải thành viên và playlist public / featured (gồm playlist của admin / "Hone").
- [ ] `getPlaylistPage` trả `saved`; Library hiện playlist đã lưu (phụ đề "Playlist • <chủ>"); thành viên + đã lưu → hiện một lần.
- [ ] **Header playlist** (`playlist-header.tsx`): dòng `avatar chủ • N saves • 31 songs, 2 hr 7 min` như ảnh mẫu. `getPlaylistPage` trả thêm `saves` (gọi RPC `playlist_save_count`) và `totalSeconds` (tổng `duration` các bài hiển thị).
- [ ] `use-cases/format-duration.ts` (thuần logic): `formatTotal(seconds)` theo quy tắc ở mục Quyết định; `formatSaves(n)` → `"1 save"` / `"1,362 saves"` / `null` khi 0.
- [ ] Lưu / bỏ lưu xong `refresh()` để số saves trên header cập nhật.
- [ ] (Tuỳ chọn, rẻ) dùng `formatTotal` cho header **Liked Songs** (`liked-header.tsx`) để hai trang giống nhau.
- [ ] Xác nhận chế độ **chỉ nghe**: nút sửa / thêm / xoá bài / Delete không hiện; Server Action sửa vẫn chặn bằng RLS (test).
- [ ] Làm mục "Delete / Remove from Your Library" trong menu "…" của playlist đã lưu (không phải Delete thật).

**Test**: `test-format-duration` (thuần: 0 / 59 s / 60 s / 3599 s / 3600 s / 7620 s → "2 hr 7 min", số nhiều, 1 save / 1,362 saves / 0 → ẩn), `test-saved-playlists` (lưu playlist public / admin OK; private của người khác bị từ chối; của chính mình / đang là thành viên bị từ chối; RLS không thấy lưu của người khác; playlist chuyển private → biến khỏi Library; `playlist_save_count` đếm đúng khi 2 user lưu, giảm khi bỏ lưu, không tính thành viên, trả 0 cho playlist private của người khác và không lộ danh sách người lưu; header hiện đúng saves + tổng thời lượng; xoá playlist → cascade; đã lưu vẫn **không sửa được** bài / thông tin), `test-pages` (nút chỉ hiện đúng chỗ).

---

## Thứ tự & ước lượng (~11h)
1. **I0** migration → Alex chạy `0007`.
2. **I3** (nhỏ nhất, dựng khung Library trộn nhiều loại mục) → 3. **I2** (dùng lại khung Library, thêm ảnh) → 4. **I1** (độc lập, dùng lại đường upload đã tổng quát hoá ở I2).
   Mỗi bước: code → `pnpm lint && pnpm build` → test mới → `pnpm test` → cập nhật `TASKS.md` / `LOG.md` → chờ Alex xem bằng mắt → commit.

## Rủi ro / lưu ý
- Library hiện là 1 truy vấn; thêm 2 nguồn → gom `Promise.all` để không chậm thêm (sidebar nằm trong `<Suspense>` riêng nên không chặn trang).
- Cache Components: mọi action đổi dữ liệu hiển thị phải `refresh()` (như các action hiện có), kể cả Library.
- Cắt ảnh 16:9 trong trình duyệt: ảnh dọc sẽ mất nhiều phần — cân nhắc cho phép chọn vị trí cắt nếu Alex thấy xấu (để sau).
- Mọi thay đổi giao diện **chưa được xem bằng trình duyệt thật** như các phần trước — cần Alex duyệt.
