# Plan 5/7 — Phát nhạc mượt hơn (bản cơ bản)

**Trạng thái: TẠM DỪNG (Alex, 2026-12-04) — chưa làm, chưa tính vào 48h; Alex nghiên cứu thêm rồi quay lại.** Bản 2, rút gọn theo yêu cầu của Alex (2026-12-04): **mức cơ bản, dễ hiểu, không phím tắt**. Chờ Alex duyệt, chưa có dòng code nào.
**Ước lượng:** ≈ 19 giờ (đã bỏ thêm tốc độ phát, Alex: "chỉ cần vài setup cơ bản").
**Phụ thuộc:** plan 1 (biết ai là Premium, chặn bài khoá) và plan 2 (đếm lượt nghe).

## 1. Làm cái gì, nói bằng lời thường
Hiện giờ app chỉ có **một** trình phát. Khi hết bài, nó mới bắt đầu tải bài kế → có một khoảng lặng giữa hai bài, và bài lỗi thì im lặng. Plan này làm cho việc nghe **liền mạch và đỡ lỗi**:

| Tính năng | Nó là gì | Ai dùng |
|---|---|---|
| **Nối bài liền mạch (gapless)** | Bài kế được tải sẵn trong lúc bài hiện tại đang phát, hết bài là phát ngay, gần như không có khoảng lặng | Mọi người |
| **Cân bằng âm lượng (normalize)** | Bài nào quá to thì tự hạ xuống, để chuyển bài không bị giật mình vì chênh âm lượng | Mọi người (tắt được) |
| **Hẹn giờ tắt nhạc (sleep timer)** | Chọn 15 / 30 / 45 / 60 phút hoặc "hết bài này", nhạc nhỏ dần rồi tắt | Mọi người |
| **Chuyển bài chồng nhau (crossfade)** | Cuối bài này nhỏ dần trong khi bài kế to dần, chồng lên nhau 1–12 giây | Premium |
| **Tự sửa lỗi** | Bài không tải được thì báo "Can't play …" rồi qua bài kế; nghe quá lâu bị hết hạn link thì tự xin link mới và phát tiếp đúng giây cũ | Mọi người |
| **Điều khiển từ màn hình khoá / phím media** | Hiện thanh tua, nút tua 10 giây, đúng tên bài + ảnh bìa | Mọi người |

## 2. Cái gì **không** làm ở plan này
- **Phím tắt:** bỏ (Alex yêu cầu).
- **Đổi tốc độ phát:** bỏ (giữ hộp cài đặt chỉ còn **3 mục**).
- **EQ (chỉnh bass / treble):** bỏ khỏi đợt này, để sau. Nó là phần phức tạp nhất và đòi hỏi cấu hình thêm cho kho nhạc (CORS).
- **Tăng âm lượng cho bài nhỏ:** không làm; normalize chỉ **hạ** bài to (đơn giản, an toàn, không gây méo tiếng).
- **iPhone:** chỉ có nối bài liền mạch; **crossfade và đổi âm lượng tự động không chạy trên iPhone** (iOS không cho code chỉnh âm lượng). Vẫn nghe bình thường.

## 3. Cách làm (đơn giản)
- Thay **1 trình phát** bằng **2 trình phát luân phiên**: A đang phát, B nạp sẵn bài kế. Hết bài A thì B phát luôn, rồi A lại nạp bài tiếp theo.
- Crossfade và normalize chỉ dùng **âm lượng của trình phát** (không cần công nghệ âm thanh phức tạp, **không cần đổi cấu hình kho nhạc**, nên không có rủi ro CORS như bản trước).
- Muốn biết trước bài kế là bài nào (kể cả khi bật shuffle), cần sửa nhỏ `player-store.ts`: **chọn sẵn bài kế rồi mới phát** thay vì chọn ngẫu nhiên đúng lúc bấm Next.
- Không làm hỏng những thứ đang chạy: bố cục thanh player giữ nguyên, nút cũ giữ nguyên; chỉ thêm 1 nút nhỏ **"Playback settings"** (icon thanh trượt) mở hộp cài đặt chỉ có **3 mục**: **Normalize** (bật/tắt) · **Crossfade** (thanh trượt 0–12 giây, mặc định tắt) · **Hẹn giờ tắt nhạc**. Crossfade là mục Premium: hiện mờ + ổ khoá, bấm vào ra dialog nâng cấp (của plan 1).
- Cài đặt lưu **trên từng máy** (chưa đồng bộ giữa điện thoại và máy tính).

## 4. Chi tiết kỹ thuật (để tôi làm, Alex có thể bỏ qua)
**Logic thuần (test được, không cần trình duyệt):** `src/use-cases/playback/`
- `next-index.ts` — chọn bài kế (shuffle, repeat, bỏ bài bị khoá).
- `crossfade-plan.ts` — khi nào bắt đầu chồng bài; **không** crossfade khi: repeat một bài, bài kế chưa tải xong, bài quá ngắn, hết hàng đợi, hẹn giờ "hết bài này"; bấm Next tay thì chuyển nhanh 0.25 giây.
- `normalize-gain.ts` — mức hạ âm lượng từ độ to đã đo của bài (mục tiêu −16 LUFS, chỉ hạ, tối đa 12 dB; bài chưa đo thì giữ nguyên).
- `loudness.ts` — **bộ đo độ to** (chuẩn BS.1770: lọc K-weighting, khối 400 ms, cổng −70 / −10).
- `sleep-timer.ts` — máy trạng thái hẹn giờ, dùng giờ thật (`Date.now()`) nên tab chạy nền không bị lệch; nhỏ dần trong 10 giây cuối.
- `engine-settings.ts` — kiểu cài đặt (chỉ `normalize`, `crossfadeSec`), mặc định, đọc dữ liệu hỏng thì về mặc định, và `effectiveSettings` (Free bị bỏ qua crossfade).
- `playback-errors.ts` — phân loại lỗi (xin lại link / bỏ qua / mời nâng cấp), giới hạn 3 lỗi liên tiếp rồi dừng để không lướt hết hàng đợi.

**Engine (`src/infra/audio-engine.ts`, chỉ chạy trên trình duyệt):** 2 phần tử `<audio>` luân phiên; vòng kiểm tra 50 ms khi đang phát để nối bài / crossfade; sự kiện `trackstart`, `progress`, `trackend`, `error` cho tracker lượt nghe (plan 2) và các plan sau; nhận bản "giả" của `<audio>` để test không cần trình duyệt. Repeat một bài dùng `loop`. Lỗi tải giữa chừng (link Worker hết hạn sau 4 giờ) → nạp lại `/api/stream/<id>` rồi tua về chỗ cũ, thử đúng 1 lần.
**Hook & store:** `use-playback-engine.ts` nối `usePlayer` ↔ engine; `engine-settings-store.ts` (lưu bằng `localforage`); sửa `use-playback-persistence.ts` để đọc giờ từ engine; `player-bar.tsx` bỏ phần điều khiển `<audio>` cũ.
**Media Session:** thêm vị trí tua, nút tua ±10 giây, `playbackState`, ảnh bìa.
**Cân bằng âm lượng cần đo độ to từng bài:** không có ffmpeg trên Vercel nên **đo ngay trên trình duyệt của admin lúc upload** (giải mã file → `measureLoudness`). Cột mới `loudness_lufs`, `peak_db` trong bảng `tracks` (migration `0015_playback_engine.sql`, chỉ admin sửa được nhờ `guard_track_update` có sẵn). Upload lỗi đo thì **không chặn upload**. Bài cũ: nút **"Analyze loudness"** trong trang admin tracks (Alex bấm một lần, 10 bài ≈ vài chục giây).

## 5. Rủi ro
- **Nối bài "gần" liền mạch** (có thể còn vài chục mili giây), không đúng từng mẫu âm thanh; ghi rõ, không hứa hơn.
- Tab chạy nền: Chrome vẫn chạy bình thường khi đang phát nhạc; Safari / Firefox phải thử. Nếu lỡ nhịp thì rơi về cách cũ (có khoảng lặng nhỏ), không treo.
- Prefetch tải thêm 1 bài (≈ 3–10 MB) mỗi lượt nghe.
- **Ảnh hưởng plan 6:** hiệu ứng sóng nhạc (visualizer) thật cần công nghệ âm thanh nâng cao + CORS cho kho nhạc, nên ở plan 6 tôi sẽ đề xuất làm hiệu ứng **đồ hoạ nhịp điệu giả lập** (không đọc âm thanh thật) hoặc để sau cùng với EQ.

## 6. Test (theo `CLAUDE.md`)
**Chạy ngay, không DB, không mạng:** `test-next-index` · `test-crossfade-plan` · `test-normalize-gain` · `test-loudness` (sóng sin chuẩn phải ra đúng ≈ −3.0 LUFS, im lặng, cổng loại đoạn lặng) · `test-sleep-timer` · `test-engine-settings` · `test-playback-errors` · `test-engine-fake` (engine với `<audio>` giả: prefetch đúng bài, đổi bài kế thì huỷ nạp cũ, nối bài, crossfade đúng lúc, bài kế chưa sẵn sàng thì không crossfade, lỗi thì thử lại 1 lần rồi qua bài). Không chạy test tích hợp ⇒ không cần dọn dữ liệu.
**Alex kiểm tay (5 phút):** nghe liền 2 bài xem còn lặng không; crossfade 6 giây; hạ hai bài to nhỏ khác nhau sau khi bấm Analyze; hẹn giờ "hết bài này"; thử khoá màn hình điện thoại.

## 7. Thứ tự làm
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | Module logic thuần + test | `test:unit` xanh |
| 2 | Engine 2 trình phát: nối bài + prefetch + sửa lỗi + nối vào `player-bar` / lưu trạng thái / tracker lượt nghe | build sạch, Alex nghe thử |
| 3 | Hẹn giờ + crossfade + hộp "Playback settings" (3 mục) | Alex kiểm tay |
| 4 | Media Session đầy đủ | thử trên điện thoại |
| 5 | Cân bằng âm lượng: `0015` (Alex chạy) + đo lúc upload + nút Analyze | hai bài nghe đều nhau |
Nếu thiếu giờ: bỏ bước 5 (cân bằng âm lượng) trước, giữ 1–4.

## 8. Việc Alex phải làm
1. Chạy `0015_playback_engine.sql` trong SQL Editor (chỉ khi làm bước 5).
2. Bấm **Analyze loudness** một lần ở trang admin tracks.
3. Kiểm tay (mục 6).
**Không cần** đụng cấu hình R2 / Cloudflare cho plan này.

## 9. Đã chốt / còn cần Alex
- **Đã chốt:** mức cơ bản; bỏ phím tắt; EQ để sau.
- **Còn hỏi:**
  1. Phân quyền: nối bài, cân bằng âm lượng, hẹn giờ = **Free**; **crossfade = Premium** — đồng ý?
  2. Cân bằng âm lượng làm hay bỏ (bước 5, ≈ 5 giờ, phải bấm Analyze một lần)?
