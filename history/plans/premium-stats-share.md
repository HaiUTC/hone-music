# Plan chi tiết 2/7 — Thống kê lượt nghe + chia sẻ (K6)

**Trạng thái:** bản 2 — ĐÃ DUYỆT (Alex, 2026-12-04), chưa có dòng code nào. Thay đổi so với bản 1: ngưỡng 1 phút · admin xem được từng người · bỏ thẻ chia sẻ lyric · **một lượt chia sẻ = một người ĐÃ ĐĂNG NHẬP mở link được chia sẻ** (không đếm lúc bấm nút Share).
**Vai trò:** lớp dữ liệu nền. Hàng đợi thông minh, Daily Mix, Wrapped, dashboard admin đều đọc từ đây. UI dashboard admin + Wrapped nằm ở **plan 7/7** (plan này chỉ làm thu thập + hàm tổng hợp).
**Ước lượng:** A (sự kiện nghe) ≈ 5h · B (chia sẻ + trang bài hát) ≈ 3h · C (hàm tổng hợp + xem từng người cho admin) ≈ 2.5h · D (ngữ cảnh phát) ≈ 1h · test ≈ 2h. Tổng ≈ 13.5h, A→C là lõi.
**Phụ thuộc:** không cần billing. Cần phối hợp 2 file của plan khác: `player-bar.tsx` (plan Engine) và `player-store.ts` (plan Player UI) — chỉ vài dòng, ghi ở mục 9.

## 1. Hiện trạng đã đọc
- **Không có đếm lượt nghe / analytics.** Tín hiệu duy nhất là `addPlayed()` (`player-bar.tsx:59`, ghi IndexedDB, tối đa 20 bài, chỉ trên máy) — chạy khi bài đổi và `playing`, không biết nghe bao lâu.
- Player dùng **một `<audio>`**: `onTimeUpdate` → `setTime`, `onEnded` → `next(true)` (hoặc phát lại khi repeat one). `player-store.play(queue, index)` **không biết ngữ cảnh** (đang phát từ playlist nào, nghệ sĩ nào, tìm kiếm…).
- **Share chỉ có cho playlist** (`playlist-actions.tsx:30-34`, copy link + toast). Nghệ sĩ và bài hát **không có** nút share; **chưa có trang `/track/[id]`**.
- `proxy.ts` bắt đăng nhập mọi trang → link chia sẻ mở bằng khách sẽ về trang chủ + modal đăng nhập rồi quay lại (đã chạy tốt với link mời playlist). Bot mạng xã hội cũng bị chuyển hướng nên **xem trước link (OG) chỉ là ảnh chung** — `opengraph-image` / `twitter-image` gốc là file công khai duy nhất.
- RLS bảng `tracks` chỉ cho role `authenticated` đọc → trang công khai cho khách cần service role (không làm trong plan này, xem câu hỏi 3).
- Mẫu migration để theo: `0007_library.sql` (bảng + RLS `user_id = auth.uid()`, hàm `security definer set search_path=''`, `grant execute … to authenticated`).
- Tab admin ở `admin-nav.tsx` (mảng `TABS`) — thêm tab "Analytics" thuộc plan 7.
- Test đăng ký trong `scripts/test-all.mjs` (`UNIT` / `DB` / `APP`); test DB tự tạo user `@example.com` + dọn `finally`; `scripts/clean-test-data.mjs` quét rác.

## 2. Quyết định thiết kế (đề xuất — Alex duyệt)
| # | Quyết định | Lý do |
|---|---|---|
| S1 | **Một "lượt nghe" = một phiên nghe 1 bài**, ghi **một sự kiện khi phiên kết thúc** (đổi bài / hết bài / đóng tab) với `played_ms` thật và `completed`. Bài **tính là 1 lượt** khi `played_ms ≥ 60.000` (**ngưỡng 1 phút, Alex chốt**) **hoặc** nghe hết bài (bài < 60s) | Vừa có số lượt vừa có tín hiệu bỏ qua (skip) cho Daily Mix / autoplay |
| S2 | `played_ms` đo bằng **chênh lệch `currentTime` liên tục** (loại bước nhảy do tua, loại thời gian tạm dừng) | Tua tới cuối không "gian lận" 60s |
| S3 | Phiên < 2s không ghi (nhiễu). Phiên 2–59s **vẫn ghi** nhưng `counted=false` (là tín hiệu skip) | Autoplay / mix cần biết bài nào hay bị bỏ qua |
| S4 | Server là nơi quyết định `counted` và chặn gian lận: chặn trần `played_ms ≤ duration×1000 + 5s`, mỗi (user, track) tối đa **1 lượt tính / 60s**, mỗi user tối đa **60 sự kiện / phút**, `session_id` (uuid do client sinh) **duy nhất theo user** → gửi lại / beacon trùng không nhân đôi | Số liệu đáng tin, retry an toàn |
| S5 | Ghi qua **`POST /api/events`** (route handler, cookie đăng nhập), client gửi bằng `fetch(..., keepalive)` hoặc `navigator.sendBeacon` khi `pagehide`. Route gọi RPC `record_play` / `record_share_visit` bằng client của user | `sendBeacon` cùng origin dùng cookie được; validate ở server |
| S6 | **Admin xem được từng người** (Alex chốt): RLS `select` của `play_events` / `share_events` cho phép chủ sự kiện **và admin**; có RPC `stats_user_listening(user, from, to)` và `stats_top_listeners`. Mỗi lần admin gọi RPC theo từng người, ghi 1 dòng vào `admin_audit(admin_id, action, target_user, created_at)` (chỉ admin đọc). Xoá tài khoản → `user_id` thành NULL (số tổng giữ, danh tính mất). **Hệ quả cần làm ở K15:** trang Privacy Policy phải nêu rõ lịch sử nghe có thể được quản trị viên xem | Có công cụ hỗ trợ / điều tra, nhưng có vết kiểm toán và minh bạch với người dùng |
| S7 | Chưa làm rollup / job nền: dữ liệu nhỏ, truy vấn trực tiếp có index. Khi lớn mới thêm bảng `*_daily` (ghi ở "việc sau") | Giữ đơn giản |
| S8 | **"Chia sẻ" = chia sẻ ĐƯỜNG DẪN**, không phải thêm vào playlist (việc đó đã có: nút tim → "Add to playlist"). **Một lượt chia sẻ chỉ được tính khi một người đã đăng nhập MỞ link** (Alex chốt), không tính lúc bấm nút Share. Cách làm: link do nút Share tạo có tham số `?ref=<id người chia sẻ>` (vd `/track/<id>?ref=<uuid>`); trang đích có component client `<ShareVisitBeacon>` bắn sự kiện **khi mount** (không bắn lúc prefetch / render server); khách mở link → proxy chuyển về đăng nhập, giữ nguyên `?ref=` qua `next`, đăng nhập xong mới tính. Không tính khi người mở chính là người chia sẻ; mỗi (người mở, đối tượng) tính **1 lần / 24h**. Link copy tay từ thanh địa chỉ (không có `ref`) thì không tính | Số "lượt chia sẻ" phản ánh người thật sự đã nhận và mở, không phải số lần bấm |

## 3. Database — `supabase/migrations/0010_events.sql`
```
play_events(
  id uuid pk default gen_random_uuid(),
  user_id uuid references profiles on delete set null,
  track_id uuid not null references tracks on delete cascade,
  session_id uuid not null,
  played_ms int not null check (played_ms between 0 and 14400000),
  completed boolean not null default false,
  counted boolean not null,                 -- server tính theo S1
  source_type text check (source_type in ('playlist','artist','liked','search','queue','other')),
  source_id uuid,                           -- playlist/artist id nếu có
  created_at timestamptz not null default now(),
  unique (user_id, session_id)
)
share_events(                                -- 1 dòng = 1 lượt mở link được chia sẻ
  id uuid pk, visitor_id uuid references profiles on delete set null,   -- người đã đăng nhập mở link
  sharer_id uuid references profiles on delete set null,                -- người chia sẻ (từ ?ref=)
  entity_type text check in ('track','artist','playlist'), entity_id uuid not null, created_at
)
```
- **Index:** `play_events (track_id, created_at)`, `(user_id, created_at desc)`, `(created_at)`, `(source_type, source_id, created_at) where source_id is not null`; `share_events (entity_type, entity_id, created_at)`, `(visitor_id, entity_type, entity_id, created_at desc)`, `(sharer_id, created_at)`.
- **RLS:** bật cả hai bảng. `play_events`: policy `select`: `user_id = auth.uid() or public.is_admin()`. **Không có policy insert/update/delete** → ghi chỉ qua RPC. `share_events`: tương tự. Thêm bảng `admin_audit(id, admin_id, action text, target_user uuid, created_at)`: RLS chỉ admin đọc, không ai ghi trực tiếp (chỉ RPC).
- **RPC (security definer, `set search_path = ''`, `grant execute … to authenticated`):**
  - `record_play(p_track uuid, p_session uuid, p_played_ms int, p_completed boolean, p_source_type text, p_source_id uuid) returns boolean`: yêu cầu `auth.uid()` không null; kiểm bài tồn tại + người gọi **đọc được** bài (`exists(select 1 from tracks where id = p_track)` chạy dưới quyền người gọi → dùng hàm security invoker nội bộ hoặc check qua `is_readable_track`); clamp `played_ms`; tính `counted = completed or played_ms >= 60000`; bỏ nếu `< 2000`; giới hạn 60 sự kiện / phút / user; nếu `counted` và đã có lượt tính của (user, track) trong 60s gần nhất → lưu nhưng `counted=false`; `on conflict (user_id, session_id) do nothing`; trả `true` nếu đã ghi.
  - `record_share_visit(p_type text, p_id uuid, p_sharer uuid) returns boolean`: yêu cầu `auth.uid()`; thực thể phải tồn tại và người mở **đọc được**; `p_sharer` phải là user tồn tại (không thì lưu NULL) và **khác** `auth.uid()` (tự mở link của mình → bỏ); bỏ nếu (visitor, entity) đã có dòng trong 24h; giới hạn 60 lượt / giờ / người mở.
- **RPC tổng hợp (mục 6)** — `security definer`, mở đầu `if not public.is_admin() then raise exception 'admins only'`.
- Idempotent: `create table if not exists`, `create or replace function`, `drop policy if exists`.

## 4. Phần A — Sự kiện nghe
### 4.1 File
| File | Việc |
|---|---|
| `src/use-cases/play-tracker.ts` | **Máy trạng thái thuần**: `start(trackId, durationSec, source?)`, `progress(currentTimeSec)`, `finish(completed)` → trả event hoặc `null`. Cộng dồn `played_ms` chỉ khi `0 < Δt ≤ 2.5s` (liên tục); tua / nhảy không cộng; `finish` bỏ phiên < 2s; sinh `session_id` (`crypto.randomUUID`) |
| `src/use-cases/play-event-input.ts` | Parse + validate payload (kiểu, uuid, giới hạn, whitelist `source_type`); dùng ở route và test |
| `src/lib/track-events.ts` | `reportPlay(e)` / `reportShareVisit(e)`: fire-and-forget, không throw, không chặn UI; `sendBeacon` khi `pagehide`, ngược lại `fetch(keepalive)`; lỗi mạng → bỏ (log dev) |
| `src/hooks/use-play-tracking.ts` | Hook gắn vào `<audio>`: lắng nghe `timeupdate`, `ended`, `emptied`, `pagehide`; đổi `track` → `finish` phiên cũ + `start` phiên mới; repeat-one lặp → `finish(true)` rồi `start` lại; đọc `source` từ `player-store` |
| `src/app/api/events/route.ts` | `POST`: body `{type:'play'\|'share_visit', …}` → validate → RPC bằng `supabaseServer()`; trả `204`; sai → `400`; chưa đăng nhập → bị `proxy.ts` chặn (beacon bỏ qua) |

### 4.2 Luồng
1. `usePlayTracking(audioRef)` (1 dòng trong `player-bar`) khởi tạo tracker; mỗi `timeupdate` gọi `progress(currentTime)`.
2. Đổi bài / `ended` / `pagehide` → `finish()` → nếu có event thì `reportPlay({sessionId, trackId, playedMs, completed, sourceType, sourceId})`.
3. Route kiểm tra → `record_play` → trả 204 (kể cả khi RPC bỏ qua vì trùng / giới hạn: client không cần biết).
4. **Giới hạn đã biết:** đóng tab đột ngột / trình duyệt mobile không bắn `pagehide` → mất sự kiện cuối (chấp nhận, ghi nhận mức sai số nhỏ).
5. Chỉ **`played_ms` liên tục** được đếm: nghe 40s → tua 2 phút → nghe thêm 25s = 65s ⇒ tính 1 lượt; nghe 10s → tua tới cuối ⇒ không tính.

## 5. Phần B — Chia sẻ + trang bài hát
### 5.1 File
| File | Việc |
|---|---|
| `src/use-cases/share-link.ts` | Hàm thuần: `shareUrl(type, id, origin, sharerId)` → `/track/<id>?ref=<sharerId>` (tương tự artist / playlist), `parseShareRef(searchParams)` (chỉ nhận uuid hợp lệ), `shareText(type, title)`, `useNativeShare(env)` (chọn native khi `navigator.share` có **và** `matchMedia('(pointer: coarse)')`, còn lại copy) |
| `src/lib/share.ts` | `shareEntity({type,id,title})`: lấy id người dùng hiện tại (`useUserId`) → dựng link có `ref`; native → `navigator.share({title,text,url})` (huỷ = `AbortError`, im lặng); copy → `clipboard.writeText` + toast "Link copied". **Không gọi `reportShare`** — lượt chia sẻ chỉ tính khi có người mở link |
| `src/components/share-button.tsx` | Nút icon dùng `shareEntity` (+ aria-label, toast theo `useToast` hiện có) |
| `src/components/share-visit-beacon.tsx` | Client component không có UI: `useEffect` đọc `?ref=` (qua `parseShareRef`), gọi `reportShareVisit`, rồi `history.replaceState` bỏ `ref` khỏi URL (refresh không bắn lại; server vẫn dedupe 24h). Đặt trong trang `/track/[id]`, `/artist/[id]`, `/playlist/[id]` (thêm 1 dòng vào mỗi trang) |
| `src/app/(app)/track/[id]/page.tsx` | Trang bài hát: ảnh bìa, tên, nghệ sĩ (link), thời lượng, nút Play (dùng `play-button` / `TrackList` hiện có), More from artist; bài Premium + free user → nút khoá (billing). Metadata động theo mẫu `get-page-meta.ts` (thêm `trackMeta(id)`). Không tồn tại / không đọc được → `not-found` |
| Sửa `playlist-actions.tsx` | `share()` gọi `shareEntity` (giữ nguyên toast); **file này chỉ plan này đụng** |
| Sửa trang nghệ sĩ (`src/app/(app)/artist/[id]/page.tsx` hoặc `artist-actions`) | Thêm `<ShareButton type="artist">` cạnh Follow |
| Mục Share trong menu bài hát / chuột phải | **Thuộc plan Player UI** (gọi `shareEntity`); plan này chỉ cung cấp hàm |

### 5.2 Ghi chú
- Link share dùng `location.origin`; tham số `ref` chỉ chứa uuid người chia sẻ (đã là thông tin hiển thị công khai giữa các user đăng nhập, như `/user/<uuid>`).
- Bắn trong `useEffect` (không phải lúc render server) để Next prefetch khi rê chuột vào link **không** tạo lượt giả.
- Share thất bại (clipboard bị chặn) → toast "Couldn't copy the link" như hiện có.

## 6. Phần C — Hàm tổng hợp cho admin (UI ở plan 7)
Tất cả `security definer`, chỉ admin (`public.is_admin()`):
- `stats_overview(p_from timestamptz, p_to timestamptz)` → `plays` (đếm `counted`), `listeners` (distinct user), `skips`, `completions`, `shares` (= số lượt mở link chia sẻ trong `share_events`).
- `stats_top(p_entity text, p_from, p_to, p_limit int)` — `p_entity` ∈ `track|artist|playlist` → `(id, plays, listeners, shares)`. Track: theo `track_id`. Artist: join `tracks.artist_id`. Playlist: theo `source_type='playlist' and source_id` (chính xác nhờ phần D); **chưa có nguồn thì playlist = 0** (ghi rõ trong UI).
- `stats_series(p_entity text, p_id uuid, p_from, p_to, p_bucket text)` — `day|week` → `(bucket, plays, listeners, shares)`; điền bucket trống bằng `generate_series`.
- `stats_user_listening(p_user uuid, p_from, p_to, p_limit int)` → lịch sử nghe của **một người** (bài, thời điểm, `played_ms`, `completed`, `counted`, nguồn) + tổng số; `stats_top_listeners(p_from, p_to, p_limit)` → người nghe nhiều nhất (id, tên hiển thị, số lượt). Cả hai **ghi `admin_audit`** mỗi lần gọi.
- Giới hạn khoảng thời gian tối đa 400 ngày, `p_limit ≤ 100` (chống truy vấn nặng).
- Hàm thuần `src/use-cases/stats-range.ts` (preset 7/30/90 ngày, múi giờ hiển thị, bucket) dùng chung với plan 7.

## 7. Phần D — Ngữ cảnh phát (`source`)
- `player-store`: `play(queue, index, source?: {type, id?})` (tham số **tuỳ chọn**, mặc định `null`) + `source` trong state; giữ nguyên mọi hành vi và test cũ. **File thuộc plan Player UI** → plan đó thêm; plan này đưa chữ ký.
- Gắn `source` ở các điểm gọi `play`: `play-button.tsx` (playlist / artist / liked — nhận prop `source`), `track-list.tsx` (nhận prop `source` từ trang), `result-list.tsx` + `search-box.tsx` (`search`), `queue-panel.tsx` (`queue`). Còn lại `null` → `other`.
- Autoplay / smart queue (plan 4) tự đặt `source = {type:'queue'}`.
- Không đổi `PlayerTrack` / snapshot lưu IndexedDB (nguồn chỉ cần trong phiên hiện tại).

## 8. Phần E — Thẻ chia sẻ lyric: **ĐÃ BỎ** (Alex, 2026-12-04)
Không làm trong đợt này; không có route `/api/share/lyric-card`, không nạp font, không có channel `lyric-card`. Có thể xét lại sau K15.

## 9. Điểm chạm file của plan khác (để khỏi xung đột)
| File | Của plan | Thay đổi từ plan này |
|---|---|---|
| `src/components/player-bar.tsx` | Engine (5) | **1 dòng**: `usePlayTracking(audio)`; nếu Engine dùng 2 `<audio>` (crossfade) thì gọi `tracker.progress/finish` từ engine thay vì hook |
| `src/stores/player-store.ts` | Player UI (6) | tham số `source` (mục 7) |
| `track-row-menu.tsx`, context menu | Player UI (6) | mục Share (gọi `shareEntity`) |
| `src/app/(app)/admin/…` | Analytics (7) | không đụng; chỉ cung cấp RPC |
| `scripts/clean-test-data.mjs` | chung | thêm quét `play_events` / `share_events` mồ côi của user `@example.com` (nếu còn); test dùng **bài + nghệ sĩ tạm** nên khi xoá bài thì sự kiện bị `cascade` |
| `scripts/test-all.mjs` | chung | đăng ký test mới |

## 10. Kế hoạch test (tuân thủ `CLAUDE.md`)
**Thuần logic (chạy ngay, thêm vào `UNIT`):**
- `test-play-tracker`: nghe liên tục; tạm dừng không cộng; tua (Δ lớn) không cộng; tua lùi; phiên < 2s → `null`; ≥ 60s → tính; bài ngắn hết bài → tính; repeat-one tách phiên; đổi bài giữa chừng; `session_id` khác nhau mỗi phiên.
- `test-play-event-input`: uuid sai, `played_ms` âm / quá lớn, `source_type` lạ, thiếu trường, kiểu sai.
- `test-share-link`: URL từng loại có `ref`, `parseShareRef` (uuid hợp lệ / rác / thiếu), chọn native vs copy, `AbortError` im lặng.
- `test-stats-range`: preset, bucket, chặn > 400 ngày.

**DB thật (thêm vào `DB`; chỉ chạy sau khi Alex chạy `0010`; foreground, có timeout; xong chạy `clean-test-data.mjs --fail-if-found` và báo kết quả):**
- `test-events`: tạo nghệ sĩ + 2 bài + 3 user tạm (`${tag}`); kiểm: `record_play` đúng `counted` (59.9s ✗, 60s ✓, hết bài ✓), clamp theo `duration`, dedupe theo `session_id`, chặn 1 lượt/60s, giới hạn 60/phút; **user không insert thẳng được**, không đọc được sự kiện người khác; user thường gọi `stats_*` → lỗi; admin gọi → số khớp dữ liệu đã chèn; `stats_user_listening` trả đúng lịch sử của 1 user và **ghi 1 dòng `admin_audit`**; user thường không đọc được `admin_audit`; xoá user → `user_id` thành NULL, số tổng giữ nguyên. Dọn trong `finally` (bài trước, nghệ sĩ sau vì FK), không nuốt lỗi xoá.
- `test-share-events`: `record_share_visit` — chặn thực thể không tồn tại / không đọc được; **tự mở link của mình không tính**; mở lần 2 trong 24h không tính; `sharer` lạ → lưu NULL; hai người mở khác nhau → 2 lượt; giới hạn 60 / giờ.

**Test trên app (APP):** `POST /api/events` — hợp lệ 204, payload sai 400, khách bị chuyển hướng; bài tạm có `${tag}`.

**Kiểm tay (Alex):** nghe 1 bài > 60s rồi xem ở trang admin sau khi plan 7 xong; hoặc kiểm tra bảng bằng SQL Editor `select count(*) from play_events`.

## 11. Việc Alex phải làm
1. Chạy `0010_events.sql` trong SQL Editor (tôi gửi nội dung).
2. Không cần key / cấu hình gì thêm.

## 12. Thứ tự task & tiêu chí xong
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | `0010_events.sql` (viết, **chưa chạy**) | Alex duyệt SQL |
| 2 | `play-tracker`, `play-event-input`, `share-link`, `stats-range` + test thuần | `pnpm test:unit` xanh |
| 3 | `track-events.ts`, `/api/events`, `use-play-tracking` | tsc + eslint sạch |
| 4 | Share: `share.ts`, `share-button`, `share-visit-beacon`, `/track/[id]`, sửa `playlist-actions` + trang nghệ sĩ / playlist | build sạch |
| 5 | RPC tổng hợp + `source` (đợi plan Player UI) | tsc sạch |
| 6 | Alex chạy `0010` → `test-events`, `test-share-events`, test APP | PASS + `clean-test-data --fail-if-found` sạch |

## 13. Câu hỏi đã chốt (Alex, 2026-12-04)
1. Admin **xem được từng người** (kèm `admin_audit` + ghi vào Privacy Policy ở K15).
2. Ngưỡng tính lượt nghe: **1 phút**.
3. "Chia sẻ" = chia sẻ **đường dẫn** (không phải thêm vào playlist); **một lượt chia sẻ = một người đã đăng nhập mở link** (không đếm lúc bấm nút); link cần đăng nhập, xem trước OG để sau.
4. **Không** làm thẻ chia sẻ lyric.
5. Xoá tài khoản giữ số liệu tổng, ẩn danh; dữ liệu thô giữ vô thời hạn trong giai đoạn này: **ổn**.
