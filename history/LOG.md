# LOG — quyết định và thảo luận

## 2026-12-03
**Mục tiêu:** app stream nhạc UI giống Spotify, hoàn thành trong 30h, code sạch và ngắn.

**Phạm vi**
- User: đăng ký/đăng nhập/quên mật khẩu (Google + email), playlist CRUD, thêm/bỏ nhạc, tạo nhạc AI bằng Suno.
- Admin: quản lý user, nghệ sĩ, nhạc theo nghệ sĩ (thêm/sửa/xoá).

**Đã chốt**
- Stack: Next.js (App Router) + TypeScript + Tailwind, Clean Architecture gọn (domain / use-cases / infra / app), Server Actions, Zustand cho player.
- Dữ liệu cơ bản: toàn bộ ở Supabase (Auth, Postgres + RLS, role ở `profiles.role`).
- Nhạc + media: Cloudflare R2, admin tự upload (presigned URL).
- Email: Supabase Auth + SMTP Resend. Domain + hosting: Cloudflare free.
- Suno: API bên thứ ba + webhook (không có API chính thức).
- UI: web desktop trước, mobile làm sau nếu còn thời gian.
- Khung 30h chia 8 phần A–H, xem `TASKS.md`. Chi tiết từng task bàn sau.

**Việc bạn cần chuẩn bị khi tới bước tương ứng:** Supabase URL/keys, Google OAuth client, Resend key + verify domain, R2 bucket + keys, key Suno wrapper.

**Tiếp theo:** thảo luận chi tiết task phần A.

## Phần A — Foundation (làm xong trừ deploy)
- Scaffold Next 16.5 + React 19 + Tailwind 4 + pnpm; thêm supabase-js, @supabase/ssr, zustand, aws-sdk (R2 qua S3 API).
- Cấu trúc: `src/{domain,use-cases,infra,components}`; `infra/supabase/{browser,server}.ts` (server có `supabaseAdmin` bypass RLS), `infra/r2.ts` (presignUpload/presignRead/publicUrl), `src/proxy.ts` refresh session (Next 16 đổi tên middleware -> proxy), `.env.example`.
- Verify: `pnpm build` và `pnpm lint` pass (env giả); trang chủ là shell Spotify rỗng.
- Chưa làm: deploy Cloudflare (cần chốt OpenNext/Workers và đăng nhập wrangler).
- **Sự cố:** `pnpm add` lần đầu chạy khi `hone/` chưa có package.json nên đã ghi đè dependency trong `~/package.json` (đang là @xotiny/preact 1.0.15 -> 5 gói của app này) cùng `~/pnpm-lock.yaml` và `~/node_modules`. Chưa khôi phục được (lệnh bị chặn); chờ Alex quyết định.

## Phần B — Database: chốt thiết kế (2026-12-03)
- Suno dùng chung `tracks`; chặn xoá nghệ sĩ còn nhạc; playlist sắp theo `added_at`; có Liked Songs (`likes`).
- Bài Suno private mặc định, user bật public → hiện ở profile `/user/[id]` (giống trang nghệ sĩ, dùng chung component).
- Playlist có `is_public` (chia sẻ bằng link) và `is_featured` (admin, hiện ở Home). Không làm "lưu playlist người khác" ở bản đầu.
- `*_key` là đường dẫn file trong R2, URL ghép từ `R2_PUBLIC_URL`.
- Đã viết `supabase/migrations/0001_init.sql` + `seed.sql`. **Chưa chạy** trên Supabase (cần project + SQL Editor/CLI). Phần F tăng 1h (playlist featured), giữ tổng 30h bằng cách bỏ "lưu playlist".

## Phần B — Database: đã chạy và test
- Alex chạy `0001_init.sql` trên Supabase. `node --env-file=.env.local scripts/test-rls.mjs` (tạo 2 user thật, kiểm RLS/trigger/constraint, rồi tự dọn): **23/23 PASS**, không còn dữ liệu test.
- Seed chưa chạy (key R2 giả, chưa có bucket) — để khi làm phần F/R2.
- **Node:** supabase-js 2.120 cần WebSocket gốc → Node 20 lỗi khi tạo client. Thêm `.nvmrc` (22) + `engines >=22`. Máy có sẵn Node 24 qua nvm: chạy `nvm use` trước `pnpm dev`/test (shell mặc định đang là 20.19).

## Phần C — Auth (2026-12-03)
- Alex đã cấu hình: Google provider, Custom SMTP Resend, URL Configuration, bật Confirm email. Domain app: `music.honetrade.com` (local: `http://localhost:3000`, biến `NEXT_PUBLIC_SITE_URL`).
- Code: `src/app/(auth)/{login,signup,forgot-password,reset-password}`, server actions ở `(auth)/actions.ts`, form dùng chung `components/AuthForm.tsx`, `app/auth/callback/route.ts` (đổi code → session, chặn open-redirect), guard trong `src/proxy.ts` (chưa login → /login; /admin chỉ role admin; đã login vào /login → /).
- `next.config.ts` có `cacheComponents: true` → mọi chỗ đọc cookies/session phải nằm trong `<Suspense>` (xem `UserBox`).
- Verify: lint + build pass; `scripts/test-guard.mjs` (session thật, server prod) 10/10 pass.
- **Chưa verify:** luồng Google và email thật (đăng ký, xác nhận, quên mật khẩu) cần Alex thử tay — link email mở ở trình duyệt khác với nơi bấm yêu cầu sẽ lỗi do PKCE.
- Chưa làm: trang sửa `display_name`/avatar.

- Quy ước: tên file luôn kebab-case (đổi `AuthForm.tsx` → `auth-form.tsx`, `UserBox.tsx` → `user-box.tsx`); build + lint vẫn pass.

## Phần C — kết quả Alex thử (2026-12-03)
- Email signup/login: OK. Google login: OK.
- Dev overlay "Blocking Route / Date.now() while prerendering" (từ supabase auth-js `__loadSession`): do `cacheComponents` + `partialPrefetching` coi phần đọc session là prefetch được. Sửa: `await connection()` đầu `UserBox`. Chưa xác nhận trên trình duyệt (extension Chrome không kết nối) — chờ Alex reload.
- Reset password: UI báo thành công nhưng không có email → đang điều tra (xem câu hỏi gửi Alex).

- Reset password: email **có gửi nhưng vào Spam** (không phải lỗi code). Thông báo trên form giờ nhắc kiểm tra Spam. Cải thiện lâu dài: kiểm tra SPF/DKIM/DMARC của domain gửi trong Resend + Cloudflare DNS, đặt sender name/nội dung template rõ ràng.
- Hành vi mới: xác nhận email đăng ký → callback đăng xuất tab hiện tại (scope local) → `/auth/verified`; đặt lại mật khẩu xong → đăng xuất → `/auth/password-updated`. Cả hai trang báo thành công, nói có thể tắt tab và đăng nhập lại, có nút "Đăng nhập". Google OAuth vẫn vào `/` như cũ.
- Test: `scripts/test-guard.mjs` 12/12 pass (thêm 2 trang trên mở được khi chưa đăng nhập). Luồng bấm link email thật chưa test được tự động (PKCE cần trình duyệt) — Alex thử tay.

## Phần D — bước 1: layout (2026-12-03)
- Quyết định: icon **Phosphor** (`@phosphor-icons/react/dist/ssr`, MIT); font **Figtree** (gần Circular nhất); không dùng logo/tên Spotify (thương hiệu **Hone**). Màu: nền #000, panel #121212, elevated #1f1f1f, hover #2a2a2a, muted #b3b3b3, brand #1ed760 (token trong `globals.css`).
- Cấu trúc: route group `(app)` có shell (header + sidebar + main + player bar); `(auth)` không có shell. Component: `app-header`, `logo`, `user-menu` (dropdown `<details>`, đăng xuất), `sidebar`, `library-list` (Liked Songs + playlist của user, query ở `use-cases/list-my-playlists.ts`), `player-bar` (tĩnh).
- Lưu ý `cacheComponents`: component đọc session phải `await connection()` và nằm trong `<Suspense>`.
- Chưa có: `/search`, `/liked`, `/playlist/[id]` (link đã trỏ tới), nút "+" tạo playlist chưa nối (phần E). Làm từ trí nhớ về Spotify, **chưa so với ảnh thật**; chưa xem được bằng trình duyệt (extension Chrome không kết nối).
- R2 bucket chưa tạo, chưa có mp3 thử → bước 2 (player) dùng URL mp3 miễn phí để test.

## Phần D — chỉnh layout theo ảnh Spotify của Alex (2026-12-03)
- Ảnh tham chiếu là Spotify desktop, ~1.5x. Đo: ô search ~474px (khớp), header ~56px (đổi h-14), sidebar ~352px (w-[22rem]), item thư viện 48px tile, card Home 180px có padding 12px (ảnh ~156), gap giữa các panel 8px.
- Đã chỉnh: sidebar (Your Library + nút Create + Expand, chip Playlists/Artists, hàng search + Recents, "Playlist • <tên chủ>", Liked Songs có ghim xanh), vùng giữa (chip All/Music, lưới truy cập nhanh 4 cột, hàng card "Featured playlists", "Artists" ảnh tròn, "Show all"), player bar thêm fullscreen.
- Home đã nối dữ liệu thật: `list-my-playlists`, `list-featured-playlists`, `list-artists`; ảnh qua `infra/media.ts` (`mediaUrl`, trả null nếu chưa có R2_PUBLIC_URL → hiện khối xám). `publicUrl` cũ trong `r2.ts` được thay bằng `mediaUrl`.
- Đổi chữ giao diện shell sang tiếng Anh cho khớp ảnh (auth vẫn tiếng Việt — chờ Alex quyết định ngôn ngữ).
- Chưa làm (có trong ảnh): panel "Now playing" bên phải, chuông/bạn bè trên header, tab Podcasts/Audiobooks/Albums, nút browse trong ô search.

## Quyết định ngôn ngữ + lược bỏ UI (2026-12-03)
- **Toàn bộ giao diện tiếng Anh** (kể cả auth, thông báo form, `<html lang="en">`). Chat/tài liệu history vẫn tiếng Việt.
- Lược bỏ phần UI Spotify không thuộc tính năng: nút Expand, chip Playlists/Artists, hàng search+Recents trong sidebar, chip All/Music ở Home, "Show all", nút Queue và Fullscreen ở player, icon ghim ở Liked Songs. Header chỉ còn logo / Home / search / avatar.
- Giữ lại: Create (phần E), shuffle/repeat (phần D bước 2), volume.

## Phần D — bước 2: player toàn cục (2026-12-03)
- `stores/player-store.ts` (Zustand: queue, index, playing, volume, shuffle, repeat off/all/one; `next(auto)` dừng khi hết hàng đợi + repeat off). `components/player-bar.tsx` giữ một thẻ `<audio>` nằm trong layout `(app)` nên chuyển trang không ngắt nhạc; có seek, volume, mute, hiện cover + tên bài + nghệ sĩ, Media Session (phím media). `components/slider.tsx` + CSS `.slider` kiểu Spotify (trắng, hover xanh + nút tròn).
- `domain/types.ts`: thêm `PlayerTrack` (đã resolve URL). Bài hát từ DB sẽ được map sang `PlayerTrack` ở bước 3 (trang Artist/Playlist).
- Trang thử tạm: `/dev/player` (3 mp3 SoundHelix, chỉ chạy ở dev, production trả 404) — **xoá khi đã có nhạc thật**.
- Verify: `scripts/test-player-store.mjs` 11/11 pass (Node >= 22.18); lint + build pass. **Chưa nghe thử** audio thật trong trình duyệt (extension Chrome không kết nối) → Alex thử.
- Bỏ qua: panel Now playing bên phải (optional, để sau nếu còn giờ).

## Phần D — bước 3: trang Artist + User (2026-12-03)
- `/artist/[id]` và `/user/[id]` dùng chung `profile-view.tsx` (banner ảnh + tên + nút Play xanh) và `track-list.tsx` (client: số thứ tự → icon play khi hover, bài đang phát tô xanh, bấm bài = phát cả danh sách làm hàng đợi, nút Play lớn bật/tắt). Use-case: `get-artist-page`, `get-user-page`, `to-list-track`. Domain: `ListTrack`.
- `mediaUrl` giữ nguyên URL tuyệt đối (http…) để seed/test dùng mp3 mẫu khi chưa có R2; key R2 thật vẫn ghép với `R2_PUBLIC_URL`.
- `notFound()` trong trang stream qua Suspense trả HTTP 200 nhưng hiện trang not-found + noindex (hành vi của Next + cacheComponents) — chấp nhận vì cả app yêu cầu đăng nhập.
- `seed.sql` viết lại idempotent (id cố định, `on conflict do nothing`), dùng URL SoundHelix. **Chưa chạy** trên Supabase của Alex — Alex dán vào SQL Editor để thấy nghệ sĩ/bài mẫu ở Home.
- Verify: `scripts/test-pages.mjs` 9/9 pass (artist/user, ẩn bài private, not-found, chưa đăng nhập → /login; tự dọn dữ liệu); lint + build pass. Chưa xem bằng mắt.

## Phần D — trang Artist theo ảnh Alex (2026-12-03)
- Header: căn giữa theo chiều dọc với ảnh, tên lớn (clamp 3–6rem), bỏ nhãn "Artist"/verified/monthly listeners (không có dữ liệu); dòng phụ "N songs".
- Thứ tự khối: nút Play xanh → **Popular** (5 bài, "See more" → tối đa 10, bỏ cột lượt nghe/nút +/menu ...) → **Discovered on** (playlist `is_featured` của admin có chứa bài của nghệ sĩ) → **About** (ảnh nghệ sĩ làm nền + bio, chỉ hiện khi có bio) → **Fans also like** (các nghệ sĩ khác, không "Show all").
- Trang `/user/[id]` dùng chung nhưng chỉ có header + "Songs" (không có 3 khối dưới).
- Quy ước: "playlist của admin" = playlist `is_featured` (chỉ admin bật được). Popular tạm sắp theo bài mới nhất vì chưa có số lượt nghe; sau này nếu làm Recently played/`play_history` thì có thể xếp theo lượt phát thật.
- Chưa làm: nút play xanh hiện khi hover card; nút +/menu trong từng dòng bài (thuộc Liked Songs/Playlist ở phần E).
- Verify: `scripts/test-pages.mjs` 14/14 pass (thêm kiểm 4 khối mới, lọc featured, loại chính nghệ sĩ khỏi Fans also like); lint + build pass.

- Player bar: tên nghệ sĩ dưới tên bài là link (hover gạch chân) tới `/artist/[id]` (bài nhạc admin) hoặc `/user/[id]` (bài Suno). `PlayerTrack` có thêm `artistHref`; `toListTrack(row, artist, artistHref)`. Khi làm trang playlist (phần E) mỗi bài phải tự tính href theo `artist_id`/`owner_id`.

## Phần D — bước 4: Search (2026-12-03)
- `use-cases/search.ts`: tìm theo tên (`ilike`, escape `% _ \`) trên tracks (10), artists (20), playlists (20); RLS tự lọc (không lộ bài private/playlist riêng của người khác). Bài Suno hiện tên chủ bài, link `/user/[id]`.
- `/search?q=`: nhóm Songs (dùng `TrackList` → phát được), Artists (ảnh tròn), Playlists; rỗng → "No results found for ..."; chưa có q → gợi ý.
- `search-box.tsx` (client) thay form ở header: **chỉ tìm khi bấm Enter** (`router.push`), giữ lại giá trị khi tải lại. (Ban đầu là tìm khi gõ + debounce 300ms, Alex yêu cầu bỏ.)
- Verify: `scripts/test-pages.mjs` 22/22 pass; lint + build pass.
- Phần D còn lại: Alex xem lại toàn bộ UI → đóng phần D.

## Phần D — Search theo ảnh Spotify của Alex (2026-12-03)
- Trang `/search?q=&type=`: chip lọc **All / Songs / Artists / Playlists** (bỏ Albums, Podcasts, Audiobooks, Genres; chưa có **Profiles** vì sẽ lộ danh bạ toàn bộ user — nếu muốn thì chỉ liệt kê user có bài public).
- Chế độ All: **top result** (thẻ lớn: ảnh, tên, nhãn "Artist" / "Song • nghệ sĩ" / "Playlist • chủ", nút play xanh; bấm thẻ → trang chi tiết) → nếu top là nghệ sĩ thì có hàng **"Featuring <tên>"** (playlist featured chứa bài của họ) → danh sách gộp bài / playlist / nghệ sĩ có **nhãn loại**. Bấm bài = phát.
- Xếp hạng: trùng hẳn tên → bắt đầu bằng → chứa; hòa thì artist > song > playlist. Top result playlist chưa có nút play (đợi phần E).
- Bỏ: Follow/Following, dấu ⊕, menu "…" (chưa có tính năng).
- Refactor: `play-button.tsx` dùng chung (TrackList + top result), `list-featuring-playlists`, `list-artist-tracks`; `TrackList` có `max`, `CardRow` có `wrap`.
- Verify: `scripts/test-pages.mjs` 31/31 pass; lint + build pass.
- Top result là nghệ sĩ → ngay dưới "Featuring …" liệt kê luôn các bài của nghệ sĩ (tối đa 10, nhãn Song, bấm phát), rồi mới tới các kết quả còn lại (loại trùng). Test 32/32 pass.
- Ô search trống + Enter: không làm gì (không chuyển trang, vẫn focus).

## Phần D — popover gợi ý ở ô search (2026-12-03)
- `search-box.tsx`: nút **X** xoá nhanh khi có chữ (giữ focus). **Popover** dưới ô: gõ → gợi ý bài / nghệ sĩ / playlist (tối đa 8, debounce 200ms, không có dòng gợi ý chữ, không có thanh hướng dẫn phím); ô trống → **Recent searches** (bài + nghệ sĩ + playlist đã chọn trước đó, tối đa 10, có nút X xoá từng mục).
- Chọn mục: bài → phát luôn (queue 1 bài); nghệ sĩ / playlist → chuyển trang; đều được lưu vào recent (localStorage `hone:recent-searches`, theo từng trình duyệt — chưa đồng bộ theo tài khoản).
- Bàn phím: ↑ ↓ chọn, Enter mở mục đang chọn (không có mục chọn → tìm đầy đủ; ô trống → không làm gì), Esc đóng; click ngoài đóng.
- Backend: `GET /api/suggest?q=` → `suggest()` trong `use-cases/search.ts` (tách `findHits` dùng chung với trang kết quả). Đi qua guard đăng nhập của proxy.
- Verify: `scripts/test-pages.mjs` 37/37 pass (suggest: đủ 3 loại, ≤ 8, không lộ bài private, bài mang track phát được, rỗng → [], chưa đăng nhập → /login); lint + build pass. **Chưa thử tương tác trong trình duyệt** (X, popover, phím) → Alex thử.

## Phần D — popover search: loading + play khi hover (2026-12-03)
- Gõ chữ → popover mở **ngay**, hiện 5 dòng **skeleton** (animate-pulse) trong lúc chờ `/api/suggest` (không còn hiện kết quả cũ của từ khoá trước); lỗi mạng → "No results".
- Rê chuột (hoặc ↑ ↓ chọn) vào mục phát được → **icon play ở giữa ảnh** (lớp tối mờ; tròn cho nghệ sĩ). Bấm = phát luôn: bài → phát bài đó; nghệ sĩ → phát các bài của họ qua `GET /api/tracks?artist=<id>` (`get-artist-queue`) và **không** chuyển trang; bấm phần còn lại của dòng thì như cũ (nghệ sĩ/playlist → chuyển trang). Playlist chưa có play (đợi phần E, sẽ thêm `/api/tracks?playlist=`).
- Verify: `test-pages.mjs` 41/41 pass (thêm 4 test `/api/tracks`); lint + build pass. Chưa xem skeleton/hover bằng mắt → Alex thử.

## Phần D — Recent searches: quy tắc mới + IndexedDB (2026-12-03)
- Bấm nút play trong popover → phát nhạc, **popover vẫn mở** (và giữ focus). Bấm vào dòng: bài → phát rồi đóng; nghệ sĩ/playlist → chuyển trang.
- **Chỉ lưu recent khi PHÁT**: nút play của bài / nghệ sĩ trong popover (kể cả bấm dòng bài), hoặc nút play của **top result** ở trang search (mình hiểu "bài hát đầu tiên trong page search" = top result). Chuyển trang / bỏ qua thì không lưu.
- Tối đa **20** mục, mới nhất trước, không trùng (cùng loại + id). Cuối popover Recent có nút **"Clear recent searches"**; mỗi mục vẫn có X xoá riêng.
- Lưu bằng **localforage (IndexedDB)** thay localStorage: `stores/recent-searches.ts` (`getRecents/addRecent/removeRecent/clearRecents`). `PlayButton` có prop `onPlay`; `recent-play-button.tsx` dùng cho top result. Dữ liệu cũ trong localStorage (`hone:recent-searches`) không còn được đọc.
- Verify: `scripts/test-recent-searches.mjs` 7/7 pass (fake-indexeddb, devDependency): thứ tự, dedupe, tối đa 20, xoá, clear; `test-pages` + `test-guard` pass (SSR không lỗi với localforage); lint + build pass. Chưa thử tương tác trong trình duyệt.

## Phần E — Playlist: chốt đặc tả + chuẩn bị DB (2026-12-03)
- Alex gửi ảnh Spotify: Create → popover (chỉ Playlist) → "My Playlist #n"; trang detail; modal Edit details; "…" (Edit details / Delete / Make private-public / Share); icon user+ = copy link mời; Add → panel phải "Add to playlist" (mặc định = bài đã nghe gần đây, tối đa 20, localforage). Chi tiết: `plans/playlist-plan.md`.
- Quy tắc xoá: còn thành viên khác → chỉ rời; chỉ 1 thành viên → xoá vĩnh viễn.
- Đã viết `supabase/migrations/0002_playlist_collab.sql` + thêm 17 test collab vào `scripts/test-rls.mjs`. **Chưa chạy** (cần Alex chạy SQL).
- Đã làm xong phần không phụ thuộc DB: `stores/recently-played.ts` (ghi từ `player-bar` khi bài bắt đầu phát); test 10/10 pass (fake-indexeddb); lint + build pass.
- Quyết định mặc định (có thể đổi): playlist mới private; thành viên chỉ thêm/bỏ bài, chủ mới sửa thông tin; ảnh bìa chờ R2.

## Phần E — E1: Create + trang playlist + sidebar (2026-12-03)
- Migration 0002 đã chạy; `test-rls.mjs` 40/40 pass (gồm 17 test cộng tác: mã mời không lộ ở playlist public, join/leave, chuyển quyền chủ, xoá vĩnh viễn khi còn 1 người, không xoá trực tiếp).
- `create-menu.tsx`: nút Create (đổi thành X khi mở) → popover chỉ có "Playlist" → server action `createPlaylist` (`(app)/playlist/actions.ts`): tên `My Playlist #(số playlist mình làm chủ + 1)`, private, rồi `revalidatePath('/', 'layout')` + chuyển tới `/playlist/[id]`. Popover tự đóng khi đổi route (so sánh pathname lúc mở, không dùng effect).
- `/playlist/[id]`: `playlist-header.tsx` (ảnh bìa/placeholder, "Public/Private Playlist", tên lớn, mô tả, avatar + tên thành viên "and N more", "• N songs") + `TrackList` (đã có `all`, heading tuỳ chọn). `get-playlist-page` dùng `resolveTracks` (mới, trong `to-list-track.ts`). Playlist không tồn tại / private của người ngoài → not-found. Bài bị RLS ẩn (Suno private của người khác) bị bỏ qua.
- Sidebar/Home: `listMyPlaylists` giờ theo **thành viên** (`playlist_members`), dòng phụ "Playlist • <tên chủ>", có ảnh bìa nếu có; Liked Songs ghi tên mình.
- `usePathname` phải nằm trong `<Suspense>` (cacheComponents) → CreateMenu bọc Suspense trong sidebar.
- Chưa có: nút Add / Name & details / "…" / user+ / panel Add (E2–E4), `/liked`. Action `createPlaylist` chưa test tự động được (cần trình duyệt) → Alex bấm thử.

## Phần E — E2: menu "…", modal Edit details, Delete/rời, Share (2026-12-03)
- Server actions (`playlist/actions.ts`): `updatePlaylist` (kiểm tra bằng `use-cases/playlist-input.ts`: tên bắt buộc ≤100, mô tả ≤300; RLS chỉ chủ sửa được → 0 dòng thì báo "Only the playlist owner can edit it"), `deletePlaylist` (gọi RPC `leave_playlist`, rồi về `/`).
- `playlist-actions.tsx`: nút "…" (menu: Edit details, Delete — chỉ chủ/thành viên tương ứng; Make private/public — chỉ chủ; Share — ai cũng có, copy `/playlist/[id]`) + hộp xác nhận Delete (còn người khác: "You'll leave…", chỉ mình: "permanently delete") + toast.
- `edit-playlist-modal.tsx`: tên, mô tả, Make private/public, Save; ảnh bìa hiện placeholder + ghi "Cover photos are coming soon" (chờ R2).
- `hooks/use-dismiss.ts` dùng chung (bấm ngoài / Esc) cho Create menu, "…" menu, modal. `TrackList` nhận prop `actions` đặt cạnh nút Play.
- Test: `test-playlist-input.mjs` 6/6; `test-pages` có thêm kiểm tra cờ isOwner/isMember/memberCount; test-guard pass; lint + build pass. Các action cần session trình duyệt → Alex bấm thử.

## Phần E — E3: panel Add + gỡ bài (2026-12-03)
- `add-panel.tsx` (cột phải, animation `slide-in`, đặt trong layout bọc Suspense) điều khiển bằng `stores/add-panel-store.ts` (playlistId đang mở; tự ẩn khi rời trang đó). `song-picker.tsx` dùng chung cho panel và mục "Let's find something for your playlist": ô trống → Recently played (localforage), gõ → `/api/suggest?kind=songs` (debounce 250ms, `suggestSongs`, findHits bỏ query có limit 0); ⊕ → server action `addTrack` (trùng khoá = coi như đã thêm), ✓ xanh cho bài đã có (đọc `playlist_tracks` bằng supabase browser/RLS).
- Playlist trống: `empty-playlist.tsx` = nút Add + Name & details (chỉ chủ) + mục tìm bài (đóng được bằng X). Playlist có bài: nút ⊕ "Add songs" cạnh "…" mở panel.
- Mỗi dòng bài có "…" (hiện khi hover) → Remove from this playlist (`removeTrack`) — `track-row-menu.tsx`, `TrackList` prop `removeFrom`. Chỉ thành viên thấy.
- Test: `test-add-panel-store` 4/4, `test-pages` thêm Add songs/menu gỡ bài/kind=songs, test-guard + recent pass; lint + build pass. Thao tác bấm → Alex thử.

## Phần E — E4: link mời + Join (2026-12-03)
- `getPlaylistPage` trả `inviteCode` (chỉ thành viên đọc được mã — RLS). Icon user+ cạnh "…" và nút "+" cạnh danh sách thành viên ở header → copy `<origin>/invite/<code>` (`invite-button.tsx`, toast dùng chung `hooks/use-toast.tsx`).
- `/invite/[code]`: xem trước (người mời + tên playlist) + nút **Join playlist** (server action `joinPlaylist` → RPC `join_playlist` → mở playlist); đã là thành viên → chuyển thẳng vào playlist; mã sai/không có → "This invite link isn't valid".
- Chưa đăng nhập mà mở link mời: proxy chuyển `/login?next=<đường dẫn>`; form đăng nhập (email + Google) giữ `next` rồi quay lại link mời. `safeNext` chặn open redirect (`//evil.com`, URL tuyệt đối). Đăng ký mới (signup) chưa giữ `next` — người mới đăng ký xong phải mở lại link mời.
- Test: `test-safe-next` 7/7; `test-pages` thêm 9 kiểm tra invite/login; test-guard, test-rls pass; lint + build pass. Join thật bằng 2 tài khoản qua trình duyệt → Alex thử.

## Phần E — E5a: Liked Songs (2026-12-03)
- `stores/likes-store.ts` (Set id bài đã thích, `load`/`setLiked`), `likes-loader.tsx` nạp 1 lần từ bảng `likes` (supabase browser + RLS) trong layout, `like-button.tsx` (tim optimistic; lỗi thì hoàn lại) → server action `setLike` (`(app)/liked/actions.ts`, upsert ignoreDuplicates / delete, revalidate `/liked`).
- Tim xuất hiện ở từng dòng `TrackList` (hiện khi hover, xanh đặc nếu đã thích) và ở player bar cạnh tên bài. `TrackList` đổi từ 1 nút lớn sang `li` flex (nút phát + tim + thời lượng + menu "…") để tránh nút lồng nút; prop `empty` cho câu rỗng.
- `/liked`: `liked-header.tsx` (bìa gradient + tim, "Liked Songs", tên mình • N songs), danh sách mới thích trước (`list-liked-tracks.ts`, order created_at desc). Sidebar đã có mục Liked Songs → /liked từ trước.
- Test: `test-likes-store` 7/7; `test-rls` thêm 3 (thích lại không nhân đôi, không thích hộ, bỏ thích); `test-pages` thêm 4 (/liked rỗng, thứ tự, tim, sidebar); lint + build pass.

## Phần E — chỉnh theo yêu cầu Alex (2026-12-03)
- Bỏ icon "Add songs" cạnh user+. Hàng nút **Add + Name & details** (`playlist-toolbar.tsx`) giờ luôn nằm dưới nút play với mọi playlist (Add cho thành viên, Name & details chỉ chủ → mở modal Edit details). `empty-playlist.tsx` chỉ còn mục "Let's find something for your playlist" khi playlist trống. `TrackList` có prop `toolbar`.

## Phần E — thành viên cũng sửa được chi tiết (2026-12-03)
- Alex: nút Name & details chỉ hiện ở chủ, người được mời không thấy. Quyết định: mọi thành viên sửa được tên/mô tả/ảnh bìa; chỉ chủ đổi public/private (và chuyển quyền chủ, chỉ cho thành viên khác). Migration `0003_member_edit_details.sql` (policy update cho thành viên + trigger `guard_playlist_update`). **Cần Alex chạy SQL** rồi chạy `test-rls.mjs`.
- UI: Name & details + "Edit details" trong "…" hiện cho mọi thành viên; modal chỉ hiện Make private/public cho chủ. test-rls thêm 5 kiểm tra (thành viên đổi tên OK, không đổi public, không chiếm quyền chủ, chủ không chuyển cho người ngoài, chủ vẫn đổi public).
- Cập nhật (Alex xác nhận): mọi thành viên có đủ quyền sửa — kể cả Make private/public. 0003 viết lại (chạy lại được): chỉ còn chặn chuyển quyền chủ cho người ngoài/chiếm quyền chủ; `is_featured` vẫn chỉ admin. Xoá vẫn theo quy tắc leave/xoá vĩnh viễn khi còn một người.

## Phần E — danh sách bài dạng bảng (2026-12-03)
- Theo ảnh Spotify của Alex (bỏ cột Album): hàng tiêu đề `# · Title · Date added · ⏱` + đường kẻ, các dòng cùng lưới cột (`TrackList` prop `dateAdded`, dùng CSS subgrid để vùng bấm-phát vẫn là một nút). Chỉ áp dụng cho playlist và Liked Songs; artist/search giữ dạng cũ (không header, không cột ngày).
- `ListTrack.addedAt` (từ `playlist_tracks.added_at` / `likes.created_at`), hiển thị "Mar 28, 2025" theo giờ trình duyệt (`suppressHydrationWarning`). Tim + thời lượng + "…" nằm ở các cột cuối.
- Test pages thêm 2 kiểm tra (header, không Album, có ngày); lint + build pass.
- Bảng playlist / Liked Songs: bỏ icon ♫ placeholder ở ảnh bài chưa có bìa (khối xám trơn, `Cover plain`). Alex đã chạy 0003; test-rls chạy lại.
- Sửa hiểu nhầm: Alex muốn bỏ **icon tim** (không phải nốt nhạc) trong bảng playlist / Liked Songs. Đã hoàn lại icon ♫ (`Cover plain` gỡ bỏ) và bỏ cột tim ở bảng có `dateAdded`; tim vẫn còn ở thanh player và ở danh sách artist/search.

## Phần E — E5b: ảnh bìa playlist trên R2 (2026-12-03)
- Alex đã điền env R2; `scripts/test-r2.mjs` xác nhận: presign PUT, đọc qua `R2_PUBLIC_URL` (pub-….r2.dev), CORS cho `localhost:3000` đều OK. (Khi lên `music.honetrade.com` phải thêm origin đó vào CORS của bucket.)
- Luồng: modal Edit details → "Choose photo" (jpg/png/webp ≤ 5 MB, kiểm tra ở client + server) → `POST /api/upload-url` (phải đăng nhập + là thành viên playlist; 503 nếu chưa cấu hình R2) trả `{key, uploadUrl}`; URL chỉ nhận đúng dung lượng đã khai (ký ContentLength) → client PUT thẳng lên R2 → Save gửi `coverKey` cho `updatePlaylist`. Key dạng `covers/playlists/<playlistId>/<uuid>.<ext>`, server chỉ chấp nhận key do mình cấp cho đúng playlist (`isCoverKey`). "Remove photo" gỡ ảnh. Ảnh cũ bị xoá khỏi R2 khi thay/gỡ (best-effort, `deleteObject`).
- Ảnh hiện ở header playlist, sidebar, Home (đã dùng `mediaUrl`). Chưa nén/resize ảnh phía client (≤ 5 MB là đủ cho bây giờ).
- Test: `test-cover-upload` 9/9, `test-cover-flow` 11/11 (chặn người ngoài/gif/quá lớn, R2 từ chối file to hơn khai báo, ảnh đọc được, trang + sidebar dùng ảnh).

## Phần E — chuyển ảnh bìa sang WebP trước khi upload (2026-12-03)
- Alex: convert ảnh sang WebP ở client trước khi upload. `infra/image-to-webp.ts` (`toSquareWebp`: `createImageBitmap` → cắt vuông giữa → thu về tối đa 800px, không phóng to → `canvas.toBlob("image/webp", 0.85)`); phần tính toán thuần ở `use-cases/cover-image.ts` (`squareCrop`, test 6/6). Modal nhận mọi file ảnh ≤ 15 MB (`image/*`), upload bản WebP (server vẫn chỉ nhận jpg/png/webp ≤ 5 MB). Trình duyệt không mã hoá được WebP → dùng file gốc nếu hợp lệ.
- Chưa kiểm chứng trong trình duyệt thật (extension Chrome không kết nối được lúc làm) → Alex thử upload một ảnh lớn và xem kích thước file trên R2 (đuôi `.webp`).

## Phần E — tim + popover "Add to playlist" (2026-12-03)
- Alex: hover dòng bài ở bất kỳ bảng nào (playlist, artist, search, liked) → hiện tim cạnh "…" (hoàn lại tim ở bảng playlist/Liked mà trước đó đã bỏ). Tim ở thanh player dùng chung `LikeButton`.
- Luồng: chưa thích → bấm = thêm vào Liked Songs, tim xanh + toast. Đã xanh → bấm mở popover "Add to playlist" (`save-popover.tsx`, portal + fixed, mở xuống/lên tuỳ chỗ trống): ô "Find a playlist", "New playlist", nhóm "Saved in" (Liked Songs + playlist đã chứa bài, tick xanh) và "Recently updated" (còn lại, vòng tròn rỗng; sắp theo lần thêm bài gần nhất), Cancel / Done. Chọn nhiều; Done áp dụng phần chênh lệch; bỏ chọn hết = bỏ thích + gỡ khỏi các playlist. Tim xanh = đang ở Liked Songs.
- "New playlist": tạo ngay playlist tên = tên bài (cắt 100 ký tự), `cover_key` = ảnh bài (nếu có), chứa bài đó, rồi đóng popover + toast. Ảnh bìa dùng chung key với ảnh bài nên `updatePlaylist` không xoá file R2 của bài (chỉ xoá key `covers/playlists/<id>/…`).
- Code: `use-cases/save-track.ts` (applyTrackSaves, createPlaylistFromTrack — không import alias nên test trực tiếp được), `use-cases/get-track-saves.ts` + `GET /api/track-saves?trackId=`, server actions `(app)/liked/save-actions.ts`. Giới hạn: đếm bài/playlist dựa trên 1 truy vấn `playlist_tracks` (PostgREST mặc định 1000 dòng) — tạm đủ.
- Test: `test-save-track` 14/14 (Supabase thật), `test-pages` thêm 6 (track-saves + tim ở Liked), cover-flow/guard pass; lint + build pass. Popover/hover chưa xem trên trình duyệt (extension Chrome không kết nối) → Alex thử.

## Thanh player: ẩn khi chưa có bài + nhớ bài đang nghe (2026-12-03)
- `PlayerBar` trả `null` khi hàng đợi rỗng (hooks vẫn chạy); layout thêm `pb-2` ở hàng giữa để nội dung không dính đáy khi không có player.
- Lưu bài đang nghe vào IndexedDB (localforage, store `playback`, key `now-playing:<userId>` → mỗi tài khoản một bản): hàng đợi (cửa sổ tối đa 200 bài quanh bài đang nghe), index, **thời điểm đang nghe (giây)**, volume, shuffle, repeat. `use-cases/playback-snapshot.ts` (makeSnapshot/parseSnapshot — kiểm tra chặt dữ liệu đọc ra), `stores/playback-state.ts` (IO), `hooks/use-playback-persistence.ts`.
- Khi lưu: mỗi lần store đổi (debounce 400ms — gồm bấm phát/tạm dừng nên chốt đúng thời điểm lúc dừng), mỗi 5s khi đang phát, khi tab ẩn (`visibilitychange`) và `pagehide`. Ghi IndexedDB lúc đóng tab không được đảm bảo → tệ nhất mất ≤5s.
- Khi vào lại: lấy session cục bộ (`getSession`) → đọc snapshot → nạp vào store ở trạng thái **tạm dừng** (trình duyệt không cho tự phát) → thanh player hiện bài cũ; thời điểm đã lưu được tua tới khi bài nạp xong metadata (`consumePendingSeek` ở `onLoadedMetadata`; lúc chờ, lưu giữ nguyên thời điểm cũ chứ không ghi đè 0). Người dùng bấm phát bài khác trong lúc đọc → không bị đè. Đổi tài khoản cùng trình duyệt → bỏ hàng đợi của người trước (trước đây store trong bộ nhớ còn giữ).
- Test: `test-playback-state` 17/17 (logic cắt hàng đợi, kiểm tra dữ liệu hỏng, lưu/đọc IndexedDB giả lập, tách theo tài khoản). Phần phát âm thanh + tua thật cần trình duyệt (extension Chrome không kết nối) → Alex thử.
- Ghi chú: Recently played / Recent searches vẫn dùng chung cho mọi tài khoản trên cùng trình duyệt (chưa tách theo user).

## Rà soát toàn bộ A–E (2026-12-03)
- Kiểm tra: tsc (kể cả noUnused*) sạch, lint sạch, build OK; toàn bộ test pass — test-rls 50, test-guard 12, test-pages 72, test-cover-flow 11, test-save-track 14, test-r2 4 + 9 bộ test Node thuần (79 kiểm tra). DB không còn rác test (2 user, 1 playlist, 3 bài demo, 2 nghệ sĩ); R2 chỉ có 1 file (ảnh bìa thật của Alex).
- Lỗi tìm thấy & đã sửa:
  1. **Đổi tài khoản cùng phiên → tim của người trước còn xanh** (`likes-store.load` chỉ gộp): `LikesLoader` giờ `reset()` trước khi nạp; thêm test.
  2. **Panel Add còn dấu ✓ cũ sau khi gỡ bài ở danh sách**: store panel có `version` + `bump()` (gọi khi gỡ bài), `SongPicker` tải lại danh sách bài đã có.
  3. **Xoá vĩnh viễn playlist để lại ảnh bìa mồ côi trên R2**: `deletePlaylist` xoá file khi RPC trả `'deleted'` (chỉ file `covers/playlists/<id>/…`, không đụng ảnh của bài hát).
  4. `.env.example` bị `.gitignore` (`.env*`) chặn → thêm `!.env.example`.
  5. Dọn: bỏ prop `isOwner` không còn dùng; sửa comment `updatePlaylist` (mọi thành viên, không chỉ chủ).
  6. Thêm test RLS: không tự chèn mình vào `playlist_members`, người ngoài không đổi được mã mời (test-rls 40 → 50 sau cả các bổ sung trước).
- Phát hiện nhưng chưa sửa (ghi ở TASKS.md mục "Nợ"): toàn bộ `hone/` chưa được commit vào git (144 file untracked); cảnh báo lockfile do `~/package.json`; Recently played / Recent searches chưa tách theo tài khoản; signup chưa giữ `next`; file mồ côi khi huỷ modal upload; link mời không thu hồi được.
- Chưa kiểm chứng được trên trình duyệt thật vì extension Chrome không kết nối: popover tim (vị trí), tua lại thời điểm đã lưu. Alex đã tự thử các phần này và xác nhận OK.

## Xử lý 2 bug Auth + xoá /dev/player (2026-12-03)
- `signInWithGoogle`: thêm `prompt: "select_account"`. Thông báo signUp thành một câu chung (không lộ email đã tồn tại). Thêm `scripts/test-auth-signup.mjs` (9 kiểm tra, dùng địa chỉ sandbox `delivered+…@resend.dev`, tự dọn user): Confirm email đang bật, đăng ký lại email có sẵn không chiếm được tài khoản / không lộ email, Google nhận `prompt=select_account`.
- Xoá `src/app/(app)/dev/` và `components/dev-demo-queue.tsx`; `/dev/player` giờ 404. Lint + build + test-pages + test-guard pass.

- Tắt badge dev của Next.js (góc dưới trái): `devIndicators: false` trong `next.config.ts` (lỗi compile/runtime vẫn hiện). Cần restart `next dev` để áp dụng.
