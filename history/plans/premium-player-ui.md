# Plan 6/7 — Giao diện player (bản cơ bản)

**Trạng thái:** ĐÃ DUYỆT (Alex, 2026-12-04: 4/4 câu OK). Chưa có dòng code nào. Viết ở mức cơ bản, dễ hiểu (như Alex yêu cầu cho plan 5).
**Ước lượng:** ≈ 22 giờ.
**Phụ thuộc:** plan 1 (Premium, `<PremiumGate>`), plan 2 (nút Share, `source`), plan 3 (tóm tắt AI của bài), plan 4 (API autoplay / mood queue). **Không phụ thuộc plan 5** (đang tạm dừng).

## 1. Làm cái gì, nói bằng lời thường
Sáu việc, đều là thứ người dùng nhìn thấy và bấm được:

| # | Tính năng | Bạn thấy gì | Ai dùng |
|---|---|---|---|
| A | **Menu "…" / chuột phải ở mọi bài** | Bấm "…" hoặc chuột phải vào dòng bài → Add to queue · Play next · Add to playlist · Share · Go to artist. (Hiện giờ chỉ có menu "…" trong playlist, và chỉ có mục "Remove".) | Mọi người |
| B | **Hàng đợi kéo thả + Autoplay + chip mood** | Trong panel Queue: **kéo bài để đổi thứ tự**; công tắc **Autoplay** (hết nhạc thì tự thêm bài giống gu); hàng chip **Chill · Sad · Energetic…** bấm vào là tạo hàng đợi theo mood; ô gõ "tập gym, học bài đêm khuya…" | Kéo thả: mọi người. Autoplay + mood: **Premium** |
| C | **Lyrics toàn màn hình (immersive)** | Nút phóng to ở thanh player → cả màn hình: ảnh bìa mờ làm nền, lời bài hát chữ rất lớn, dòng đang hát sáng lên và tự cuộn, bấm dòng để tua, nút phát / tạm dừng / bài trước / sau. Bấm Esc để đóng | **Premium** |
| D | **Dịch lyrics** | Trong lyrics (cả panel nhỏ lẫn toàn màn hình) có nút **Translate** → chọn ngôn ngữ (Vietnamese, English, Japanese, Korean, Chinese, Spanish) → bản dịch hiện nhỏ ngay dưới từng dòng gốc | **Premium** |
| E | **"About this song"** | Thẻ trong panel Now playing: tóm tắt ngắn bài nói về gì, mood, thể loại, ngôn ngữ (lấy từ phân tích AI đã lưu ở plan 3, **không tốn lệnh AI khi xem**) | Mọi người |
| F | **Nguồn phát** | Việc ngầm: app nhớ bài được phát từ đâu (playlist / nghệ sĩ / search / autoplay…) để thống kê ở plan 2 chính xác hơn | — |

## 2. Cái gì **không** làm
- **Hiệu ứng sóng nhạc thật (visualizer):** không làm. Nó cần đọc tín hiệu âm thanh thật, mà plan 5 (phần cần việc đó) đang tạm dừng. Thay vào đó ở chế độ toàn màn hình, nền **ảnh bìa mờ chuyển động nhẹ** — đẹp, rẻ, không cần cấu hình gì thêm.
- **Màu chủ đạo lấy từ ảnh bìa:** không làm (đọc điểm ảnh bị chặn nếu kho ảnh không bật CORS). Dùng ảnh bìa làm mờ là đủ đẹp.
- Phím tắt: không (Alex đã bỏ).
- Hàng đợi chia sẻ / nghe chung: ngoài phạm vi (Listen Together để sau).

## 3. Cách làm, nói đơn giản
- **Store player (`player-store.ts`)** thêm 4 thao tác nhỏ: `append` (thêm cuối hàng đợi), `playNext` (chèn ngay sau bài đang phát), `move(từ, đến)` (kéo thả), và `source` (nhớ nguồn phát). `play(queue, index)` nhận thêm tham số tuỳ chọn `source`.
- **Menu bài:** một component dùng chung `TrackMenu` (thay `track-row-menu.tsx`, giữ mục "Remove from this playlist" khi ở trong playlist). "Add to playlist" mở danh sách playlist của bạn để bấm thêm (dùng lại hành động `addTrack` có sẵn) và có mục "New playlist". Gắn vào `track-list.tsx`, trang search (`result-list.tsx`) và panel Queue.
- **Kéo thả hàng đợi:** dùng kéo thả có sẵn của trình duyệt (không thêm thư viện). Chỉ kéo được các bài **sắp phát** (không kéo bài đang phát); có thêm nút "lên / xuống" bằng bàn phím cho người không dùng chuột.
- **Autoplay:** khi bài đang phát là bài cuối hàng đợi (còn ≤ 1 bài sắp phát) và Autoplay bật, app gọi `GET /api/queue/similar` (plan 4) lấy vài bài giống, thêm vào cuối. Chỉ Premium, mặc định bật cho Premium, tắt được. Lỗi / hết bài gợi ý → bỏ qua im lặng, nhạc dừng như cũ.
- **Chip mood / ô gõ:** gọi `POST /api/queue/mood` (plan 4), kết quả **thay thế các bài sắp phát** (bài đang phát giữ nguyên), nguồn `queue`.
- **Toàn màn hình:** component `immersive-player.tsx` (overlay `fixed inset-0`), tái dùng phần hiển thị lời của `lyrics-panel.tsx` (tách thành `lyrics-view.tsx` dùng chung, chữ to hơn). Nền: ảnh bìa phóng to + `blur` (CSS thuần, không đọc điểm ảnh).
- **Dịch lyrics:** route `POST /api/lyrics/translate` `{ trackId, lang }` → danh sách dòng dịch. Server: kiểm Premium, đọc lyrics bằng client của người dùng (RLS), **tra bảng nhớ chung `lyrics_translations`** (đã có thì trả ngay, không gọi AI), chưa có thì gọi AI (`src/infra/ai.ts` của plan 3) dịch **từng nhóm ≤ 60 dòng**, kiểm số dòng trả về đúng bằng số dòng gửi (sai thì thử lại 1 lần, vẫn sai thì báo lỗi, không hiện bản dịch hỏng), rồi lưu lại cho mọi người dùng chung. Bài chỉ có lời không mốc thời gian vẫn dịch được. Không hạn mức (Alex đã bỏ hạn mức AI); bản dịch dùng chung nên mỗi bài + mỗi ngôn ngữ chỉ tốn AI **một lần**.
- **About this song:** đọc `track_ai_tags.summary / moods / genres / language` (RLS cho đọc nếu thấy bài). Chưa có dữ liệu (plan 3 chưa chạy backfill) → không hiện thẻ.

## 4. Cơ sở dữ liệu
Một migration nhỏ `supabase/migrations/0014_lyrics_translations.sql` (Alex chạy trong SQL Editor):
- Bảng `lyrics_translations(track_id → tracks on delete cascade, lang text, lines jsonb, model text, source_hash text, created_at, primary key (track_id, lang))`.
- RLS: người đăng nhập **đọc** được khi đọc được bài (`exists (select 1 from tracks t where t.id = track_id)`); **không có policy ghi** → chỉ server (service role) ghi.
- `source_hash` = băm lyrics gốc: admin sửa lyrics thì bản dịch cũ coi như hết hạn và dịch lại.

## 5. Bảo mật / quyền
- Mọi route mới chỉ cho người đã đăng nhập (proxy). Dịch lyrics, autoplay, mood: chưa Premium → **403 `premium_required`**, UI hiện `<PremiumGate>` (mờ + khoá → dialog nâng cấp).
- Lyrics là văn bản không tin cậy đưa vào AI: bản dịch chỉ được dùng sau khi **kiểm đúng số dòng + chỉ là chuỗi ngắn**; hiển thị bằng React (tự thoát ký tự), không chèn HTML.
- Lyrics có thể có bản quyền và được gửi tới nhà cung cấp AI để dịch → ghi chú trong Privacy (K15), như plan 3.

## 6. Rủi ro
- **Chất lượng dịch** phụ thuộc model AI của Alex; bài thơ / lời lóng tiếng Việt có thể dịch gượng. Xem thử vài bài trước khi quảng bá.
- **Kéo thả bằng cảm ứng (điện thoại)** của kéo thả có sẵn trình duyệt hay kém; ghi rõ: kéo thả tốt trên máy tính, trên điện thoại có nút lên / xuống.
- **Toàn màn hình + iPhone Safari:** thanh địa chỉ che bớt; dùng `100dvh`. Cần thử.
- Ảnh bìa lớn nền mờ tốn GPU trên máy yếu → có thể tắt hiệu ứng chuyển động khi hệ điều hành bật "giảm chuyển động" (`prefers-reduced-motion`).

## 7. Test (theo `CLAUDE.md`)
**Chạy ngay, không DB, không mạng (thêm vào `UNIT`):**
`test-player-store` (mở rộng bộ sẵn có: `append`, `playNext` khi hàng đợi rỗng / ở cuối, `move` không kéo bài đang phát, không vượt biên, `source` đi theo `play`) · `test-queue-move` (hàm thuần tính lại `index` sau khi `move` / `remove`) · `test-autoplay-trigger` (khi nào nên gọi: còn ≤ 1 bài, không gọi hai lần liên tiếp, repeat all / one thì không gọi, tắt Autoplay thì không gọi) · `test-translate-input` (`lang` hợp lệ, `trackId` là uuid) · `test-translate-chunks` (chia nhóm ≤ 60 dòng, giữ dòng trống, kiểm số dòng trả về, mốc thời gian không bị lẫn vào bản dịch) · `test-about-song` (tóm tắt thiếu dữ liệu thì không hiện).
**DB thật (chỉ sau khi Alex chạy `0014`; foreground, có timeout; xong chạy `clean-test-data.mjs --fail-if-found` và báo kết quả):** `test-translate-db` — nghệ sĩ + bài tạm (`${tag}`) có lyrics; AI **giả** (không gọi OpenAI thật): Free → 403; Premium → dịch + lưu; lần 2 cùng bài + cùng ngôn ngữ **không gọi AI** (cache); sửa lyrics → bản dịch cũ hết hạn; user thường không ghi trực tiếp vào bảng được (RLS); bài Suno private của người khác không đọc được bản dịch. Dọn trong `finally` (bài trước, nghệ sĩ sau).
**Kiểm tay (Alex, ~10 phút):** chuột phải một bài → Play next / Add to queue; kéo bài trong Queue; bật Autoplay rồi nghe hết bài cuối; bấm chip Chill; mở toàn màn hình, dịch một bài sang tiếng Anh; xem thẻ About this song.

## 8. Thứ tự làm
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | Store: `append / playNext / move / source` + test thuần | `test:unit` xanh |
| 2 | Menu bài chung `TrackMenu` + gắn vào danh sách / search / queue | build sạch, Alex thử |
| 3 | Queue: kéo thả + công tắc Autoplay + chip mood + ô gõ (gọi API plan 4) | Alex thử |
| 4 | Tách `lyrics-view.tsx` + toàn màn hình + nút ở player-bar | Alex thử |
| 5 | About this song | thẻ hiện đúng |
| 6 | `0014` (Alex chạy) + dịch lyrics + `test-translate-db` | PASS + dọn sạch |
Nếu thiếu giờ, cắt từ dưới lên: **dịch lyrics (6) → About (5) → toàn màn hình (4)**; giữ menu bài + hàng đợi (1–3) vì plan 4 cần.

## 9. Việc Alex phải làm
1. Chạy `0014_lyrics_translations.sql` trong SQL Editor (chỉ khi làm bước 6).
2. Kiểm tay (mục 7).

## 10. Câu hỏi cho Alex
1. Phân quyền: **menu bài, kéo thả, About = Free**; **Autoplay, mood, toàn màn hình, dịch lyrics = Premium** — đồng ý?
2. **Bỏ visualizer sóng nhạc thật**, dùng nền ảnh bìa mờ — đồng ý?
3. Danh sách ngôn ngữ dịch: Vietnamese, English, Japanese, Korean, Chinese, Spanish — đủ chưa?
4. Cắt thứ tự (dịch → About → toàn màn hình) nếu thiếu giờ — ổn không?
