# TASKS — Spotify-clone (budget 30h)

Mỗi phần có: **Thông tin** (link tới file plan riêng) và **Task** (checkbox). Khi làm: `[ ]` chưa làm · `[~]` đang làm · `[x]` xong (ghi cách verify ở LOG.md).
Tiến độ (2026-12-11): toàn bộ code A–K xong; migration `0001`–`0017` đã chạy. **2026-12-07: bỏ Plan 5 + Suno; dọn nợ code.** **Dự án hoàn thành (2026-12-11):** production chạy ở https://music.honetrade.com với Stripe sandbox; không còn việc mở (xem “Còn lại” cuối file). Backlog: Listen Together, PWA offline, Lossless.

---

## A. Foundation (3h)
**Thông tin:** [plans/foundation-plan.md](plans/foundation-plan.md)
- [x] Bootstrap Next.js + TS + Tailwind
- [x] Dựng cấu trúc clean (domain / use-cases / infra / app)
- [x] Env và Supabase client (server + browser)
- [x] R2 client (presigned upload/get)
- [x] Deploy lên **Vercel** (đổi từ Cloudflare, 2026-12-04): https://hone-music.vercel.app đã chạy; domain `music.honetrade.com` đã gắn, **chờ Alex thêm DNS** + Supabase / R2 CORS (xem H3)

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
- [x] Bỏ trang `/login` và `/signup` (2026-12-04, Alex): đăng nhập / đăng ký chỉ còn là modal. Khách vào trang cần đăng nhập → về `/` với modal tự mở (`/?auth=login&next=…`); link cũ `/login`, `/signup` chỉ còn là chuyển hướng. `/forgot-password` cũng đã bỏ (link cũ → `/?auth=forgot`, modal ở chế độ quên mật khẩu); `/reset-password` và `/auth/*` vẫn là trang (đích của link trong email). Alex thử: mở link mời bằng cửa sổ ẩn danh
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
- [x] Queue panel (nút Queue ở player) có 2 tab: **Queue** (Now playing + Next in queue, bấm để phát ngay, ✕ gỡ bài, Clear queue) và **Recently played** (bài đã nghe của tài khoản, lấy lại thông tin mới nhất từ server qua `/api/tracks?ids=`; bài đã xoá / private của người khác tự biến mất). Lyric và Queue chỉ mở một cái. Không còn trang `/recently-played` riêng và không còn mục Recently played ở Your Library (Alex yêu cầu 2026-12-04). `test-player-store` 18, `test-right-panel-store` 5, `test-tracks-by-ids` 10
- [x] Panel Now playing (nút `MonitorPlay` ở player, bên trái nút micro): ảnh bìa lớn (không có thì dùng ảnh nghệ sĩ), tên bài + nghệ sĩ + tim, thẻ About the artist (ảnh, tên, bio; chỉ bài của nghệ sĩ), thẻ Next in queue (+ Open queue). Ba panel phải (Now playing / Lyrics / Queue) chỉ mở một cái. `test-artist-id` 5, `test-artist-info` 6, `test-right-panel-store` 7
- ~~Chip "Profiles" ở search~~ → bỏ cùng Suno (2026-12-07)
- [x] Panel lyric chạy theo nhạc (nút micro ở player; đọc LRC; dòng đang hát sáng + tự cuộn; bấm dòng để tua; chữ thường hiện nguyên văn) — [plans/lyrics-plan.md](plans/lyrics-plan.md); `test-parse-lrc` 17 + `test-lyrics-read` 6; **chờ Alex xem bằng mắt** (mình chưa mở được giao diện thật)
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
- [x] F1: khung `/admin` + guard + Quản lý user (đổi role, xoá) — `test-admin-users` 13/13; chờ Alex thử bằng tài khoản admin
- [x] F2: Quản lý nghệ sĩ (tạo, sửa, xoá, ảnh lên R2) — xoá nghệ sĩ còn bài: hộp xác nhận (số bài / playlist / like) rồi xoá cả bài + file R2; `test-admin-artists` 34 check; Alex đã thử tạo / xoá
- [x] F3: Quản lý nhạc (thêm, sửa, xoá; lọc theo nghệ sĩ) + upload mp3/m4a (≤ 15 MB, m4a phải faststart) + ảnh bìa lên R2 + Find lyrics (LRCLIB; Synced > Plain > tự nhập) + ô chọn nghệ sĩ dạng popover có tìm kiếm — `test-admin-tracks` 40 check; migration `0004` đã chạy; chờ Alex thử bằng file thật
- [x] F4: Playlist featured cho Home — `/admin/playlists` + công tắc (chỉ playlist public; chủ chuyển private thì tự gỡ), ảnh thẻ = ảnh nghệ sĩ bài đầu tiên (Home + khách); migration `0005` đã chạy; `test-admin-playlists` 17 check; chờ Alex thử

## Hone identity (Alex yêu cầu 2026-12-04)
- [x] Playlist của admin hiện logo + tên "Hone" thay avatar + tên admin (trang chi tiết playlist, trang /user/<admin>, sidebar, tìm kiếm, trang mời) — `0006` đã chạy; `test-hone-identity` 13/13 PASS (2026-12-11) + clean-test-data sạch

## G. Suno AI — **ĐÃ BỎ** (Alex chốt 2026-12-07: không làm Suno; cột `tracks.source='suno'` và bảng `suno_jobs` trong DB cũ để nguyên, không dùng)

## H. Hoàn thiện (3h)
**Thông tin:** [plans/polish-plan.md](plans/polish-plan.md) (bắt đầu 2026-12-04; phần G Suno để sau)
- [~] H1 Tốc độ phát nhạc: `preload="auto"` xong; còn Custom Domain R2 (Alex); prefetch bài kế đã bỏ cùng Plan 5
- [x] H2 Test các luồng chính: `pnpm test` (28 file, 443 check, ALL PASS); còn thử tay của Alex
- [~] H3 Deploy Vercel: bản production chạy ở hone-music.vercel.app; còn DNS `music` (A 76.76.21.21), Supabase Site URL + Redirect URLs, origin trong CORS R2, chọn region hàm gần Supabase
- [x] H4 Đánh bóng UI: xong lyric panel, Queue, Recently played, skeleton khi tải, 404 / trang lỗi, tiêu đề tab; metadata chuẩn production xong (2026-12-04: title / OG / Twitter / robots / sitemap / manifest / icon + title động artist, playlist, user); chip Profiles đã bỏ cùng Suno → H4 xong
- [x] H5 Dọn nợ kỹ thuật (2026-12-07: gộp vào “Dọn nợ 2026-12-07”)

## I. Profile, Follow nghệ sĩ, Lưu playlist (Alex yêu cầu 2026-12-04, ~11h) — **đã làm xong cả 4 phần, chờ Alex test bằng mắt**; `pnpm test` 41 file / 719 check ALL PASS
**Thông tin:** [plans/social-plan.md](plans/social-plan.md). Thứ tự: I0 → I3 → I2 → I1.
- [x] I0 Migration `0007_library.sql` — Alex đã chạy —: `artists.cover_key` / `about_key`, `artist_follows`, `saved_playlists` (+ RLS), hàm đếm `playlist_save_count`, check độ dài `display_name` — Alex chạy trong SQL Editor
- [x] I3 (code xong, lint + build sạch, `test-format-duration` 21 + `test-saved-playlists` 47 check ALL PASS sau khi Alex chạy `0007`; chờ Alex xem bằng mắt) Nút "+" lưu playlist public / của admin vào Library (chỉ nghe, không sửa); Library trộn playlist của mình + đã lưu; header playlist hiện **số saves** + **tổng thời lượng** (`1,362 saves • 31 songs, 2 hr 7 min`)
- [x] I2 (`test-follow` 27 + `test-admin-artists` 44 + `test-artist-input` 25 + `test-cover-image` 13; chờ Alex xem bằng mắt) Nút Follow / Following cạnh Play trên trang nghệ sĩ → nghệ sĩ vào Library; nghệ sĩ có 3 ảnh (avatar, cover, about_cover) + modal admin 3 ô ảnh; hero banner + About dùng ảnh riêng (fallback avatar)
- [x] I1 (`test-profile` 30 + `test-profile-input` 8; chờ Alex xem bằng mắt) Profile user: bỏ bánh răng, ba chấm → popover Edit profile (tên + avatar, upload R2); khối Public Playlists; avatar thật ở menu header

## J. Việc nhỏ chờ làm (Alex ghi 2026-12-04, chưa làm)
- [x] J1 (2026-12-07, cần `0017`) Lỗi: trang **invite playlist** (`/invite/[code]`) không hiện ảnh bìa của playlist (xem `get-invite.ts` + `invite/[code]/page.tsx`)
- [x] J2 (xong ở Plan 6) Chuột phải vào bài hát → popover (Add to queue, Add to playlist), ở mọi danh sách bài (`TrackList`, kết quả tìm kiếm, queue…); dùng lại logic "Add to queue" / popover "Add to playlist" có sẵn của nút ba chấm

## K. Premium (highend) — gói trả phí thật + lớp AI (7 plan chi tiết, Alex duyệt 2026-12-04; **code Plan 1–4, 6, 7 đã xong**, Plan 5 bỏ)
**Mục lục + quyết định + thứ tự:** [plans/premium-plan.md](plans/premium-plan.md). Mỗi plan có file riêng (kiến trúc, SQL, file cần sửa, test, việc của Alex). Đã chốt chung: Stripe **sandbox**; nhạc bản quyền **chỉ Premium** (bucket private + Cloudflare Worker `stream-music.honetrade.com`); Individual $12.9/th, $129/năm; Family $24.9/th, $249/năm (tối đa 4 người); không dùng thử; AI = **OpenAI** (4 biến `AI_*`), không Claude, **không có hạn mức AI**; Suno **làm sau cùng**.
- [x] **Plan 1 — Billing + nhạc bản quyền + Family** ([premium-billing-licensing.md](plans/premium-billing-licensing.md), ≈14h): `0008`/`0009`/`0009b`, Stripe Checkout + Portal + webhook, `/api/stream/[id]`, Worker `hone-stream`, `<PremiumGate>`, 3 bài Premium (Lạ Lùng, Đông kiếm em, In Love)
- [x] **Plan 2 — Thống kê lượt nghe + chia sẻ** ([premium-stats-share.md](plans/premium-stats-share.md), ≈13.5h): `play_events` (≥60s), `share_events` (người đăng nhập mở link `?ref=`), `admin_audit`, hàm `stats_*`, nút Share track / artist, tham số `source`
- [x] **Plan 3 — Search thông minh + gắn mood** ([premium-ai-search.md](plans/premium-ai-search.md), ≈20h): bỏ dấu + lyric + sai chính tả (mọi user), search ngữ nghĩa (mọi user, không credit), `track_ai_tags`, embedding 1536 chiều; backfill 10 bài đã cho phép
- [x] **Plan 4 — Hàng đợi & playlist thông minh** ([premium-smart-queue.md](plans/premium-smart-queue.md), ≈27h): Autoplay, mood queue, Daily Mix, AI Playlist, Release Radar (Free), Blend (người kia phải chấp nhận). **AI DJ đã bỏ**
- [x] **Plan 6 — Giao diện player** ([premium-player-ui.md](plans/premium-player-ui.md), ≈22h): menu bài / chuột phải (= J2), queue kéo thả + Autoplay + chip mood, lyrics toàn màn hình, dịch lyrics, About this song
- [x] **Plan 7 — Admin Analytics + công cụ quản trị + Wrapped trong hồ sơ** ([premium-analytics-wrapped.md](plans/premium-analytics-wrapped.md), ≈22h): không còn AI insight / người nghe nhiều nhất / thẻ chia sẻ
- [x] Kiểm tay Premium (Alex xác nhận xong 2026-12-07): Plan 4 / 6 / 7, billing trong hồ sơ, đổi gói, Family
- [x] **Blend (Plan 4 Bước 7, code xong 2026-12-05, Alex kiểm tay xong 2026-12-07, `0013` đã chạy, `test-blend-db` 38/38 PASS + clean-test-data sạch):** còn kiểm tay (2 tài khoản Premium): bấm **Blend** ở hồ sơ người kia → copy link → người kia mở `/blend/<code>` → Accept → playlist "A + B" có header "NN% match"; người thứ ba mở link thấy 'not valid'; Free thấy nút Blend bị khoá. Còn thiếu (chưa làm): người nhận chưa có thông báo trong app (phải gửi link tay); chưa có nút thu hồi lời mời.
- [x] **Plan 6 — Player UI Premium (code xong 2026-12-05, Alex kiểm tay xong 2026-12-07; [premium-player-ui.md](plans/premium-player-ui.md)):** menu bài chung (chuột phải / “…”) · kéo thả hàng đợi · Autoplay + chip mood + ô gõ mood · lyrics toàn màn hình · thẻ “About this song” · dịch lyrics (Premium, 6 ngôn ngữ, bản dịch lưu chung). **Việc của Alex:** chạy `supabase/migrations/0014_lyrics_translations.sql` trong SQL Editor, rồi `node --env-file=.env.local scripts/test-translate-db.mjs` + `clean-test-data.mjs --fail-if-found` (test-translate-db chưa chạy thật). Còn nợ: dịch lyrics không có hạn mức AI (mỗi cặp bài × ngôn ngữ chỉ tốn AI 1 lần nhờ cache chung); bản dịch không nhớ lựa chọn ngôn ngữ giữa các phiên.
- [x] **Plan 7 — Admin Analytics + công cụ quản trị + Wrapped (code xong 2026-12-05, Alex kiểm tay xong 2026-12-07; [premium-analytics-wrapped.md](plans/premium-analytics-wrapped.md)):** khu admin có GIAO DIỆN RIÊNG (`src/app/(admin)/admin`, sidebar + nghe thử riêng không ghi lượt nghe). Analytics (tổng quan, biểu đồ, top, chi tiết bài / nghệ sĩ / playlist, lịch sử nghe + nhật ký xem), Subscribers (MRR, gói, Families: gỡ thành viên / thu hồi link), Users (cột Premium + link Listening), Playlists → Manage (gỡ thành viên, đặt lại link), Wrapped trong hồ sơ của chính mình (Free rút gọn, Premium đủ bộ). `0016` đã chạy; `test-analytics-admin-wrapped` PASS toàn bộ + clean-test-data sạch. **Còn lại:** Alex kiểm tay (cần nghe vài bài bằng 2 tài khoản để Analytics có số). Khác plan gốc: không có `stats_subscribers` (admin đọc thẳng `subscriptions` qua policy); thu hồi link Family theo CHỦ gia đình (admin không thấy mã mời). Còn nợ: bucket thống kê theo UTC (chưa theo giờ VN); Privacy Policy phải nói admin xem được lịch sử nghe (K15).

- [x] **Dọn nợ 2026-12-07 (Alex: “bỏ Plan 5 và Suno, sửa hết các phần còn lại đang nợ”)** — unit 90 file / 1691 check ALL PASS; **2026-12-11: `0017` đã chạy, `test-debt-db` ALL PASS (Node 24; Node 20 không có WebSocket gốc nên script crash) + clean-test-data sạch; tsc + eslint + build sạch:**
  - J1 ảnh bìa ở `/invite/[code]` (0017: `playlist_invite_preview` trả `cover_key`)
  - Thống kê + Wrapped theo **giờ VN (UTC+7)**: `STATS_TZ` / `STATS_OFFSET_MS` trong `stats-range.ts` + `stats_series` / `user_wrapped` trong 0017; trang admin hiển thị giờ VN
  - Chủ playlist tự **gỡ cộng tác viên + đặt lại link mời** (menu “…” → Manage collaborators; RPC `remove_playlist_member` / `reset_playlist_invite` trong 0017)
  - Blend: **thông báo cho người được mời** (thẻ “X invited you to a Blend” ở Home) + nút **Cancel invite** cho người mời
  - Hàng đợi / mix không còn ngắn khi ít nghệ sĩ (`mmr` `fillShort`); **Daily Mix có bộ nhớ đệm kế hoạch** (khoá user + ngày + danh sách like, hạn 30 phút) → bớt đọc embedding + `match_tracks`
  - Dịch lyrics **nhớ ngôn ngữ** (localStorage); lyrics toàn màn hình bỏ `h-dvh` (chỉ `inset-0`, an toàn hơn trên iOS Safari — chưa thử trên máy thật)
  - Xoá `ai-quota.ts` (không dùng; bảng / RPC trong DB để nguyên)
  - K15 phần code: trang **/terms /privacy /refund** (công khai, link ở sidebar, sitemap; đặt `NEXT_PUBLIC_SUPPORT_EMAIL` để hiện dòng liên hệ), header bảo mật + **CSP Report-Only** (đổi sang enforce sau khi Console production sạch), skip-link
  - `scripts/clean-orphan-uploads.mjs`: dọn file ảnh mồ côi trên R2 (mặc định chỉ liệt kê; `--delete` mới xoá; đã chạy thử: 0 mồ côi)
  - Không phải code, còn lại cho Alex: R2 Custom Domain + CORS (`cache-control`), DMARC Resend, webhook Stripe (sandbox) + env Vercel, `~/package.json` ở thư mục home; chip mood energetic / focus / party / angry cần **gắn tag cho bài** (script gắn mood có sẵn; chạy là ghi dữ liệu thật nên chờ Alex quyết)
- [x] **Cổng production K15** (Alex chốt 2026-12-11: CSP giữ Report-Only, không chuyển enforce) — **Alex chốt 2026-12-11: chỉ chạy Stripe sandbox (không bật live), không Sentry, không Vercel Pro (ở lại Hobby)** nên các mục đó bỏ. Còn: R2 Custom Domain + CORS, DMARC, CSP enforce, a11y. Terms / Privacy / Refund, H5, J1 đã xong
- [x] **Đổi gói có hộp xác nhận (2026-12-11):** trước đây `create_prorations` chỉ cộng phần chênh vào hoá đơn kỳ sau (đổi lên Family không bị trừ ngay) và bấm là đổi luôn. Nay `always_invoice` + `error_if_incomplete` (trừ thẻ ngay, thẻ lỗi thì KHÔNG đổi) và bấm “Switch to…” mở hộp xác nhận: đổi từ gì sang gì, số tiền bị trừ ngay / được ghi có (lấy từ `invoices.createPreview` của Stripe), ngày gia hạn, cảnh báo mất thành viên Family. `test-billing-stripe` 39 check PASS. Alex xem bằng mắt hộp xác nhận sau khi deploy.
- [x] **Cờ Premium ở client tự làm mới (2026-12-11):** `EntitlementLoader` trước chỉ hỏi `is_premium` một lần lúc mở app → thành viên vừa join Family (hoặc vừa đổi gói) vẫn thấy “Premium required” tới khi F5. Nay hỏi lại khi pathname / query đổi và khi tab được focus lại.
- [x] **Nhạc Premium trên production (2026-12-11):** cần đủ `STREAM_BASE_URL` (`https://stream-music.honetrade.com`, không `/` cuối), `STREAM_SIGNING_KEY` (trùng secret Worker `hone-stream`, ≥ 32 ký tự) và `R2_PREMIUM_BUCKET` trên Vercel Production; thiếu `STREAM_BASE_URL` thì `/api/stream/<id>` trả 503 cho mọi người. Kiểm tra nhanh: header CSP của trang phải có `stream-music.honetrade.com` trong `media-src` + `connect-src`. Đã xác nhận Alex nghe được cả tài khoản chủ lẫn thành viên Family.
- [x] **Billing chuyển vào hồ sơ (xong 2026-12-05, Alex kiểm tay xong):** không còn trang `/premium`; gói + thanh toán nằm ở tab **Premium** trong hồ sơ của chính mình (`/user/<id>?tab=premium`), kiểu Spotify: thẻ “Your Premium” (Available subscriptions · Manage · Cancel / Resume) + thẻ “Payment” (Payment history · Payment methods and billing) + Family. Đổi gói làm NGAY TRONG APP (`change-plan.ts`, proration; Portal của tài khoản không bật đổi gói), lịch sử thanh toán đọc từ Stripe (`list-invoices.ts`), Cancel / Payment methods mở thẳng màn tương ứng của Customer Portal (`portal-session.ts`, tự lùi về trang chung nếu Stripe từ chối). `/premium` còn lại chỉ là route redirect cho các nút Upgrade / bookmark cũ (giữ query). Không có “Redeem” (không có mã giảm giá). Tests: `billing-paths`, `billing-stripe` (đã vào test-all).
- **Đã bỏ (2026-12-07):** Plan 5 playback engine (gapless, crossfade, normalize, sleep timer, EQ, prefetch bài kế) và Suno. **Backlog (chưa lên plan):** Listen Together, PWA offline, Lossless

---

## Nợ / việc còn mở (rà soát 2026-12-03)
- **CORS R2 (chặn upload ảnh, cần Alex làm ở dashboard):** thêm `cache-control` vào AllowedHeaders của bucket (hiện chỉ có `content-type`). Xong chạy `node --env-file=.env.local scripts/test-r2.mjs` phải PASS cả 4. Token R2 của app không có quyền sửa CORS.
- Sau khi gắn domain: thêm origin `https://music.honetrade.com` (và `https://hone-music.vercel.app` nếu dùng) vào CORS bucket R2; đổi `pub-*.r2.dev` sang Custom Domain; Supabase Site URL + Redirect URLs.
- Vercel chỉ có biến môi trường ở Production (preview của nhánh khác sẽ không chạy được); ở lại Hobby plan (Alex chốt 2026-12-11, không lên Pro; vì chỉ chạy Stripe sandbox nên chưa thu tiền thật).
- `~/package.json` (+ lockfile) bị ghi đè nhầm ở thư mục home — Next còn cảnh báo "ignored pnpm-lock.yaml in /Users/thanhhai"; Alex chọn "để sau".
- Auth: DMARC cho Resend (mail vào Spam) — Alex tự làm ở Cloudflare DNS.
- ~~Đăng ký tài khoản mới chưa giữ `next`~~ → đã sửa 2026-12-04 (`next` đi theo link xác nhận email → trang Email confirmed → nút Log in quay lại đúng link mời); `test-signup-redirect` 4, `test-safe-next`, `test-guard`. Alex thử bằng email thật.
- ~~Recently played / Recent searches dùng chung giữa các tài khoản~~ → đã tách theo tài khoản 2026-12-04 (khoá `items:<userId>`); dữ liệu cũ (khoá `items`) bị bỏ qua, mất tối đa 20 mục.
- File mồ côi trên R2: còn lại khi upload xong rồi **đóng modal không lưu** (hoặc bấm Remove photo sau khi vừa upload) — file tạm vẫn nằm đó. Chọn file khác thay file tạm thì đã tự xoá (2026-12-04, `DELETE /api/upload-url`); ảnh cũ khi lưu / gỡ / xoá playlist đã được dọn. Đã có `scripts/clean-orphan-uploads.mjs` (mặc định chỉ liệt kê, `--delete` mới xoá).
- ~~Link mời không thu hồi được; chủ chưa gỡ được thành viên~~ → xong ở “Dọn nợ 2026-12-07” (Manage collaborators, `0017`).
- Số bài mỗi playlist ở popover "Add to playlist" đếm từ 1 truy vấn (giới hạn 1000 dòng của PostgREST) — đủ cho hiện tại.

---

## L. Nhạc AI cho user Premium (kie.ai) — Alex yêu cầu 2026-12-11, **code xong, chờ API key + chạy `0018`**
**Thông tin:** [plans/ai-music-plan.md](plans/ai-music-plan.md). Premium **không giới hạn lượt** (chỉ trần 2 job chạy cùng lúc để khỏi cháy credit); Free thấy khoá → dialog nâng cấp; bài riêng tư, lưu về R2 vì kie.ai chỉ giữ file 14 ngày.
- [x] Code: `/ai-music` (form Simple / Custom, danh sách đang tạo, "Your AI songs", xoá bài), mục "AI song" trong menu Create, server actions + route `/api/ai-music/callback` (callback chỉ là tín hiệu, luôn hỏi lại `recordInfo`; có `KIE_WEBHOOK_HMAC_KEY` thì kiểm chữ ký + chống phát lại), Privacy nói rõ mô tả / lời bài được gửi cho nhà cung cấp AI nhạc.
- [x] Test (không DB): `test-ai-music-input`, `test-ai-music-kie`, `test-ai-music-flow` (36 check, đã thử phá cố ý 3 chỗ → test bắt được); route callback thử trên server thật (401 / 200 đúng).
- [ ] **Alex:** (1) lấy key ở kie.ai/api-key → `KIE_API_KEY` trên Vercel + `.env.local` (+ tuỳ chọn `KIE_WEBHOOK_HMAC_KEY`; nên đặt trần chi tiêu theo giờ / ngày cho key trong kie.ai, mỗi bài ≈ $0.06); (2) chạy `supabase/migrations/0018_ai_music.sql`; (3) `node --env-file=.env.local scripts/test-ai-music-db.mjs` + `clean-test-data.mjs --fail-if-found` (test DB chưa chạy thật).
- [ ] **Kiểm lần đầu có key:** tạo thử một bài Simple + một bài Custom, xem job chuyển pending → done, 2 bài phát được; nếu job báo "no audio" thì dạng `recordInfo` thật khác dạng docs mô tả — gửi mình phản hồi thô để chỉnh `kie-task.ts`.
- Giới hạn đã biết: chưa nhìn giao diện `/ai-music` bằng mắt; bài chưa có nút công khai / chia sẻ; chỉ model V6, chưa có extend / cover / stem.

## Còn lại (2026-12-11)
**Không còn việc mở.** Đã xong & kiểm chứng: domain `music.honetrade.com`, Supabase URL, R2 CORS + upload ảnh, Stripe sandbox + webhook + đổi gói có hộp xác nhận, nhạc Premium (`STREAM_*`), Family, a11y.
**Đã bỏ (Alex chốt 2026-12-11):** Stripe live, Sentry, Vercel Pro, DMARC Resend, đổi CSP sang enforce (giữ Report-Only; nếu sau này bật enforce thì tắt Cloudflare Web Analytics trước — script `static.cloudflareinsights.com/beacon.min.js` do Cloudflare tự chèn vì record `music` bật proxy), R2 Custom Domain (tuỳ chọn).
**Backlog (chưa lên plan):** Listen Together, PWA offline, Lossless.
**Chạy script Node ≥ 22** (`.nvmrc` = 22; máy có `~/.nvm/versions/node/v24.19.0`). `test-hone-identity` cần `next build && next start -p 3100`.
