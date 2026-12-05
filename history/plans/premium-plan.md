# Premium (highend) — mục lục, quyết định chung và thứ tự làm

**Trạng thái (2026-12-04):** 6 plan đã duyệt xong + 1 plan tạm dừng. **Chưa có dòng code / migration / thay đổi DB nào.** Mỗi plan có file riêng; file này là **mục lục + quyết định chung + kế hoạch thực thi**.

## 1. Mục tiêu
Biến hone từ bản Spotify-clone thành sản phẩm có gói **Free / Premium** thật (Stripe), nhạc bản quyền chỉ Premium nghe được, kèm lớp AI (search, mood, hàng đợi thông minh), thống kê cho admin và giao diện player cao cấp. Hạn thực hiện Alex nêu: 48 giờ, được dùng agent song song.

## 2. Bảy plan
| # | Plan (file) | Làm gì | Giờ | Trạng thái |
|---|---|---|---|---|
| 1 | [billing + nhạc bản quyền + Family](premium-billing-licensing.md) | Stripe sandbox, `/premium`, Checkout/Portal/webhook, bucket private + Cloudflare Worker, `/api/stream/[id]`, Family (4 người), `<PremiumGate>` | ≈ 14 | ✅ duyệt |
| 2 | [thống kê lượt nghe + chia sẻ](premium-stats-share.md) | `play_events` (≥ 60s), `share_events`, `admin_audit`, hàm `stats_*`, nút Share track/artist, `source` | ≈ 13.5 | ✅ duyệt |
| 3 | [search thông minh + mood](premium-ai-search.md) | Bỏ dấu + lyric + sai chính tả; search ngữ nghĩa (mọi user); LLM gắn mood; embedding | ≈ 20 | ✅ duyệt |
| 4 | [hàng đợi & playlist thông minh](premium-smart-queue.md) | Autoplay, mood queue, Daily Mix, AI Playlist, Release Radar, Blend | ≈ 27 | ✅ duyệt (đã bỏ AI DJ) |
| 5 | [playback engine](premium-playback-engine.md) | Gapless, crossfade, normalize, sleep timer | ≈ 19 | ⏸ **TẠM DỪNG** (Alex nghiên cứu thêm) |
| 6 | [giao diện player](premium-player-ui.md) | Menu bài / chuột phải, queue kéo thả + Autoplay + chip mood, lyrics toàn màn hình, dịch lyrics, About this song | ≈ 22 | ✅ duyệt |
| 7 | [admin Analytics + công cụ quản trị + Wrapped](premium-analytics-wrapped.md) | Dashboard, MRR, Listening từng người, Manage playlist / Family, Wrapped trong hồ sơ | ≈ 22 | ✅ duyệt |
| — | Suno (`suno-plan.md`) | Làm **cuối cùng** | — | chưa lên plan lại |
**Tổng đã duyệt (không tính plan 5, Suno, K15): ≈ 118 giờ công.** Vượt xa 48 giờ làm tuần tự → cần chạy song song **và/hoặc cắt** (mục 6).

## 3. Quyết định chung (Alex chốt)
| Mục | Quyết định |
|---|---|
| Gói | **Individual $12.9/tháng hoặc $129/năm; Family $24.9/tháng hoặc $249/năm** (chủ + 3 người = 4); **không dùng thử**; không có gói Duo |
| Thanh toán | **Stripe sandbox**; thu tiền thật chỉ sau cổng K15 (chặn `sk_live_` nếu thiếu `STRIPE_ALLOW_LIVE`) |
| Nhạc bản quyền | **Chỉ Premium**; file ở bucket R2 private `hone-media-premium` qua **Cloudflare Worker** `stream-music.honetrade.com`; admin đặt `access` từng bài; tạm chuyển 3 bài: *Lạ Lùng*, *Đông kiếm em*, *In Love* (không xoá bài nào) |
| AI | **OpenAI** qua 4 biến `AI_BASE_URL / AI_API_KEY / AI_EMBED_MODEL / AI_CHAT_MODEL`; **không Claude**; embedding **1536 chiều**; **không có hạn mức / credit cho mọi tính năng AI** (theo dõi hoá đơn OpenAI) |
| Search | Bỏ dấu + lyric + sai chính tả **và** search theo ý nghĩa cho **mọi user kể cả Free**; ngữ nghĩa chỉ chạy khi bấm Enter, có cache + cắt độ dài |
| Thống kê | Theo track + artist + playlist (không album); lượt nghe tính từ **60 giây** hoặc hết bài; **chia sẻ = người đã đăng nhập mở link** (`?ref=`); admin xem được từng người, **có nhật ký kiểm toán** |
| Phân quyền | **Premium:** nhạc bản quyền, Autoplay / mood queue / Daily Mix / AI Playlist / Blend, lyrics toàn màn hình, dịch lyrics, Wrapped đủ bộ. **Free:** search thông minh, Release Radar, menu bài + queue kéo thả, About this song, Wrapped rút gọn |
| Đã bỏ | **AI DJ, AI insight, bảng người nghe nhiều nhất, thẻ chia sẻ lyric / Wrapped, trang `/wrapped` riêng, phím tắt, visualizer sóng nhạc thật** |
| Tạm dừng | **Plan 5 playback engine** (gapless / crossfade / normalize / sleep timer) |
| Làm sau cùng | Suno |
| Backlog | Listen Together, PWA offline, Lossless, EQ |

## 4. Thứ tự phụ thuộc và migration
```
Plan 1 (billing, stream, Family) ─┬──────────► Plan 6 (Player UI)  ─┐
Plan 2 (events, share)  ──────────┼► Plan 7 (Analytics, Wrapped)    ├─► kiểm tay + K15
Plan 3 (AI, search, mood) ────────┴► Plan 4 (smart queue) ──────────┘
```
- **Nền (không phụ thuộc nhau, làm song song được):** plan 1, plan 2, plan 3.
- **Sau nền:** plan 4 (cần 2 + 3), plan 6 (cần 1; autoplay / mood cần API của plan 4), plan 7 (cần 1 + 2).
- **Thứ tự migration (Alex chạy tay trong SQL Editor, theo số):** `0008_billing` → `0009_track_access` → `0009b_family` → `0010_events` → `0011_search_base` → `0012_ai_tracks` (`vector(1536)`) → `0013_discovery` (Blend) → `0014_lyrics_translations` → *(0015 dành cho plan 5)* → `0016_analytics_admin_wrapped`.

## 5. File dùng chung — dễ đụng nhau khi làm song song
| File | Plan đụng | Quy tắc |
|---|---|---|
| `src/stores/player-store.ts` | 1 (`isLocked` / `nextPlayableIndex`), 2 (`source`), 6 (`append`, `playNext`, `move`, `source`) | **Plan 6 làm sau cùng** và gộp; plan 1 chỉ thêm hàm thuần `is-locked.ts` + 1 chỗ gọi |
| `src/use-cases/to-list-track.ts` | 1 (`access`, `src`) | Chỉ plan 1 sửa |
| `src/components/player-bar.tsx` | 2 (1 dòng tracker), 6 (nút phóng to) | Plan 2 trước, plan 6 sau |
| `src/app/(app)/admin/tracks/actions.ts` + `admin-track-modal.tsx` | 1 (`access`), 3 (index AI + thẻ mood) | Plan 1 trước, plan 3 thêm 1 dòng |
| `src/proxy.ts` | 1 (`/api/billing/webhook`, `/api/stream/`) | Chỉ plan 1; plan 2–4 thêm route `/api/*` cần đăng nhập thì không cần sửa |
| `src/components/{search-box,result-list}.tsx`, `search.ts` | 3, 6 (menu bài trong kết quả) | Plan 3 trước |
| `src/components/{track-list,queue-panel,create-menu,home-sections,user-profile-view,admin-nav,admin-playlists}.tsx` | 4 / 6 / 7 | Mỗi file chỉ 1–2 plan; plan sau rebase lên plan trước |
| `scripts/test-all.mjs`, `scripts/clean-test-data.mjs` | tất cả | Mỗi plan chỉ **thêm** dòng vào `UNIT` / `DB`; `clean-test-data` mở rộng dần |
| `.env.example` | 1 (Stripe, Worker), 3 (`AI_*` — **đã thêm**) | Thêm biến, không đổi biến cũ |

## 6. Làm sao cho vừa 48 giờ (cần Alex quyết)
**Thực tế:** ≈ 118 giờ công ÷ nhiều agent song song vẫn bị chặn bởi (a) các bước **Alex phải tự làm** (tạo bucket / Worker / Stripe key / chạy migration / kiểm tay), (b) đợi migration trước khi test DB, (c) gộp các file dùng chung, (d) tôi duyệt từng phần. Ước lượng thận trọng: **3 agent song song ≈ 45–60 giờ đồng hồ** nếu không cắt gì.

**Đề xuất 3 mức (từ lõi ra ngoài):**
| Mức | Gồm | Giờ công | Ghi chú |
|---|---|---|---|
| **Lõi** | Plan 1 + plan 2 + plan 3 (không Blend / không dịch) | ≈ 47 | Có gói trả phí thật, nhạc bản quyền, thống kê, search thông minh, mood. Chắc chắn kịp 48h |
| **Lõi + queue** | + plan 4 (không Blend) + plan 6 phần menu bài / queue / Autoplay | ≈ 47 + 20 + 8 ≈ 75 | Có hàng đợi / playlist thông minh. Khả thi với 3–4 agent nếu Alex hỗ trợ kịp |
| **Đủ bộ đã duyệt** | Tất cả 6 plan | ≈ 118 | Cần 4 agent + Alex thao tác nhanh; khó kịp đúng 48h |
**Đường cắt trong từng plan** (đã ghi sẵn): plan 4 bỏ Blend; plan 6 bỏ dịch → About → toàn màn hình; plan 7 bỏ Wrapped → công cụ quản trị.

## 7. Cách chạy song song an toàn (lần trước thất bại vì sao + cách làm lần này)
**Lần trước:** agent worktree tạo từ `apple_app/` (repo cha), không có thư mục `hone` → phải rsync tay. **Lần này (chỉ làm sau khi Alex chốt mức ở mục 6):**
1. Kiểm tra `hone` có `.git` riêng; tạo worktree **từ trong `hone`**: `git worktree add ../hone-wt/<tên> -b feat/<tên>` cho từng nhánh.
2. Mỗi worktree: copy `.env.local` (không commit), `pnpm install` (hoặc liên kết `node_modules`), kiểm `tsc` chạy được trước khi giao việc. Nhớ Node ≥ 22.
3. Mỗi agent: **một plan, một nhánh, một danh sách file được phép sửa** (mục 5); không chạy test DB; viết code + test thuần + `tsc` + eslint + build; **không chạy migration, không chạm Supabase thật** (CLAUDE.md).
4. Tôi gộp từng nhánh theo thứ tự mục 5, chạy `tsc` + eslint + `test:unit` + build sau mỗi lần gộp. Test DB chỉ chạy **sau khi Alex chạy migration**, foreground, từng file, kèm `clean-test-data.mjs --fail-if-found`.
5. Dọn worktree cũ trong `apple_app/.claude/worktrees/agent-*` — hỏi Alex trước khi xoá.

## 8. Việc Alex phải làm (tổng hợp)
| Khi nào | Việc |
|---|---|
| Trước plan 1 | Tạo bucket R2 `hone-media-premium`; deploy Worker `hone-stream` + Custom Domain `stream-music.honetrade.com`; tạo Stripe sandbox key + webhook secret; chạy `stripe-setup.mjs` 1 lần |
| Trước plan 3 | Điền 4 biến `AI_*` vào `.env.local` (và Vercel); báo để tôi chạy `ai-probe` |
| Theo từng plan | Chạy migration tương ứng (mục 4); chuyển 3 bài sang Premium bằng admin UI |
| Cuối mỗi plan | Kiểm tay theo checklist của plan đó |
| Trước khi thu tiền thật | Toàn bộ K15 (Vercel Pro, R2 Custom Domain + CORS, Sentry, Terms / Privacy / Refund, CSP…) |

## 9. Rủi ro tổng
- **Thời gian:** 118 giờ công / hạn 48 giờ (mục 6) — rủi ro lớn nhất.
- **Catalog nhỏ (10 bài, 2 nghệ sĩ):** nhiều tính năng (Daily Mix, mood queue, thống kê) trông nghèo nàn khi demo; thuật toán đã xử lý "ít dữ liệu".
- **Chi phí OpenAI không giới hạn** (search + AI Playlist + dịch lyrics): theo dõi hoá đơn; thêm giới hạn nếu bị lạm dụng.
- **Stripe sandbox → live:** chỉ sau K15; Stripe có thể chưa mở live trực tiếp ở VN.
- **Bản quyền lyric** gửi tới nhà cung cấp AI → ghi vào Privacy (K15).

## 10. Tái sử dụng chính
`src/use-cases/search.ts`, `filter-options.ts` (`fold()`), `src/stores/player-store.ts`, `src/components/player-bar.tsx`, `src/app/api/tracks/route.ts` + `to-list-track.ts`, `require-admin.ts` + `src/proxy.ts`, `src/infra/brand-image.tsx`, `src/infra/r2.ts`, `playlist_members` / `playlist_invites` (Blend), `scripts/clean-test-data.mjs`, `scripts/test-all.mjs`.
