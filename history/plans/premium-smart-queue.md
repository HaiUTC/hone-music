# Plan chi tiết 4/7 — Hàng đợi & playlist thông minh (Autoplay theo mood, Mood queue, Daily Mix, AI Playlist, Release Radar, Blend)

**Trạng thái:** bản 2 — ĐÃ CHỐT (Alex, 2026-12-04): **bỏ AI DJ**, **bỏ mọi hạn mức AI**, Blend cần người kia chấp nhận, **làm Blend trong 48h**, chấp nhận catalog nhỏ. Chưa có dòng code nào.
**Vai trò:** "phần ăn tiền" của đợt AI. Toàn bộ dựa trên **embedding + mood tag của plan 3** (`match_tracks`, `similar_tracks`, `track_ai_tags`) và **lịch sử nghe của plan 2** (`play_events`). Hai plan đó phải xong trước.
**Ước lượng:** A nền (taste + xếp hạng) ≈ 4h · B API similar + mood ≈ 5h · C Daily Mix ≈ 4h · D Release Radar ≈ 1.5h · E AI Playlist ≈ 3.5h · F Blend ≈ 5h · test ≈ 4h → **≈ 27h** (AI DJ đã bỏ).
**Phụ thuộc:** plan 1 (`isPremium`, `requirePremium`, `<PremiumGate>`), plan 2 (`play_events` + tham số `source`), plan 3 (embedding, tag, `ai.ts`). Client của queue (nút / chip / provider autoplay) **thuộc plan 6 (Player UI)**; plan này cung cấp API + hook, không sửa `player-store` / `queue-panel`.

## 1. Hiện trạng đã đọc
- `player-store.ts`: `queue`, `index`, `playing`, `shuffle`, `repeat`; `play(queue, index)` đặt **cả hàng đợi**; `next(auto)` hết hàng đợi + repeat off → `{playing:false}` (**điểm gắn autoplay**, dòng 42-53); chưa có `append` / `playNext`.
- `/api/tracks` chỉ có `?artist=` và `?ids=`; mọi bài qua `toListTrack` (kèm `access` từ plan 1).
- `queue-panel.tsx`: 2 tab Queue / Recently played; không có khối smart queue.
- Playlist: `createPlaylist()` (action) tạo "My Playlist #n"; thêm bài `addTrack` / insert `playlist_tracks`; **playlist cộng tác** (`playlist_members`, `playlist_invites`, RPC `join_playlist`) — tái dùng cho Blend. Trigger `handle_new_playlist` tự thêm chủ vào members + tạo mã mời.
- `likes` và `artist_follows` có RLS **chỉ đọc của mình** → **không đọc được gu của người khác** (ảnh hưởng Blend).
- Home (`(app)/page.tsx` → `home-sections.tsx`): Liked Songs + thư viện, Featured playlists, Artists. Chỗ thêm section "Made for you".
- DB hiện **10 bài / 2 nghệ sĩ** → mọi thuật toán phải **chạy được và không vỡ khi catalog nhỏ** (hết bài thì trả ít hơn, không lặp, không lỗi).
- Chưa có mood tag / embedding thật: **chỉ có sau khi plan 3 chạy xong migration + backfill**.

## 2. Phân quyền gói (đã chốt)
| Tính năng | Free | Premium | Gọi AI lúc chạy? |
|---|---|---|---|
| Autoplay theo gu (hết hàng đợi tự thêm bài giống) | ❌ (dừng như cũ) | ✅ | **Không** (vector đã lưu) |
| Mood queue — chip mood | ❌ | ✅ | **Không** |
| Mood queue — gõ tự do ("tập gym") | ❌ | ✅ | Có (1 embedding + 1 chat nhỏ) |
| Daily Mix | khoá (thấy thẻ) | ✅ | **Không** |
| AI Playlist | ❌ | ✅ | Có (embedding + chat) |
| Blend | ❌ | ✅ (người khởi tạo) | **Không** |
| Release Radar | ✅ | ✅ | **Không** |
**Không có hạn mức AI** (Alex chốt). Mọi API Premium: chưa đăng nhập → 401 (proxy); chưa Premium → **403 `{error:"premium_required"}`**; AI chưa cấu hình / lỗi → vẫn chạy ở **chế độ không-AI** nếu có thể (xem từng phần).
Nguyên tắc chi phí: **thiết kế để phần lớn lượt dùng KHÔNG tốn lệnh AI** (autoplay, chip mood, Daily Mix, Blend dùng vector đã lưu).

## 3. Phần A — Nền: gu người nghe + xếp hạng (thuần logic, test được)
Tất cả là hàm thuần `src/use-cases/recommend/*.ts` (không đụng mạng / DB), tách khỏi truy vấn:
| File | Việc |
|---|---|
| `taste-weights.ts` | Trọng số tín hiệu: **like = +1.0** (giảm dần theo tuổi, bán rã 60 ngày) · **nghe hết bài (`completed`) = +0.6** · **lượt tính (`counted`) = +0.4** · **bỏ qua (`played_ms` 2–59s, chưa completed) = −0.5** · **bài của nghệ sĩ đã follow = +0.3** (cộng thêm). Hằng số ở một chỗ |
| `mix-vector.ts` | Vector trung bình **có trọng số** của nhiều embedding; xử lý trọng số âm (trừ vector bỏ qua, nhưng kẹp để không đảo hướng), chuẩn hoá L2, bỏ vector toàn 0, trả `null` nếu không đủ tín hiệu |
| `mmr.ts` | Maximal Marginal Relevance: chọn dãy bài vừa liên quan vừa **đa dạng** (λ = 0,7), **trần số bài / nghệ sĩ** (tối đa 2 mỗi 10 bài), loại `exclude` |
| `energy-curve.ts` | Đường cong năng lượng mục tiêu theo `shape`: `arc` (mặc định), `workout` (tăng → đỉnh → giữ), `focus` (thấp, phẳng), `wind-down` (giảm dần), `party` (nhiều đỉnh); `arrange(pool, length, shape)` chọn tham lam: mỗi vị trí chọn bài tối đa hoá `relevance − α·|energy − e_t| − β·lặp nghệ sĩ`; bài thiếu `energy` coi là 0,5 kèm phạt nhẹ |
| `mood-map.ts` | Chip mood → `{moods, shape, energyRange}` (vd. energetic → workout, chill → wind-down, focus → focus, party → party, sad / romantic / nostalgic / dreamy → arc thấp) |
| `daily-seed.ts` | Xáo trộn **ổn định theo (user, ngày)** (PRNG có hạt giống) để mix không đổi trong ngày, đổi sang ngày mai |
| `mix-clusters.ts` | Gom bài đã thích theo **mood chủ đạo** (từ tag) → các cụm; cụm < 5 bài thì gộp; dựng tên "Chill Mix", "Sad Mix"… từ từ vựng mood (không cần LLM) |
| `blend-merge.ts` | Trộn hai danh sách ứng viên (xen kẽ nguồn, loại trùng) + tính **% hợp gu** = độ giống cosin giữa hai vector gu, quy về 0–100 |
| `mood-intent.ts` | Prompt + validate JSON cho "ý định" của câu gõ tự do: `{shape, moods[], energyMin, energyMax}` (ép về từ vựng, kẹp 0..1) |

**Truy vấn dữ liệu** (`src/use-cases/recommend/*.ts` có DB, dùng client của user nên **RLS luôn áp dụng**):
- `loadTaste(sb, userId)`: likes (kèm `created_at`), `play_events` 90 ngày gần nhất của chính user (cột `track_id, played_ms, completed, counted, created_at`), `artist_follows`; lấy embedding các bài liên quan từ `track_embeddings` (RLS đọc được vì bài hiển thị được). Trả `{vector, seenIds, likedIds, followedArtistIds}`.
- Cold start (chưa có like / lượt nghe): **không lỗi** — dùng bài của các playlist featured + bài mới nhất, xáo theo `daily-seed`, giới hạn 2 bài / nghệ sĩ.
- **Phụ thuộc dữ liệu AI:** bài chưa có embedding / tag **không bị loại hẳn**: vẫn đi vào nhóm dự phòng (cùng nghệ sĩ, mới nhất) để catalog nhỏ hoặc bài chưa lập chỉ mục không làm trống kết quả.

## 4. Phần B — API hàng đợi (hợp đồng với plan 6)
### 4.1 `GET /api/queue/similar?track=<id>&seed=<csv id gần nghe>&exclude=<csv id>&limit=<n ≤ 20>` → `ListTrack[]`
- Premium-only. Vector tìm = **trung bình có trọng số** của bài hiện tại (trọng số 1) + tối đa 4 bài `seed` gần nhất (giảm dần 0,7 / 0,5 / 0,35 / 0,25) — giúp "đi tiếp" mạch nghe thay vì bám đúng 1 bài.
- `match_tracks` (plan 3, **không gọi AI**) lấy 60 ứng viên → loại `exclude`, bài **đã nghe trong 24h** (đọc `play_events` của chính user), bài bị khoá nếu cần (không: Premium nghe hết) → **liên tục về năng lượng** (|Δenergy| ≤ 0,35 so với bài hiện tại khi có tag) → **MMR** (λ 0,7, trần 2 bài / nghệ sĩ) → `limit` bài.
- Không có embedding cho bài hiện tại → dự phòng: cùng nghệ sĩ + cùng mood tag + mới nhất.
- Trả `ListTrack` qua `toListTrack` / `resolveTracks` (giữ `access`, `src`).
### 4.2 `POST /api/queue/mood` body `{ mood?: Mood, prompt?: string, length?: number (≤ 30, mặc định 20) }` → `ListTrack[]`
1. Premium-only; phải có đúng một trong `mood` / `prompt`.
2. **Chip mood (không AI):** lọc `track_ai_tags.moods @> {mood}` → ứng viên (kèm bài không tag, điểm thấp) → `arrange(pool, length, shape của mood)`.
3. **Gõ tự do:** `embed([prompt])` (dùng cache truy vấn của plan 3) + `chatJson` lấy `mood-intent` (lỗi / chưa cấu hình AI → bỏ bước chat, dùng `shape: arc`) → `match_tracks` 60 ứng viên → lọc theo `moods` / khoảng `energy` nếu có → `arrange`.
4. Trả ít hơn `length` nếu catalog không đủ; **không lặp bài**; mảng rỗng → client hiện "Not enough songs yet".
5. `prompt` ≤ 200 ký tự; kiểm tra input bằng hàm thuần `queue-input.ts` (`mood` ∈ từ vựng, `length` kẹp 1–30).
### 4.3 Hook client cho plan 6
Plan 6 gọi hai API trên trong `<AutoplayBridge/>` / khối "Smart queue"; plan này **không sửa** `player-store`, `queue-panel`. Ghi `source = {type:'queue'}` (plan 2) khi bài do autoplay / mood queue thêm vào.

## 5. Phần C — Daily Mix (Premium)
- Trang `src/app/(app)/made-for-you/page.tsx` (danh sách mix) + `made-for-you/[kind]/page.tsx` (`daily-mix-1..4`, `discover`, `release-radar`) — hiển thị như **playlist ảo** (ảnh ghép từ cover 4 bài, tên, mô tả "Vũ, JustaTee và nhiều hơn", nút Play, **"Save as playlist"** tạo playlist thật bằng use-case playlist có sẵn).
- Thuật toán mỗi mix (**không gọi AI**): lấy cụm từ `mix-clusters` → vector tâm cụm → `match_tracks` → **60% gần gu đã thích** (bài / nghệ sĩ quen) + **40% mới** (chưa like, chưa nghe 30 ngày) → `daily-seed` xáo ổn định → MMR → tối đa 30 bài. Mix có < 5 bài **không hiện**. Số mix = số cụm hợp lệ (tối đa 4) + 1 mix **Discover** (toàn bài chưa nghe).
- Free: thấy thẻ mix **mờ + khoá** (`<PremiumGate>`), API / trang chi tiết 403 phía server.
- Không cache bền (tính khi xem, rẻ vì không gọi AI); `connection()` + `<Suspense>` + skeleton theo mẫu `home-sections.tsx`.
- Component `<MadeForYou/>` (server) cho Home: hàng "Made for you" (Daily Mix + Release Radar). **Đặt lên Home do tôi nối** (file chung).

## 6. Phần D — Release Radar (Free)
- Bài **mới trong 14 ngày** (`tracks.created_at`) của nghệ sĩ user **đang follow**; chưa follow ai / không có bài mới → "New on Hone" (bài mới nhất toàn app). Không AI, không Premium.
- Trang `made-for-you/release-radar`; section trên Home. Chưa có thông báo đẩy (ngoài phạm vi; ghi ở K15 / backlog).

## 7. Phần E — AI Playlist (Premium, không hạn mức)
- Server action `createAiPlaylist({ prompt, length })` trong `src/app/(app)/playlist/ai-actions.ts`:
  1. `requirePremium`; `prompt` 3–200 ký tự (hàm thuần `ai-playlist-input.ts`).
  2. Chọn bài như **mood queue (gõ tự do)**: `embed` + `mood-intent` + `match_tracks` + `arrange`, `length` mặc định 20 (≤ 30).
  3. `chatJson` đặt **tên (≤ 50 ký tự) + mô tả (≤ 160)** từ prompt + vài tên bài chọn (**chỉ dùng dữ kiện được đưa vào, không bịa**); AI lỗi → tên mặc định theo prompt ("Mood: <prompt cắt>").
  4. Tạo playlist **private** của user (như `createPlaylist`, nhưng nhận `name` / `description`), chèn `playlist_tracks` theo thứ tự, **một lượt** (rollback / xoá playlist nếu chèn bài lỗi); trả `playlistId` → client `router.push`.
- UI `src/components/ai-playlist-modal.tsx`: ô nhập, gợi ý câu mẫu (chip), chọn độ dài, trạng thái "Creating…", thông báo lỗi / "Not enough songs". Điểm vào là mục **"AI playlist"** trong `create-menu.tsx` — **tôi nối ở file chung**.
- Không đủ bài (< 5 sau lọc) → không tạo playlist rỗng, báo rõ.

## 8. Phần F — Blend (Premium, cần người kia chấp nhận)
Vì `likes` / `play_events` chỉ đọc được của mình, Blend dùng **luồng chấp nhận** (đồng ý của người kia là điều kiện để dùng dữ liệu của họ):
1. Từ trang `/user/[id]` người A bấm **Blend** (Premium) → server tạo `blends(code, user_a, status='pending')` + một **playlist cộng tác private** (chỉ A là thành viên, rỗng) → trả link `/blend/<code>` (copy / share).
2. B (đã đăng nhập; không cần Premium để *tham gia*, nhưng bài Premium vẫn khoá nếu B free) mở `/blend/<code>` → thấy "A invites you to a Blend" → **Accept**.
3. `acceptBlend(code)` (server action, **service role sau khi xác thực cả hai**): thêm B vào `playlist_members` → đọc gu của **cả hai** → `blend-merge` (xen kẽ, loại trùng, MMR, ~25 bài) + `match_pct` → ghi `playlist_tracks` → `status='active'`.
4. Cả hai là thành viên của playlist (dùng nguyên cơ chế cộng tác hiện có); nút **Update blend** (mỗi thành viên, tối đa 1 lần / ngày) tính lại.
- Migration `0013_discovery.sql`: `blends(playlist_id pk → playlists on delete cascade, code uuid unique default gen_random_uuid(), user_a → profiles, user_b → profiles null, match_pct int, status check in ('pending','active'), updated_at)`; RLS: thành viên đọc của mình; **không** policy ghi trực tiếp (chỉ server qua service role); RPC `blend_preview(code)` (security definer) trả tên người mời / playlist cho trang `/blend/<code>` (mẫu `playlist_invite_preview`).
- Ràng buộc: không tự Blend với chính mình; một cặp (A, B) tối đa 1 blend active; lời mời **hết hạn sau 7 ngày** nếu chưa chấp nhận; người thứ ba mở link đã dùng → "This invite was already used".
- UI: nút Blend trong `profile-view.tsx` / `user-profile-view.tsx` (nút nhỏ; **file chung**, tôi nối), trang `/blend/[code]`, hiển thị "**84% match**" ở header playlist blend (nếu playlist có hàng `blends`).

## 9. AI DJ — **ĐÃ BỎ** (Alex, 2026-12-04)
Không làm `/api/dj/next`, `dj_lines`, `use-ai-dj.ts`, `dj-schedule.ts`. Plan 5 không cần điểm gắn DJ vào player.

## 10. Database
- **Không có migration cho A–E** (dùng bảng của plan 2 + 3; Daily Mix tính khi xem).
- `supabase/migrations/0013_discovery.sql` (cho Blend): `blends`, RPC `blend_preview` (mục 8). Idempotent (`create table if not exists`, `drop policy if exists`).

## 11. Kế hoạch test (tuân thủ `CLAUDE.md`)
Use-case nhận **`ai` (embed / chat) và `now` làm tham số** (dependency injection) để test thay bằng bản giả — **test không gọi API AI thật**.
**Thuần logic (thêm vào `UNIT`, chạy ngay):** `test-taste-weights` · `test-mix-vector` (trung bình, trọng số âm, chuẩn hoá, toàn 0 → null) · `test-mmr` (đa dạng, λ cực trị, trần nghệ sĩ, loại exclude) · `test-energy-curve` (từng `shape`, thiếu `energy`, pool nhỏ hơn length, không lặp) · `test-mood-map` · `test-daily-seed` (ổn định trong ngày, đổi theo ngày, đổi theo user) · `test-mix-clusters` · `test-blend-merge` (xen kẽ, loại trùng, % match) · `test-mood-intent` (ép từ vựng, kẹp 0..1, JSON rác) · `test-queue-input` · `test-ai-playlist-input`.
**DB thật (thêm vào `DB`; chỉ chạy sau khi Alex chạy migration 0010–0013 và plan 3 đã có `track_embeddings`; foreground, có timeout; xong chạy `clean-test-data.mjs --fail-if-found` và báo kết quả):**
- `test-discovery`: nghệ sĩ + ~12 bài tạm (`${tag}`) với **vector tổng hợp cố định** (vector cơ sở, không gọi AI) + tag do service role chèn + 3 user tạm (free / premium / admin): `similar` trả đúng thứ tự gần nhất, loại `exclude` và bài nghe 24h, **RLS** (bài Suno private của người khác không bị gợi ý), cold start không lỗi, catalog nhỏ → trả ít bài; mood chip lọc đúng tag; `createAiPlaylist` với `ai` giả → playlist + `playlist_tracks` đúng thứ tự, rollback khi lỗi chèn, **403 cho Free**; Daily Mix đúng cụm, mix < 5 bài không hiện; Release Radar đúng nghệ sĩ follow + 14 ngày; **Blend:** A không đọc được likes của B (RLS), `acceptBlend` thêm đúng 2 thành viên + tính match, người thứ ba không chấp nhận được lời mời đã dùng, tự Blend bị chặn, lời mời hết hạn. Dọn trong `finally` (playlist → bài → nghệ sĩ → user, không nuốt lỗi xoá).
**Test trên app (APP):** `/api/queue/similar`, `/api/queue/mood`: khách chuyển hướng, Free 403, Premium 200 (user premium tạm tạo bằng `subscriptions` qua service role như plan 1), input sai 400.
**Kiểm tay (Alex):** nghe hết hàng đợi xem Autoplay nối bài hợp mood; chip mood; gõ "tập gym"; Daily Mix; AI Playlist; Blend với tài khoản thứ hai.

## 12. Thứ tự task & đường cắt
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | Phần A: 11 module thuần + test thuần | `pnpm test:unit` xanh |
| 2 | `loadTaste` + `similar` + `mood` use-case (DI `ai`) + route + input validate | tsc + eslint sạch |
| 3 | Release Radar (D) + trang `made-for-you` + `<MadeForYou/>` | build sạch |
| 4 | Daily Mix (C) | build sạch |
| 5 | AI Playlist (E) + modal | build sạch |
| 6 | Alex chạy migration; plan 3 backfill xong → `test-discovery` (DB) + APP | PASS + dọn sạch |
| 7 | Blend (F) + `0013` + trang `/blend/[code]` | test Blend PASS |

## 13. Rủi ro
- **Catalog nhỏ (10 bài):** Daily Mix chỉ có 1–2 cụm, mood queue ngắn; thuật toán đúng nhưng demo kém ấn tượng cho tới khi có nhiều bài. Các hàm đều xử lý "pool nhỏ".
- **Chất lượng mood** suy từ lời (plan 3 A4); `energy` là tín hiệu mềm → admin chỉnh tay được.
- **Phụ thuộc chuỗi:** mọi thứ cần plan 3 đã chạy `0012` + backfill; nếu AI chưa cấu hình, tính năng rơi về chế độ không-AI (kết quả kém hơn nhưng không vỡ).
- **Chi phí AI:** autoplay / chip mood / Daily Mix / Blend **không** gọi AI; AI Playlist và mood tự do **có gọi AI nhưng không có hạn mức** (Alex chốt) → theo dõi hoá đơn OpenAI; nếu bị lạm dụng thì thêm giới hạn sau.
- **Riêng tư Blend:** chỉ dùng dữ liệu của người kia **sau khi họ chấp nhận**; ghi vào Privacy Policy (K15).

## 14. Câu hỏi đã chốt (Alex, 2026-12-04)
1. Phân quyền như mục 2; **bỏ AI DJ**.
2. **Bỏ hạn mức** cho mọi phần AI.
3. Blend cần người kia chấp nhận.
4. AI DJ bỏ hẳn.
5. **Làm Blend trong 48h.**
6. Chấp nhận catalog nhỏ khi demo.
