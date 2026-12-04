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

## F1 Admin: khung + Users (2026-12-04)
- Đã đẩy lên GitHub `HaiUTC/hone-music` (main). Plan admin viết lại thành F1–F4 (`plans/admin-plan.md`).
- `/admin` nằm trong layout app, tab Users · Artists · Tracks · Playlists (3 tab sau chưa có). Guard 3 lớp: `proxy.ts` (đã có), layout `/admin` (`Gate` + `requireAdmin()`), mỗi Server Action gọi `requireAdmin()`.
- Users: bảng tên / email / ngày tạo / role; đổi role (không tự đổi mình), xoá user qua `auth.admin.deleteUser` (cascade profile, playlist của họ; không tự xoá mình). Menu avatar có link "Admin" cho admin.
- Chưa có tài khoản admin nào trong DB → cần chạy SQL một lần (xem plan). Chưa làm "khoá tài khoản" (chỉ đổi role + xoá).
- Test: `scripts/test-admin-users.mjs` 13/13 (gọi Server Action thật qua header `Next-Action`, lấy id từ `server-reference-manifest.json`). Lint + tsc + build sạch.

## Nghiên cứu streaming + lyric (2026-12-04)
- `plans/audio-streaming-plan.md` thêm mục "Kết quả tìm hiểu": R2 `r2.dev` hỗ trợ Range (206) nhưng không cache, TTFB ~300 ms; presigned PUT phải ký `cache-control` + `content-type` (`signableHeaders`) mới ép được (thiếu / sai → 403, đã thử). Chốt đề xuất: không encode, chỉ nhận mp3 / m4a ≤ 15 MB (m4a phải faststart); Custom Domain trước deploy; prefetch ở H.
- Lyric: chốt dùng LRCLIB (demo). Lấy ngay trong form upload bài của admin, tìm theo tên bài, chọn kết quả; ưu tiên Synced > Plain > tự upload. Suno chỉ có chữ tĩnh. Đã đo `search` LRCLIB: tối đa 20 kết quả, nhiều bài trùng tên → cần bước chọn. Ghi ở `plans/lyrics-plan.md`.

## F2 Admin: Artists (2026-12-04)
- `/admin/artists`: bảng (ảnh tròn, tên → trang nghệ sĩ, số bài, bio), nút New artist, Edit (modal), Delete (xác nhận 2 bước). Xoá nghệ sĩ còn bài → chặn, báo "Delete its N songs first"; xoá được thì xoá luôn ảnh trên R2. Đổi / gỡ ảnh cũng xoá file cũ.
- Id nghệ sĩ mới do client sinh (`crypto.randomUUID()`) để ảnh upload vào `artists/<id>/<uuid>.webp` trước khi lưu; `createArtist` / `updateArtist` kiểm tra key đúng thư mục.
- Gộp upload ảnh thành `infra/upload-image.ts` (cắt vuông + WebP + xin URL + PUT); modal playlist dùng chung. `/api/upload-url` nhận `playlistId` (thành viên) hoặc `artistId` (admin).
- `presignUpload` giờ **ký** `content-type` + `cache-control: public, max-age=31536000, immutable` (theo `audio-streaming-plan.md`) → mọi ảnh upload mới đều cache vĩnh viễn; PUT thiếu header → 403. Ảnh bìa playlist đã upload từ trước vẫn chưa có header này (không ảnh hưởng chức năng).
- Test: `test-admin-artists` 22/22 (R2 thật + Server Action thật), `test-artist-input` 5/5, `test-cover-upload` 12/12, `test-cover-flow` thêm 2 check (cache-control), `test-guard` cập nhật (admin /admin → /admin/users). Lint + tsc + build sạch.

## Sửa lỗi sau F2 (2026-12-04)
- Alex báo lỗi khi upload ảnh nghệ sĩ: (1) **CORS** — URL upload giờ ký `cache-control` nên trình duyệt gửi preflight xin header này, bucket chỉ cho `content-type` → 403. Ảnh hưởng cả ảnh bìa playlist. Test Node không đi qua CORS nên không bắt được; `test-r2` đã sửa để preflight đúng 2 header (hiện FAIL cho tới khi bucket được cập nhật). Cần Alex thêm `cache-control` vào AllowedHeaders ở Cloudflare (token app: AccessDenied khi đọc CORS). (2) Lỗi Next "uncached data outside Suspense" ở `/admin/artists`: Suspense ở layout cha không đủ khi điều hướng phía client → đặt `<Suspense>` ngay trong page cho cả `/admin/users` và `/admin/artists`.

## F2: xoá nghệ sĩ kèm toàn bộ bài (2026-12-04)
- Alex chọn hướng 2: Delete nghệ sĩ còn bài → hộp xác nhận (`getArtistDeleteImpact`: số bài, số playlist chứa các bài đó, số like; đọc bằng service role vì RLS chỉ cho xem like của mình) → **Delete everything** gọi `deleteArtist(id, { withSongs: true })`. Không có cờ vẫn chặn như cũ.
- Xoá bài trước, DB tự gỡ khỏi `playlist_tracks` + `likes` (cascade; playlist của user vẫn còn), rồi xoá file R2 chỉ khi key nằm đúng `tracks/<trackId>/…` (`use-cases/track-keys.ts`; link ngoài như SoundHelix và file ở thư mục khác bị bỏ qua, có test decoy). Không atomic: nếu xoá nghệ sĩ lỗi sau khi bài đã xoá thì bài đã mất (hiếm, chấp nhận cho demo).
- Test: `test-admin-artists` thêm 12 check (impact, quyền, thiếu cờ, cascade, R2, decoy), `test-track-keys` 4/4. Lint + tsc + build sạch.

## Thông báo (toast) cho admin (2026-12-04)
- Alex yêu cầu hiện notification sau khi thêm / xoá nghệ sĩ. Toast cũ (`useToast`) là state cục bộ nên biến mất khi modal đóng / hàng bị xoá → thêm toast **toàn cục**: `stores/toast-store.ts` (`toast("…")`, tự tắt sau 2,5 s, toast mới thay cái cũ) + `<Toaster />` trong layout `(app)`.
- Thông báo: "Artist added", "Artist saved", "Deleted {tên}" / "Deleted {tên} and N songs", lỗi từ server; trang Users: "{tên} is now admin|user", "Deleted {tên}". Các nơi khác vẫn dùng `useToast` cũ.
- Test: `test-toast-store` 5/5; lint + tsc + build sạch; `test-admin-users`, `test-admin-artists`, `test-guard` vẫn pass.

## F3 Admin: Tracks + lyric (2026-12-04)
- `/admin/tracks`: bảng nhạc admin (ảnh, tên, nghệ sĩ, độ dài, Synced / Plain / —), lọc theo nghệ sĩ, New song / Edit / Delete (2 bước), toast. Modal: ảnh bìa, tên, nghệ sĩ, file nhạc (độ dài tự đọc, tên tự điền theo file), lyric. Bài Suno không sửa / xoá được ở đây.
- Upload nhạc: chỉ mp3 / m4a theo đuôi file, ≤ 15 MB, m4a phải faststart (`use-cases/m4a.ts` đọc các atom đầu file, từ chối nếu `moov` sau `mdat`); không encode lại (lý do ở `audio-streaming-plan.md`). Key `tracks/<trackId>/<uuid>.<ext>` — uuid mới mỗi lần vì file cache immutable. `/api/upload-url` nhận thêm `trackId` + `kind` (`audio` | `cover`), chỉ admin. Thay / xoá bài → xoá file cũ trên R2 (chỉ trong `tracks/<id>/`).
- Lyric (theo `lyrics-plan.md`): migration `0004_track_lyrics.sql` (`lyrics`, `lyrics_source`, check ≤ 50 KB và nguồn đi kèm lyric). `/api/lyrics/search` (admin) gọi LRCLIB `search?track_name=…&artist_name=…`, xếp Synced trước Plain, rồi đúng nghệ sĩ, rồi thời lượng gần nhất, trả ≤ 20 kết quả gọn (bỏ `lyricsfile`…). Form: Find lyrics → chọn Use; hoặc dán / upload `.lrc` `.txt`. Panel hiển thị lyric ở player chưa làm.
- Ô chọn nghệ sĩ: thay `<select>` bằng `SearchSelect` (popover + ô tìm, tìm không phân biệt hoa thường / dấu, ↑↓ Enter Esc; Esc chỉ đóng popover, không đóng modal). `use-cases/filter-options.ts`.
- Test: `test-admin-tracks` 40 check (R2 + LRCLIB thật), `test-track-upload` 19, `test-m4a` 9, `test-lyrics` 13, `test-filter-options` 7. Hai check lỏng (luôn đúng do `||`) đã sửa thành kiểm tra thật. Lint + tsc + build sạch.
- Biết nhưng chưa xử lý: admin có thể gửi lại một audio key cũ của chính bài đó (đã bị xoá khỏi R2) — chỉ admin tin cậy làm được; file mồ côi khi huỷ modal sau khi đã upload.
- `SearchSelect` hiện ảnh tròn của nghệ sĩ (36 px trong danh sách, 24 px ở nút đang chọn; chưa có ảnh → icon người). Option có `image` (kể cả null) thì hiện ảnh, không có thì như cũ. Trang `/admin/tracks` lấy thêm `image_key`.
- Trang `/admin/tracks` phát nhạc được: rê chuột vào ảnh bìa hiện nút Play / Pause (bài đang phát: tên màu xanh + icon Pause luôn hiện); bấm = phát cả danh sách đang hiển thị (đã lọc theo nghệ sĩ) bắt đầu từ bài đó, dùng chung player toàn cục (thanh player, queue, nhớ bài đang nghe). Trang lấy thêm `audio_key` → `src`.
- `/admin/tracks`: cả dòng bài là vùng bấm (con trỏ pointer, nền sáng nhẹ khi rê chuột): bấm = phát, bài đang phát thì tạm dừng / tiếp tục. Ô Edit / Delete (và modal nằm trong ô đó) chặn nổi bọt nên không kích hoạt phát; nút play trên ảnh cũng chặn để không phát hai lần. Ảnh bìa 48 px, tên bài font thường, icon play / pause trắng chỉ hiện khi rê chuột vào dòng.
- Upload mp3: từ chối file có thẻ **ID3v2** > 512 KB (thường do ảnh bìa nhúng, làm bài bắt đầu stream chậm) và báo kích thước + cách xử lý. `use-cases/mp3.ts` đọc 10 byte đầu (syncsafe size, footer v2.4); kiểm tra ở `uploadAudio` trước khi xin URL. Test: `test-mp3` 9 check.

## F4 Admin: Playlist featured (2026-12-04)
- Giải thích với Alex: featured = playlist admin chọn hiện cho mọi user ở Home (+ "Discovered on" ở trang nghệ sĩ, Featuring ở search, home khách). Trước đây chỉ bật được bằng SQL.
- Chốt với Alex: (1) chỉ playlist **public** mới featured được vì featured thì ai cũng xem được kể cả khi private; (2) chủ chuyển về private thì featured tự tắt; (3) thẻ featured có ảnh = **ảnh nghệ sĩ của bài đầu tiên** (Alex), không có thì ảnh bìa riêng.
- Migration `0005_featured_public.sql`: dọn featured+private cũ, `check (not is_featured or is_public)`, `guard_playlist_update` tự đặt `is_featured = false` khi `is_public = false` (cho mọi người gọi). `test-rls`: bước admin bật featured phải làm playlist public trước.
- `/admin/playlists`: bảng playlist (featured lên đầu): ảnh, tên (link), chủ, số bài, Public/Private, công tắc Featured (khoá + tooltip khi private); toast. `setFeatured` kiểm tra public ở server trước, DB chặn lần nữa.
- Ảnh thẻ: `use-cases/featured-cover.ts` (`featuredImageKey`, thuần, `test-featured-cover` 7) dùng chung cho `listFeaturedPlaylists` (Home) và `list-guest-home.ts` (home khách; sửa file của Alex đúng một truy vấn + một dòng ảnh). Truy vấn nhúng đúng 1 bài đầu (order `added_at`, limit 1 theo referencedTable).
- Test tích hợp `test-admin-playlists` đã viết (DB constraint + trigger, quyền, trang, ảnh Home + khách) nhưng chưa chạy vì chờ migration.
- Lỗi Alex gặp ở `/admin/playlists`: "Could not embed because more than one relationship was found for 'playlists' and 'profiles'" — `playlists` nối tới `profiles` được hai đường (`owner_id` và qua `playlist_members`). Sửa: `profiles!owner_id(display_name)`.
- Test chạy sau khi Alex chạy `0005`: `test-admin-playlists` pass (17). Sửa các test cũ cho khớp quy tắc mới: probe migration trong test mới sai (trigger lặng lẽ giữ `is_featured = false` nên update không lỗi) → đọc lại giá trị; `test-rls` (thành viên bật featured trên playlist private giờ không lỗi mà không có tác dụng; trên public vẫn bị RLS chặn) và `test-pages` (playlist featured phải public). Toàn bộ `test-admin-*`, `test-guard`, `test-pages`, `test-rls` pass; lint + tsc + build sạch.

## Admin hiển thị là "Hone" (2026-12-04)
- Alex: playlist của admin → ẩn tên admin, thay bằng logo + tên "Hone" (ở trang chi tiết playlist). Làm ở tầng DB cho nhất quán: migration `0006_hone_identity.sql` đổi view `public_profiles` (admin → `display_name = 'Hone'`, `avatar_key = null`, thêm cột `is_hone` ở cuối) và hàm `playlist_invite_preview` (owner_name = 'Hone'). Mọi nơi đọc tên chủ / thành viên / chủ bài Suno đều qua view này nên tự đổi: header playlist, sidebar, tìm kiếm, trang mời, trang `/user/<admin>`.
- UI: `LogoMark` (tách từ `Logo`), `Avatar` có prop `hone` (logo thay chữ cái), `PlaylistHeader` nhận `hone` từ `get-playlist-page`, `ProfileView` hiện logo lớn cho trang user của admin. Trang admin (`/admin/*`) đọc bảng `profiles` nên vẫn thấy tên thật.
- Hệ quả: admin cũng thấy tên mình là "Hone" ở Liked Songs / sidebar (cùng view). Admin là thành viên của playlist của người khác cũng hiện "Hone".
- `test-hone-identity` đã viết (view, hàm mời, trang playlist / user / tìm kiếm, không lộ tên thật, admin vẫn thấy tên thật ở /admin) — chưa chạy vì chờ migration.

## Phần H bắt đầu (2026-12-04)
- `0006_hone_identity.sql` đã chạy; `test-hone-identity` pass 13/13 (sửa 2 regex quá cứng trong test, code không đổi; 2 check admin lỗi một lần rồi không tái hiện — theo dõi).
- Alex: bỏ qua phần G (Suno) để sau, sang H.
- Chrome extension chưa kết nối (`list_connected_browsers` = []) → chưa xem / đo được giao diện thật.
- H1: `preload="auto"` cho `<audio>`. Prefetch bài kế **chưa làm**: R2 có `Vary: Origin` (đã đo) nên fetch-CORS không làm ấm cache của `<audio>`; cách đúng là 2 thẻ audio luân phiên, rủi ro cao cho lõi player mà không đo được → hoãn (ghi ở polish-plan).
- H2: `scripts/test-all.mjs` + `pnpm test` / `pnpm test:unit`: 28 file / 443 check, ALL PASS (build + RLS + R2 + app). README cập nhật (migration 0001→0006, cách chạy test).

## Deploy Vercel (2026-12-04)
- Alex chọn Vercel thay Cloudflare Workers (so sánh: native Next 16, không lo bundle 3 MB). `vercel link` → project `hone-music` tự nối GitHub; đẩy 9 biến môi trường (Production, `NEXT_PUBLIC_SITE_URL=https://music.honetrade.com`); `vercel deploy --prod` OK.
- Test trên https://hone-music.vercel.app: guard, pages, cover-flow, hone-identity ALL PASS. admin-users / admin-playlists fail vì test lấy ID Server Action từ `.next` local — đã kiểm chứng nguyên nhân (manifest local), không chạy lại được trên Vercel.
- Domain `music.honetrade.com` thêm vào project; chờ Alex thêm DNS (A 76.76.21.21, DNS only), Supabase URL config, R2 CORS.
- Lưu ý: deploy này lấy từ thư mục local (nhiều thay đổi chưa commit); GitHub vẫn ở commit 76f8599. Push `main` sau này sẽ tự deploy lại.

## Panel lyric (2026-12-04)
- Làm theo lyrics-plan: `parse-lrc.ts` + `clock-store` + `lyrics-panel-store` + `lyrics-panel.tsx` + nút micro ở `player-bar` (thời điểm phát chuyển từ state cục bộ sang `clock-store`, hàm tua đăng ký qua store).
- Test: `test-parse-lrc` 17 check (parse, offset, enhanced, activeLine, clock store), `test-lyrics-read` 6 check (user thường đọc lyric bằng anon key + RLS đúng câu truy vấn của panel). `pnpm test` đầy đủ: 30 file / 466 check ALL PASS.
- **Phát hiện lỗi test**: `process.exit` trong `finally` nuốt exception, test lỗi vẫn in "ALL PASS" với 0 check (gặp khi viết `test-lyrics-read`: thiếu `is_public` cho bài manual). Đã bắt lỗi trong test mới; `test-all.mjs` nay coi "thoát 0 mà 0 check" là FAIL. Các test cũ vẫn có mẫu `finally { process.exit }` nhưng đều chạy ra số check đúng (443 → 466).
- Chưa xem được giao diện thật (Chrome extension chưa kết nối): cần Alex mở bài có lyric synced để duyệt cách hiển thị / cuộn / tua.

## Queue, Recently played, đăng ký giữ next (2026-12-04)
- **Queue panel**: `queue-panel.tsx`; `player-store` thêm `jump(i)`, `remove(i)` (chỉ bài sắp phát), `clearNext()`. Gom lyric + queue vào `right-panel-store` (thay `lyrics-panel-store`): chỉ một panel mở; panel Add vẫn đóng panel kia qua effect. Lưu ý: bật shuffle thì "Next in queue" chỉ là thứ tự gốc, bài kế thật là ngẫu nhiên.
- **Recently played / Recent searches tách theo tài khoản**: hàm store nhận `userId` (khoá `items:<userId>`), `hooks/use-user-id.ts` (`getUserId`/`useUserId`, đọc session ở trình duyệt, reset khi đổi tài khoản). Dữ liệu cũ khoá `items` bị bỏ.
- **Trang `/recently-played`** (client): IndexedDB → ids → `GET /api/tracks?ids=` (use-case `list-tracks-by-ids`, `parse-ids` thuần: uuid hợp lệ, bỏ trùng, ≤ 50). Giữ thứ tự, RLS quyết định bài xem được. Lối vào: hàng thứ hai ở sidebar.
- **Đăng ký giữ `next`**: `signUp` gửi `emailRedirectTo = /auth/callback?next=<verifiedPath(next)>`; callback dùng `safeNext` và so sánh pathname để vẫn đăng xuất tab xác nhận; `/auth/verified` đọc `?next` → nút Log in = `loginPath(next)`; `/signup` nhận `?next` như `/login`. Đã kiểm tra với Supabase thật (cả localhost lẫn music.honetrade.com): `redirect_to` lồng nhau được giữ nguyên, URL lạ bị Supabase đổi về Site URL (đối chứng).
- Lỗi test của mình: kiểm tra `!html.includes("evil.com")` sai vì Next phản chiếu URL request trong dữ liệu điều hướng nội bộ — chuyển sang kiểm tra đúng thuộc tính hiển thị (ô ẩn `next`, `href`).
- `pnpm test`: 33 file / 500 check.

## Skeleton, 404, trang lỗi, tiêu đề tab (2026-12-04)
- Trước: mọi `<Suspense>` ở trang chính không có fallback → vùng chính trống lúc tải; 404 / lỗi dùng trang mặc định của Next.
- `components/skeleton.tsx` (Bar, PageSkeleton, ListSkeleton, HomeSkeleton, GuestHomeSkeleton, LibrarySkeleton, TableSkeleton, InviteSkeleton; `role=status`, `data-skeleton`) làm fallback cho Home, welcome, playlist, user, artist, liked, search, invite, admin ×4, và cột Library ở sidebar.
- `components/status-view.tsx` + `(app)/not-found.tsx` (trong khung app) + `app/not-found.tsx` (địa chỉ lạ, 404 thật) + `(app)/error.tsx` (Try again, nhạc vẫn phát) + `global-error.tsx` (inline style vì thay cả `<html>`).
- Tiêu đề tab: root `template: "%s • Hone"`; Liked Songs, Recently played, Search, Admin. Tiêu đề động (tên playlist / nghệ sĩ) chưa làm (cần đọc dữ liệu trong metadata với cacheComponents).
- Test: `test-pages` đổi dấu hiệu 404 thành `noindex` + chữ "Couldn't find…" (chữ này nằm sẵn trong dữ liệu nhúng của mọi trang nên chỉ `noindex` mới phân biệt được), thêm 404 địa chỉ lạ, skeleton có trong khung tĩnh, tiêu đề tab. `pnpm test`: 33 file / 507 check ALL PASS.
- **Chưa kiểm chứng**: `error.tsx` / `global-error.tsx` (chỉ build, chưa có cách gây lỗi an toàn trong test) và hình dạng skeleton khi nhìn bằng mắt.

## Recently played chuyển vào tab của Queue (2026-12-04)
- Alex: Recently played nằm trong panel Queue dưới dạng tab; xoá mục Recently played ở Your Library.
- `queue-panel.tsx` có tablist **Queue | Recently played** (tab mặc định Queue mỗi lần mở). `hooks/use-recent-tracks.ts` (IndexedDB → ids → `/api/tracks?ids=`; tải lại khi đổi bài, chờ 400 ms để player kịp ghi bài mới). Bấm bài ở tab Recently played → hàng đợi = danh sách đó, bắt đầu từ bài bấm.
- Xoá `/recently-played` (page + view) và hàng ở `library-list`; `test-guard` / `test-pages` bỏ check cũ, thêm check "không còn trang /recently-played" và "sidebar không còn mục Recently played". `pnpm test`: 33 file / 507 check ALL PASS.
- Chưa xem bằng mắt (hai tab, trạng thái trống, highlight bài đang phát).

## Panel Now playing (2026-12-04)
- `now-playing-panel.tsx` + nút `MonitorPlay` ở player; `right-panel-store` thêm `"now-playing"` (ba panel phải chỉ mở một cái; "Open queue" trong thẻ Next in queue chuyển sang Queue).
- Nội dung: ảnh bìa lớn (không có ảnh bìa → ảnh nghệ sĩ), tên bài, nghệ sĩ (link), tim, About the artist (ảnh + tên + bio, link trang nghệ sĩ), Next in queue (bấm để phát).
- **Bẫy đã tránh**: `mediaUrl` đọc `R2_PUBLIC_URL` (chỉ có ở server) nên client không dựng được URL ảnh → thêm `GET /api/artist-info?id=` (use-case `get-artist-info`, server dựng sẵn URL), hook `use-artist-info` có cache theo phiên (sửa bio ở admin chỉ hiện sau khi tải lại trang). `artist-id.ts` thuần: chỉ `/artist/<uuid>` mới tra; bài Suno (`/user/…`) không có thẻ About.
- Lint `react-hooks/set-state-in-effect` → đọc cache ngay khi render, chỉ `setState` ở callback bất đồng bộ.
- `pnpm test`: 35 file ALL PASS. Chưa xem bằng mắt.

## Con trỏ pointer toàn cục + giãn icon player (2026-12-04)
- Alex: hover vào mọi button / icon đều phải là pointer; các icon bên phải thanh player cách xa nhau hơn.
- Một quy tắc ở `globals.css` (`@layer base`): `button:not(:disabled)`, `[role=button|tab|menuitem|option]`, `a[href]`, `summary`, `select`, `label[for]`, input checkbox / radio / range / file / submit (không khoá) → `cursor: pointer`. Tailwind 4 mặc định để mũi tên cho `<button>`, nên trước đây phải rải `cursor-pointer` từng nút và hay sót. Nút bị khoá giữ mũi tên (admin-playlists còn `disabled:cursor-not-allowed`). Con (icon svg) kế thừa con trỏ từ nút.
- Chỉ `<tr>` ở bảng admin tracks có `onClick` mà không phải nút → đã có `cursor-pointer` riêng. Các `cursor-pointer` cũ giờ thừa nhưng vô hại, để nguyên.
- Nhóm icon bên phải player: `gap-2` → `gap-4` (bằng nhóm nút giữa).
- `test-guard` thêm check: CSS đã build có quy tắc trên. Chưa xem bằng mắt (test chỉ chứng minh quy tắc có trong CSS, không phải trình duyệt đã áp dụng).

## Bỏ trang /login và /signup (2026-12-04)
- Alex: đã có modal thay thế → bỏ hai trang. Nhưng modal chỉ có ở home khách (GuestShell) trong khi `/login` còn là đích của: proxy (khách vào trang cần đăng nhập, vd. link mời), nút Log in ở `/auth/verified`, callback lỗi, Google lỗi, `joinPlaylist` khi chưa đăng nhập. Nên thay bằng cơ chế "về trang chủ + mở modal":
  - `authPath(mode, next)` (safe-next.ts) → `/?auth=login|signup[&next=…]`, `next` luôn qua `safeNext`; `loginPath` = `authPath("login", …)`.
  - `proxy.ts`: khách vào route cần đăng nhập → `authPath("login", path+search)`; `/login`, `/signup` cũ → chuyển hướng (khách → modal giữ `next`, đã đăng nhập → `/`); rewrite `/` → `/welcome` giữ query. Bỏ `AUTH_ONLY`.
  - `welcome/page.tsx` đọc `?auth` (trong `<Suspense>` riêng) → `AutoOpenAuth` (client) gọi `useGuestAuth()` rồi `history.replaceState` dọn URL về `/`; `GuestShell.open` thành `useCallback` để effect chỉ chạy một lần.
  - Đã đổi: `auth/callback` (lỗi → `/?auth=login`), `signInWithGoogle` lỗi, `playlist/actions`, `auth-done` (nút Log in).
- Xoá `(auth)/login` + `(auth)/signup`. Giữ `/forgot-password` (modal cũng có chế độ forgot nên trang này có thể bỏ nếu Alex muốn), `/reset-password`, `/auth/*`.
- Test cập nhật (guard, pages, admin-users, artist-info, tracks-by-ids, safe-next): redirect đích là `/?auth=login&next=…`; thêm check: link cũ chuyển hướng + giữ next, modal tự mở với đúng mode / next (đọc từ dữ liệu RSC), next độc hại bị bỏ, `auth` lạ không mở modal. `pnpm test`: 35 file / 527 check ALL PASS.
- **Chưa kiểm chứng bằng trình duyệt**: việc modal thật sự bật lên sau hydrate và URL được dọn (test chỉ thấy props trong HTML).
- Alex: bỏ luôn `/forgot-password`. `authPath` nhận thêm mode `"forgot"`; proxy ánh xạ `/login|/signup|/forgot-password` → modal tương ứng (`OLD_AUTH_PAGES`); `welcome` nhận `?auth=forgot`. `PUBLIC` của proxy chỉ còn `/auth/`. Test guard: link cũ → `/?auth=forgot`, modal mở ở chế độ forgot, đã đăng nhập → `/`.


## Dọn file tạm khi chọn file khác + sửa test để sót dữ liệu (2026-12-04)
- **Test để sót artist rác trên Supabase thật**: `test-admin-tracks` tạo artist `TrkOther …`, đổi bài sang artist đó rồi xoá artist ở cuối — nhưng bài vẫn trỏ tới nó (lần `updateTrack` cuối bị từ chối) nên FK chặn xoá, lỗi bị nuốt, `finally` không dọn → mỗi lần chạy sót 1 artist. Sửa: lưu `otherId`, xoá trong `finally` sau khi xoá bài. Đã xoá 5 dòng rác trong DB.
- **File R2 mồ côi khi chọn file khác trong modal** (Alex: "upload file mới thì xoá file cũ"): modal upload lên R2 ngay khi chọn file, nên chọn A rồi chọn B để lại A. Thêm `DELETE /api/upload-url` (cùng đích + quyền như POST: playlist → thành viên, nghệ sĩ / bài → admin). Chỉ xoá khi key đúng thư mục của đích (và đúng loại: audio / ảnh) **và không phải key đang lưu trong DB**. `uploadImage` / `uploadAudio` nhận thêm `replacing` (key tạm trước đó, chỉ là chuỗi — `undefined` = file đang lưu, `null` = đã gỡ thì không xoá) và gọi `discardUpload` **sau khi PUT file mới thành công** (PUT lỗi thì file cũ còn để modal vẫn lưu được). Xoá kiểu best-effort, lỗi bỏ qua.
- Route `upload-url` tách `parseTarget` + `authorize` dùng chung cho POST / DELETE (hành vi POST không đổi).
- Test: `test-admin-tracks` (13 check: user thường, key đang dùng, sai loại, bài khác, key lạ, xoá đúng), `test-cover-flow` (5), `test-admin-artists` (4) — R2 + Supabase thật, ALL PASS.
- Chưa xử lý: đóng modal không lưu sau khi đã upload, và nút Remove photo sau khi vừa upload vẫn để file tạm.

## Plan phần I: Profile / Follow / Lưu playlist (2026-12-04)
- Alex gửi 3 yêu cầu kèm ảnh mẫu Spotify: (1) trang profile — bỏ bánh răng, ba chấm → popover sửa tên + avatar; (2) nút Follow cạnh Play trên trang nghệ sĩ, follow → vào Your Library, nghệ sĩ có 3 ảnh (avatar, cover, about_cover); (3) nút "+" lưu playlist public / của admin vào thư viện, chỉ nghe. Mình chia thành I0–I3 và viết [plans/social-plan.md](plans/social-plan.md).
- Quyết định đề xuất (chờ Alex đổi nếu muốn): lưu playlist dùng bảng `saved_playlists` riêng, KHÔNG dùng `playlist_members` (thành viên được sửa → trái "chỉ nghe"); Library trộn playlist của mình + đã lưu + nghệ sĩ theo mới nhất trước, Liked Songs ghim trên cùng; 3 ảnh nghệ sĩ có fallback về avatar để nghệ sĩ cũ không vỡ; ảnh cover / about cắt 16:9; chưa làm số follower, shuffle + ảnh nhỏ trong ảnh mẫu, follow user.
- Phát hiện khi đọc code: `profiles.avatar_key` đã có nhưng chưa có chỗ nào upload / hiện; `display_name` chưa giới hạn độ dài (thêm check ở `0007`); `/api/upload-url` cần thêm đích avatar và `kind` cho ảnh nghệ sĩ.
- Alex bổ sung: header playlist hiện số saves + tổng thời lượng (`• 1,362 saves • 31 songs, 2 hr 7 min`). Thêm vào I0 (hàm `playlist_save_count`, security definer vì `saved_playlists` chỉ cho đọc hàng của mình) và I3 (`formatTotal` / `formatSaves`, ẩn saves khi 0, `refresh()` sau khi lưu); ước lượng 10h → 11h.

## I0 + I3 (2026-12-04, chờ migration)
- **`0007_library.sql`** (chạy lại được): `artists.cover_key` / `about_key`; `artist_follows` + `saved_playlists` (RLS chỉ hàng của mình; insert lưu chỉ khi playlist public / featured và **chưa là thành viên**); hàm `playlist_save_count` (security definer, chỉ trả số, 0 với playlist không đọc được); check tên 1–50 ký tự (dọn tên cũ trước) + `handle_new_user` cắt / thay tên rỗng để đăng ký bằng tên Google dài không bị lỗi.
- **I3 code**: `format-duration.ts` (`formatTotal` / `formatSaves` / `formatSongs`; test bắt được lỗi `NaN` → "NaN sec", đã sửa); `list-library.ts` thay `list-my-playlists.ts` (playlist của mình + đã lưu, mới nhất trước, trùng hiện một lần; Sidebar + Home dùng chung); server action `savePlaylist` / `unsavePlaylist` (lưu trùng coi như xong; RLS chặn private / của mình); `save-playlist-button.tsx` (nút "+" ↔ ✓ xanh, `useOptimistic`); `getPlaylistPage` trả `canSave` / `saved` / `saves` / `totalSeconds`; header playlist `owner • N saves • 31 songs, 2 hr 7 min`; menu "…" của playlist đã lưu có "Remove from Your Library"; header Liked Songs cũng hiện tổng thời lượng.
- Việc kế: Alex chạy `0007` → chạy `test-saved-playlists` → sửa nếu có lỗi → sang I2.

## Test không được để rác trên Supabase thật (2026-12-04)
- Alex: "đừng tạo artist hay playlist fake lên nữa, nếu có tạo thì làm xong thì xoá đi, nhiều rác quá". Mọi test tích hợp tạo dữ liệu tạm trên Supabase thật và dọn trong `finally`; lỗi `TrkOther` trước đó là test không dọn hết.
- **Lưới an toàn mới**: `scripts/clean-test-data.mjs` xoá mọi thứ test để sót (tài khoản `@example.com`; playlist / bài / nghệ sĩ có tên chứa số 13 chữ số = `Date.now()`; xoá bài trước nghệ sĩ vì FK); `--dry` chỉ liệt kê, `--fail-if-found` thoát 1. `test-all` chạy nó ở cuối và báo FAIL "dữ-liệu-test-còn-sót" nếu có → biết test nào rò rỉ. Quy tắc cho test mới: đặt tên có `${tag}` (Date.now()), tạo gì thì xoá trong `finally` (bài trước, nghệ sĩ sau).
- `test-saved-playlists` lần đầu 3 FAIL đều do test sai (app trả not-found bằng nội dung streaming chứ không phải status 404; playlist Hone đã có 1 lượt lưu) → sửa test; 47 check ALL PASS, DB sạch sau khi chạy.

## I2 + I1 xong (2026-12-04)
- **I2 Follow + 3 ảnh nghệ sĩ**: `followArtist` / `unfollowArtist` (`artist/actions.ts`), `follow-button.tsx` (cạnh Play, `useOptimistic`), Library trộn playlist + đã lưu + nghệ sĩ (ảnh tròn, phụ đề "Artist", mới nhất trước). 3 ảnh: `image_key` (avatar) / `cover_key` (banner) / `about_key`; `parseArtistImages` + `staleArtistImages` + `hasDuplicateArtistImages` (cover-upload.ts, thuần): key phải của đúng nghệ sĩ, **hai ảnh không được dùng chung một file** (kể cả so với ảnh đang lưu — test bắt được lỗ hổng: gửi `aboutKey` trùng `cover_key` hiện có từng lọt), ảnh cũ bị thay / gỡ / xoá nghệ sĩ → xoá khỏi R2. Ảnh cover / about cắt 16:9 ≤ 1600 px (`wideCrop` dùng số nguyên: 1080×16/9 = 1920 đúng, không phải 1919). Modal admin có 3 ô ảnh; `ProfileView` chỉ còn cho nghệ sĩ (banner = cover, fallback avatar phóng to + mờ; About = about, fallback avatar).
- **I1 Profile**: `UserProfileView` (avatar tròn, "Profile", tên, "N Public Playlists", hàng Public Playlists có Show all; Songs chỉ khi có bài Suno); nút "…" (chỉ hồ sơ của mình, không bánh răng) → popover Edit profile → `edit-profile-modal.tsx` (avatar + tên, upload R2 `avatars/<userId>/…`); `updateProfile` (`user/actions.ts`: tên 1–50 + gộp khoảng trắng, key avatar phải của mình, avatar cũ xoá khỏi R2); `/api/upload-url` thêm đích `avatar: true` (POST + DELETE ảnh tạm); menu header có avatar thật + mục Profile. Admin: hiện logo Hone, không có nút sửa.
- Sửa test cũ: `test-pages` (trang user mới không còn "No songs yet").
- Chưa xem bằng trình duyệt thật: hero nghệ sĩ, nút Follow, modal 3 ảnh, popover profile, nút "+" / saves / tổng thời lượng, Show all.

## Metadata chuẩn production (2026-12-04)
- **Root layout**: `metadataBase` (từ `NEXT_PUBLIC_SITE_URL`, mặc định https://music.honetrade.com — `infra/site.ts`), title "Hone — Music for everyone" + template `%s • Hone`, description, keywords, Open Graph (website, en_US, siteName), Twitter `summary_large_image`, `appleWebApp`, `formatDetection`, viewport (`themeColor` #121212, `colorScheme` dark). Không đặt `canonical` / `og:url` ở root vì con kế thừa sẽ trỏ nhầm về `/`.
- **File metadata**: `icon.svg` (logo mới), `apple-icon.tsx` (180 px, nền tối), `opengraph-image.tsx` + `twitter-image.tsx` (1200×630, vẽ bằng `next/og` ở `infra/brand-image.tsx`), `manifest.ts`, `robots.ts` (chặn /admin /api /auth /invite /search /liked), `sitemap.ts` (trang chủ). Bỏ `favicon.ico` mặc định của Next.
- **Bẫy**: proxy chuyển mọi đường dẫn của khách về modal đăng nhập → robots / sitemap / manifest / icon / ảnh chia sẻ cũng bị 307 (bot không đọc được). Đã loại chúng khỏi `matcher` của `proxy.ts` (đỡ luôn một lần gọi Supabase mỗi request).
- **Title động**: `generateMetadata` ở artist / playlist / user dùng `get-page-meta.ts` (React `cache`, RLS tự ẩn thứ không được xem → "Not found" + noindex, không lộ tên playlist riêng tư). Có description (bio / mô tả, gọn khoảng trắng) và ảnh chia sẻ (avatar / bìa). Trang auth, invite, admin, search, liked đặt noindex.
- `test-metadata` (32 check) + sửa `test-pages` (title trang chủ mới). Trình duyệt thường stream metadata sau khi render; bot (Twitterbot…) nhận đủ trong `<head>` — test dùng UA bot.
- Cần kiểm trên Vercel: `NEXT_PUBLIC_SITE_URL` production phải là `https://music.honetrade.com` (nếu còn `http://localhost:3000` thì og:image / sitemap sẽ trỏ sai).

## Tên bài "font lạ" làm Find lyrics không ra (2026-12-04)
- Nguyên nhân: tên bài tự điền từ **tên file**; file đặt tên bằng chữ Unicode trang trí (𝗕𝗼𝗹𝗱, 𝓢𝓬𝓻𝓲𝓹𝓽, ＦＵＬＬ, Ⓒⓘⓡⓒⓛⓔⓓ, small caps) thực chất là ký tự khác hẳn chữ thường nên LRCLIB không khớp.
- Sửa: `plainText()` (`track-upload.ts`, thuần): `normalize("NFKC")` + bảng small caps + gộp khoảng trắng. Dùng ở 4 chỗ: tự điền tên từ file, khi rời ô Title (blur), khi gửi truy vấn tìm lyric (tên bài + nghệ sĩ, cả ở route `/api/lyrics/search`), và `parseTrackInput` (server luôn lưu tên đã chuẩn hoá). Không làm được: chữ lookalike khác bảng chữ (Cyrillic/Cherokee giống Latin), chữ lật ngược (ɐ).
- 9 bài đang có trong DB đều đã sạch. `test-track-upload` thêm 8 check.
