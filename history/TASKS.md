# TASKS — Spotify-clone (budget 30h)

Mỗi phần có: **Thông tin** (link tới file plan riêng) và **Task** (checkbox). Khi làm: `[ ]` chưa làm · `[~]` đang làm · `[x]` xong (ghi cách verify ở LOG.md).
Tiến độ (rà soát 2026-12-03): A–E xong (trừ deploy Cloudflare); còn F (Admin), G (Suno), H (hoàn thiện) + các mục nợ cuối file.

---

## A. Foundation (3h)
**Thông tin:** [plans/foundation-plan.md](plans/foundation-plan.md)
- [x] Bootstrap Next.js + TS + Tailwind
- [x] Dựng cấu trúc clean (domain / use-cases / infra / app)
- [x] Env và Supabase client (server + browser)
- [x] R2 client (presigned upload/get)
- [ ] Deploy khung rỗng lên Cloudflare (chờ chốt cách deploy + đăng nhập Cloudflare)

## B. Database (2h)
**Thông tin:** [plans/database-plan.md](plans/database-plan.md)
- [x] Schema: profiles, artists, tracks, playlists, playlist_tracks, likes, suno_jobs (`0001_init.sql` đã chạy)
- [x] RLS cho user và admin (`scripts/test-rls.mjs`: 50/50 pass)
- [x] Trigger tạo profile khi đăng ký (test pass)
- [x] Seed dữ liệu mẫu (`seed.sql` đã chạy: 2 nghệ sĩ + 3 bài demo, dùng mp3 SoundHelix; nhạc thật lên R2 làm ở phần F)
- [x] Migration `0002_playlist_collab.sql` + `0003_member_edit_details.sql` (playlist cộng tác) — đã chạy

## C. Auth (3h)
**Thông tin:** [plans/auth-plan.md](plans/auth-plan.md)
- [x] Đăng ký / đăng nhập email (Alex đã thử: OK)
- [x] Đăng nhập Google (Alex đã thử: OK)
- [x] Quên mật khẩu + SMTP Resend (email có gửi nhưng vào Spam; xem LOG)
- [x] Guard route (user / admin) — `scripts/test-guard.mjs` 12/12 pass
- [x] **Bug (đã sửa):** Google không hiện hộp chọn tài khoản → thêm `prompt=select_account`; `test-auth-signup` xác nhận Supabase chuyển tham số này sang accounts.google.com. **Alex bấm thử lại bằng trình duyệt thật.**
- [x] **Chốt (đã kiểm tra):** Confirm email đang BẬT (email mới không đăng nhập được khi chưa xác nhận); đăng ký lại bằng email đã có tài khoản không báo lỗi (không lộ email), không tạo tài khoản trùng, mật khẩu của người đăng ký lại không vào được tài khoản cũ, chủ tài khoản vẫn đăng nhập bình thường (`test-auth-signup` 9/9). Việc Google và mật khẩu cùng email gộp 1 user là hành vi mặc định của Supabase khi cả hai email đã xác minh — chưa tự chạy được (cần Google thật), Alex thử: đăng ký email rồi Continue with Google cùng email, xem có cùng 1 tài khoản.

## D. UI + Player (6h)
**Thông tin:** [plans/player-plan.md](plans/player-plan.md)
- [x] Layout Spotify (sidebar / main / player bar) — Alex duyệt
- [x] Player toàn cục (play, pause, next, prev, seek, volume, shuffle, repeat) — Alex nghe thử OK; `test-player-store` 11/11
- [x] Trang Home (playlist của user, featured, nghệ sĩ — dữ liệu thật)
- [x] Trang Artist + trang user `/user/[id]` — Alex duyệt (Popular + See more, Discovered on, About, Fans also like)
- [x] Search — `/search` (top result, Featuring, chip lọc) + popover gợi ý ở header, chỉ tìm khi Enter, Recent searches (IndexedDB, tối đa 20) — Alex xác nhận "done"
- [x] Thanh player ẩn khi chưa có bài; **nhớ bài đang nghe + thời điểm** (IndexedDB, mỗi tài khoản một bản) — `test-playback-state` 17/17; Alex xác nhận OK
- [ ] Còn mở (làm sau nếu còn giờ): Queue panel, Recently played (trang), chip "Profiles" ở search, panel "Now playing" bên phải
- [x] Dọn: đã xoá `/dev/player` + `dev-demo-queue.tsx`

## E. Playlist (3h → thực tế ~6h vì thêm playlist cộng tác)
**Thông tin:** [plans/playlist-plan.md](plans/playlist-plan.md)
- [x] E0: DB playlist cộng tác (`0002`, `0003`) — thành viên, link mời, rời/xoá, thành viên sửa được chi tiết
- [x] E1: Create popover → "My Playlist #n" → `/playlist/[id]` + sidebar theo thành viên
- [x] E2: menu "…" (Edit details, Delete/rời, Make private/public, Share) + modal Edit details — Alex thử OK
- [x] E3: panel Add (trượt từ phải, Recently played → tìm bài) + Remove from this playlist — Alex thử OK
- [x] E4: link mời `/invite/<code>` + Join + nút copy link; đăng nhập xong quay lại link mời — Alex thử OK bằng 2 tài khoản
- [x] E5a: Liked Songs (`/liked`) + tim ở dòng bài / thanh player
- [x] E5b: ảnh bìa playlist trên R2, tự chuyển WebP (cắt vuông, ≤800px) trước khi upload — R2 đã có ảnh Alex upload thật
- [x] E6: bảng bài kiểu Spotify (# · Title · Date added · ⏱, không cột Album)
- [x] E7: tim → popover "Add to playlist" (chọn nhiều playlist, New playlist = tên + ảnh của bài) — `test-save-track` 14/14
- [x] Recently played (localforage, tối đa 20) cho panel Add

## F. Admin (7h)
**Thông tin:** [plans/admin-plan.md](plans/admin-plan.md)
- [ ] Quản lý user
- [ ] Quản lý nghệ sĩ (tạo, sửa, xoá)
- [ ] Quản lý nhạc theo nghệ sĩ (thêm, sửa, xoá)
- [ ] Upload nhạc + ảnh bìa lên R2
- [ ] Playlist featured cho Home (admin bật `is_featured`)

## G. Suno AI (4h)
**Thông tin:** [plans/suno-plan.md](plans/suno-plan.md)
- [ ] Form generate
- [ ] Gọi API Suno (bên thứ ba)
- [ ] Webhook nhận kết quả, lưu vào R2
- [ ] Hiện bài AI trong thư viện user + công tắc private/public

## H. Hoàn thiện (3h)
**Thông tin:** [plans/polish-plan.md](plans/polish-plan.md)
- [ ] Đánh bóng UI cho giống Spotify
- [ ] Tối ưu tốc độ
- [ ] Test các luồng chính
- [ ] Deploy production

---

## Nợ / việc còn mở (rà soát 2026-12-03)
- Deploy Cloudflare (A): chưa làm. Khi deploy: thêm origin `music.honetrade.com` vào CORS bucket R2 + đổi `pub-*.r2.dev` sang Custom Domain; cập nhật `NEXT_PUBLIC_SITE_URL` + Redirect URLs trong Supabase.
- `~/package.json` (+ lockfile) bị ghi đè nhầm ở thư mục home — Next còn cảnh báo "ignored pnpm-lock.yaml in /Users/thanhhai"; Alex chọn "để sau".
- Auth: DMARC cho Resend (mail vào Spam) — Alex tự làm ở Cloudflare DNS.
- Đăng ký tài khoản mới chưa giữ `next` (người được mời đăng ký xong phải mở lại link mời).
- Recently played / Recent searches đang dùng chung cho mọi tài khoản trên cùng trình duyệt (now-playing + tim đã tách theo tài khoản).
- File mồ côi trên R2: upload ảnh bìa rồi huỷ modal thì file vẫn nằm đó (ảnh cũ khi thay/gỡ/xoá playlist đã được dọn). Cần job dọn nếu thành vấn đề.
- Link mời không có cách thu hồi / tạo lại; chủ chưa gỡ được thành viên khác.
- Số bài mỗi playlist ở popover "Add to playlist" đếm từ 1 truy vấn (giới hạn 1000 dòng của PostgREST) — đủ cho hiện tại.
