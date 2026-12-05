# Plan chi tiết 1/7 — Billing (Stripe sandbox) + Nhạc bản quyền chỉ Premium (Cloudflare Worker)

**Trạng thái:** bản 3 — ĐÃ DUYỆT (Alex, 2026-12-04), chưa có dòng code nào; chờ xếp lịch thực thi. Đây là phần nền: mọi tính năng Premium khác đều gọi `isPremium`.
**Gồm:** K0 (thanh toán: Individual + Family) · K-LIC (nhạc chỉ Premium qua Cloudflare Worker).
**Ước lượng:** K0 ≈ 5h · Family ≈ 3h · K-LIC (có Worker) ≈ 6h. Chưa tính thời gian Alex chạy migration và cấu hình Cloudflare / Stripe.

## 0. Quyết định đã chốt (Alex, 2026-12-04)
| Mục | Quyết định |
|---|---|
| Chặn file nhạc | **Cloudflare Worker** đứng trước bucket R2 private (không dùng presigned URL cho phát nhạc) |
| Free user gặp bài Premium | **Khoá hẳn** + dialog Upgrade (không nghe thử) |
| Dùng thử | **Không có** |
| Gói | **Individual $12.9/tháng** · **Family (4 người) $24.9/tháng** |
| Trả theo năm | Tôi tính: **2 tháng miễn phí** → Individual **$129/năm** (≈ $10.75/tháng) · Family **$249/năm** (≈ $20.75/tháng) |
| Dữ liệu | Chuyển tạm **3 bài** sang Premium (Lạ Lùng, Đông kiếm em, In Love); **không xoá gì** (DB không còn bài demo) |
| Family | **Làm luôn** trong đợt này (gói Duo bỏ hẳn) |

## 1. Hiện trạng đã đọc (căn cứ cho plan)
- `tracks` (0001): `audio_key` là **key R2 hoặc URL tuyệt đối**; `mediaUrl()` (`src/infra/media.ts`) ghép `R2_PUBLIC_URL/<key>`. Mọi bài ra `src` qua **một chỗ**: `toListTrack` (`src/use-cases/to-list-track.ts:11-17`), ngoài ra `admin/tracks/page.tsx:21` (preview admin).
- RLS `tracks read` cho **mọi user đăng nhập** thấy metadata bài `manual` → free user vẫn thấy bài Premium trong danh sách (mong muốn); chỉ chặn **file audio**.
- `guard_track_update` (0001) đã chặn non-admin sửa mọi cột ngoài `is_public` → cột `access` mới tự được bảo vệ, **không cần sửa trigger**.
- Bucket R2 hiện tại `hone-media` là **public cả bucket** (`pub-*.r2.dev`) → không giấu được từng thư mục → bài Premium cần **bucket riêng**.
- Upload: `/api/upload-url` cấp presigned PUT, key do server sinh. Với bài **mới**, file upload **trước** khi có dòng `tracks` → lúc upload chưa biết free hay premium.
- `proxy.ts`: chưa đăng nhập → bị chuyển về trang chủ; chỉ `PUBLIC=["/auth/"]` đi qua. Webhook Stripe và `/api/stream` phải khai báo thêm.
- `src/infra/supabase/` chỉ có `browser.ts`, `server.ts` — **chưa có client service-role** (webhook cần).
- `playback-snapshot.ts:28` coi bài có `src` rỗng là **không hợp lệ** → bài bị khoá không được để `src=""`.
- Next 16 `cacheComponents: true`: component đọc session phải nằm trong `<Suspense>` + `await connection()` (mẫu `user-menu.tsx`).
- Test: mỗi test là `scripts/test-<tên>.mjs`, **đăng ký** vào `UNIT` / `DB` / `APP` trong `scripts/test-all.mjs`; test DB tự tạo user `@example.com` và dọn trong `finally`.
- Node trong shell hiện là v20, repo yêu cầu ≥22 (`.nvmrc` 24): lưu ý khi chạy script (không ảnh hưởng plan).

## 2. Quyết định kiến trúc
| # | Quyết định | Lý do |
|---|---|---|
| D1 | Bài Premium ở **bucket R2 thứ hai `hone-media-premium`, private**. Bài free giữ bucket public (CDN, nhanh) | Chặn thật sự ở tầng lưu trữ |
| D2 | **Worker `hone-stream`** có *R2 binding* tới bucket premium, là nơi **duy nhất** đọc được file premium. Hosted tại `stream-music.honetrade.com` (Custom Domain trong Cloudflare, domain đã ở Cloudflare) | Alex chọn Worker: mạnh hơn presigned (kiểm chữ ký ở edge, kiểm Range/CORS, sau này thêm giới hạn / nghe thử mà không đổi app) |
| D3 | `src` của bài Premium = **`/api/stream/<id>`** (cùng origin). Route kiểm đăng nhập + `is_premium` rồi **302 → `https://stream-music.honetrade.com/<key>?e=<exp>&s=<sig>`** (token HMAC, hạn 4h, `no-store`) | `<audio>` dùng ngay, **không sửa player-bar nhiều**, `src` không rỗng nên snapshot / Media Session / prefetch vẫn chạy |
| D4 | Token = `HMAC-SHA256(STREAM_SIGNING_KEY, "<key>\|<exp>")`, mã hoá base64url. Cùng module `src/use-cases/stream-token.ts` (WebCrypto, chạy được ở Node **và** Worker) được app và Worker dùng chung | Một nguồn sự thật, test được bằng Node |
| D5 | Premium/free xác định bởi **tiền tố key**: bài Premium có `audio_key` bắt đầu `premium/tracks/<id>/…`; `access` phải khớp tiền tố (server validate) | Client không thể xin key free rồi lưu bài là premium |
| D6 | **Stripe Checkout (hosted) + Customer Portal**; mutation là **Server Action**, chỉ webhook là route handler | Không đụng dữ liệu thẻ; theo pattern repo |
| D7 | Price lấy bằng **`lookup_key`**: `individual_monthly`, `individual_yearly`, `family_monthly`, `family_yearly` | Không phải quản lý nhiều biến môi trường price ID |
| D8 | **Admin luôn tính là Premium** | Admin phải nghe thử được mọi bài |
| D9 | Từ chối key `sk_live_…` trừ khi `STRIPE_ALLOW_LIVE=1` | Giữ đúng "chỉ sandbox" tới cổng K15 |

## 3. Database
### 3.1 `supabase/migrations/0008_billing.sql`
- `billing_customers(user_id pk → profiles on delete cascade, stripe_customer_id text unique not null, created_at)`
- `subscriptions(user_id pk → profiles on delete cascade, plan check in ('individual','family'), interval check in ('month','year'), status text not null, current_period_end timestamptz, cancel_at_period_end bool, stripe_subscription_id text unique, last_event_at timestamptz, created_at timestamptz not null default now(), updated_at)` — **1 gói/user** (`created_at` thêm theo plan 7 để đếm người đăng ký mới).
- `stripe_events(id text pk, type text, received_at)` — nhật ký + chống xử lý trùng; RLS bật, **không policy** (chỉ service role).
- RLS: user chỉ `select` dòng của mình ở `subscriptions` / `billing_customers`; **không** policy ghi (chỉ service role / webhook).
- Hàm `is_premium(uid uuid default auth.uid()) returns boolean` (`stable security definer set search_path=public`): true nếu `profiles.role='admin'`, hoặc có subscription `status in ('trialing','active')` (giữ `trialing` cho an toàn dù không bán dùng thử), hoặc `past_due` còn trong **3 ngày ân hạn** sau `current_period_end`, hoặc là **thành viên Family** của một gói `family` đang hợp lệ (mục 8). Chống dò: nếu `uid <> auth.uid()` và người gọi không phải admin / service → `false`. `grant execute … to authenticated`.
- Idempotent: `create table if not exists`, `create or replace function`, `drop policy if exists`.

### 3.2 `supabase/migrations/0009_track_access.sql`
- `alter table tracks add column if not exists access text not null default 'free' check (access in ('free','premium'))`; ràng buộc `check (access = 'free' or source = 'manual')`.
- Không sửa `guard_track_update`.
- Không tự đổi bài hiện có: Alex chọn bài Premium bằng admin UI (mục 9).

### 3.3 Family (migration riêng, số chốt khi xếp thứ tự toàn dự án — dùng tạm `0009b_family.sql`)
- `family_members(member_id uuid pk → profiles on delete cascade, owner_id uuid not null → profiles on delete cascade, joined_at)` — **mỗi user thuộc tối đa 1 gia đình**; owner không tự thêm mình.
- `family_invites(code uuid pk default gen_random_uuid(), owner_id, created_at, expires_at default now()+interval '7 days', used_by uuid null)` — link dùng **một lần**.
- RLS: chủ đọc invites + members của gia đình mình; thành viên đọc dòng của mình; **không** policy ghi trực tiếp — mọi thay đổi qua RPC `security definer`:
  - `create_family_invite()` — chỉ chủ có gói `family` hợp lệ; tối đa 3 lời mời chưa dùng / còn hạn.
  - `join_family(code)` — khoá dòng `subscriptions` của chủ (`for update`), **tối đa 3 thành viên + chủ = 4 người**, link chưa dùng / chưa hết hạn, người vào chưa thuộc gia đình nào, không phải chủ; đánh dấu `used_by`.
  - `remove_family_member(member_id)` (chủ) và `leave_family()` (thành viên).
  - `family_invite_preview(code)` cho trang `/family/<code>` (tên chủ, số chỗ còn) — mẫu `playlist_invite_preview` (0002).
- Chủ mất gói (`canceled`/hết hạn) → thành viên **tự mất Premium** vì `is_premium` tính theo gói của chủ (không cần job).

## 4. Stripe (K0)
### 4.1 File mới
| File | Việc |
|---|---|
| `src/infra/stripe.ts` | Khởi tạo client; từ chối `sk_live_` nếu thiếu `STRIPE_ALLOW_LIVE=1`; `stripeConfigured()` |
| `src/infra/supabase/service.ts` | Client **service-role** (server-only) cho webhook / sync |
| `src/use-cases/premium-status.ts` | Hàm thuần `(status, periodEnd, now) → boolean`, khớp SQL (có test) |
| `src/use-cases/stripe-plans.ts` | Bảng lookup_key ↔ {plan, interval, giá hiển thị, số chỗ}; parse `price.lookup_key` |
| `src/use-cases/apply-stripe-event.ts` | `applyStripeEvent(svc, event)`: event → upsert `subscriptions` (testable không cần HTTP) |
| `src/use-cases/is-premium.ts` / `require-premium.ts` | `isPremium(sb, userId)` (RPC) / guard mẫu `require-admin.ts` |
| `src/app/api/billing/webhook/route.ts` | `POST`: raw body (`await req.text()`), `constructEvent` với `STRIPE_WEBHOOK_SECRET`, gọi `applyStripeEvent`, ghi `stripe_events` |
| `src/app/(app)/premium/page.tsx` + `actions.ts` | Trang giá + `startCheckout(planKey)` + `openPortal()` |
| `scripts/stripe-setup.mjs` | Tạo 2 product (Individual, Family) + 4 price (test mode) với `lookup_key`, idempotent. **Alex chạy 1 lần** |

### 4.2 Luồng
1. **Checkout:** `startCheckout(planKey)` → lấy / tạo Stripe customer (lưu `billing_customers`) → nếu user đã có gói active thì chuyển sang Portal (đổi gói ở đó) → `checkout.sessions.create({ mode:'subscription', customer, line_items:[{price, quantity:1}], client_reference_id:user.id, subscription_data:{ metadata:{user_id} }, success_url:`${SITE_URL}/premium?checkout=success&session_id={CHECKOUT_SESSION_ID}`, cancel_url:`${SITE_URL}/premium?checkout=canceled`, allow_promotion_codes:true })` → `redirect(session.url)`. **Không** có `trial_period_days`.
2. **Webhook:** `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.payment_failed` (chỉ log; trạng thái đến từ `subscription.updated`). Tìm user qua `subscription.metadata.user_id`, dự phòng qua `billing_customers`.
3. **Chống lệch thứ tự / trùng:** bỏ event cũ hơn `last_event_at`; `stripe_events.id` trùng → 200 không làm gì; lỗi xử lý → 500 để Stripe thử lại.
4. **Đồng bộ khi quay lại từ Stripe:** `/premium?checkout=success&session_id=…` gọi `syncFromCheckoutSession` (retrieve session → subscription → cập nhật) để user thấy Premium **ngay**, không chờ webhook.
5. **API Stripe mới:** `current_period_end` có thể nằm ở `subscription.items.data[0]`; đọc cả hai chỗ, **xác minh với typings của bản `stripe` cài thật** khi làm.
6. **Huỷ / đổi gói / đổi thẻ:** qua Customer Portal (return_url `/premium`). Huỷ → `cancel_at_period_end=true`, vẫn Premium tới hết kỳ. Hạ Family → Individual: thành viên mất Premium khi gói chủ không còn là `family` (đã bao trong `is_premium`).

### 4.3 Env mới
`STRIPE_SECRET_KEY` (sk_test_…) · `STRIPE_WEBHOOK_SECRET` (whsec_…) · tuỳ chọn `STRIPE_ALLOW_LIVE` · `STREAM_BASE_URL` (`https://stream-music.honetrade.com`) · `STREAM_SIGNING_KEY` (chuỗi ngẫu nhiên ≥32 byte, **trùng** secret của Worker) · `R2_PREMIUM_BUCKET`. Thêm vào `.env.example` + Vercel Production. Không cần publishable key.

### 4.4 `proxy.ts` (chỉ thêm)
`PUBLIC = ["/auth/", "/api/billing/webhook", "/api/stream/"]` — webhook tự verify chữ ký; `/api/stream` tự trả 401 / 403 (nếu bị redirect HTML thì `<audio>` hỏng khó hiểu).

## 5. Entitlement phía client (dùng chung cho mọi phần khác)
- `src/stores/entitlement-store.ts`: `{ isPremium: boolean | null }` (null = chưa biết → **không chặn**, server vẫn chặn thật).
- `src/components/entitlement-seed.tsx` (client) + server component nhỏ trong `AppLayout` (`<Suspense>` + `connection()`) tính `isPremium` 1 lần / request (1 RPC) và seed store. Không đụng `UserMenu`.
- Hàm thuần `src/use-cases/is-locked.ts`: `isLocked(track, isPremium)` + `nextPlayableIndex(queue, from, dir, isPremium)` (test).
- `ListTrack` / `PlayerTrack` thêm `access?: "free"|"premium"` (`src/domain/types.ts`).
- `src/components/upgrade-dialog.tsx` + `src/stores/upgrade-store.ts`; `<PremiumGate>` (bọc tính năng Premium) và `<UpgradeButton>`.

## 6. Nhạc bản quyền chỉ Premium (K-LIC)
### 6.1 Cloudflare Worker `workers/stream/` (mới, ngoài `src/`)
- `wrangler.toml`: tên `hone-stream`, binding `BUCKET` → `hone-media-premium`, route / Custom Domain `stream-music.honetrade.com`, biến `ALLOWED_ORIGINS` (site + `http://localhost:3000`), secret `STREAM_SIGNING_KEY`.
- `src/index.ts` (import `stream-token.ts` dùng chung):
  1. `OPTIONS` → CORS preflight; chỉ origin trong allow-list (`Access-Control-Allow-Origin` + `Vary: Origin`, cho phép header `Range`, expose `Content-Range, Accept-Ranges, Content-Length`).
  2. `GET` / `HEAD`: key = đường dẫn, phải khớp `^premium/tracks/<uuid>/<uuid>\.(mp3|m4a)$`; kiểm `e` chưa hết hạn và `s` đúng (so sánh hằng thời gian) → sai: `403`.
  3. Đọc `env.BUCKET.get(key, { range: request.headers })`; không có → `404`; trả `206`/`200` đúng `Content-Range`, `Content-Length`, `Content-Type`, `ETag`, `Accept-Ranges: bytes`, `Cache-Control: private, no-store`.
  4. Không ghi log chứa token.
- Test: `scripts/test-stream-token.mjs` (thuần, Node WebCrypto) + `scripts/test-stream-worker.mjs` (import handler, giả `env.BUCKET` trong bộ nhớ: Range 206, token sai/hết hạn 403, key sai mẫu 403/404, CORS, HEAD) — **không cần mạng, không cần Cloudflare**.
- Triển khai: **Alex chạy `wrangler deploy`** (cần đăng nhập Cloudflare); mục 10.
- Giới hạn cần biết: Workers gói free **100.000 request/ngày**; nghe 1 bài tạo vài request Range (seek / prefetch tạo thêm). Đủ cho giai đoạn này; K15 xem lại.

### 6.2 R2 + key + upload (`src/infra/r2.ts`, `src/use-cases/track-upload.ts`, `/api/upload-url`)
- `r2.ts`: thêm `PremiumBucket`; `bucketFor(key)` = premium nếu key bắt đầu `premium/`; `presignUpload`, `deleteObject` nhận bucket theo `bucketFor(key)`; thêm `copyObject(fromKey, toKey)` (CopyObject xuyên bucket cùng tài khoản); `premiumConfigured()`. Chưa cấu hình bucket premium → **từ chối** tạo / chuyển bài Premium (báo lỗi rõ), **không** rơi về bucket public. Phát nhạc premium **không** dùng presigned read nữa.
- Key: `audioKeyFor(id, ext, access)` → free `tracks/<id>/…`, premium `premium/tracks/<id>/…`; `isTrackAudioKey` / `ownTrackKeys` nhận **cả hai** tiền tố; ảnh bìa luôn `tracks/<id>/` (public).
- `/api/upload-url` (kind `audio`) nhận `access` (`free|premium`, mặc định `free`), chỉ admin; cấp key đúng tiền tố, presign PUT đúng bucket.
- `parseTrackInput` thêm `access` + kiểm **tiền tố khớp access** (khoá lỗ hổng "xin key free, lưu premium"). `audio_key` là URL ngoài thì **không thể** Premium.
- `createTrack` / `updateTrack` (`admin/tracks/actions.ts`) lưu `access`.

### 6.3 Phát nhạc
- `src/use-cases/track-src.ts`: `trackSrc({id, audio_key, access}) = access==='premium' ? '/api/stream/'+id : mediaUrl(audio_key) ?? ''` → dùng trong `toListTrack` và `admin/tracks/page.tsx:21`; thêm `access` vào `TRACK_COLUMNS` / `TrackRow`.
- `GET /api/stream/[id]/route.ts`: chưa đăng nhập → 401; đọc bài bằng client của user (RLS) → không thấy → 404; bài `free` → 302 tới `mediaUrl`; bài `premium`: `is_premium` false → **403 `{error:"premium_required"}`**; true → 302 tới `STREAM_BASE_URL/<key>?e=<exp>&s=<sig>` (`exp` = now + 4h) với `Cache-Control: private, no-store`. Quyết định tách thành hàm thuần `authorizeStream({user, track, premium})`.
- **Player — 3 điểm chạm nhỏ** (đồng bộ với plan Player/Engine): (a) `play()`/`next()`/`prev()` trong `player-store` bỏ qua bài khoá bằng `nextPlayableIndex`, mở `upgrade-store` khi **không còn bài nào phát được**; (b) `track-list` hiện icon khoá, bấm → dialog; (c) `player-bar` bắt lỗi `<audio>` (403) → toast "Premium required" + nhảy bài kế (không kẹt hàng đợi).

### 6.4 Admin
- `admin-track-modal.tsx`: ô **Access** (Free / Premium) khi tạo bài (mặc định gợi ý Premium với nhạc upload từ máy), nhãn "Premium-only, stored privately".
- Server action `setTrackAccess(id, access)` (admin): `copyObject` sang tiền tố mới → cập nhật `audio_key` + `access` → xoá file cũ (thứ tự này để lỗi giữa chừng không mất file); từ chối nếu `audio_key` là URL ngoài.
- `admin-tracks.tsx`: huy hiệu Access, chọn nhiều bài → "Set access" hàng loạt, lọc theo Access.

### 6.5 Rủi ro còn lại (nói thẳng)
- Premium user vẫn **có thể tải / ghi lại** audio trong 4h của token — web không có DRM thật; mục tiêu là chặn người **chưa trả tiền** và hạn chế chia sẻ link, không chặn rip.
- **Cần kiểm tay** (không test tự động được): `<audio>` + 302 + Range + seek trên **Chrome và Safari**, đặc biệt seek **sau khi token hết hạn** và khi bật `crossOrigin` (cho EQ / visualizer). Nếu hỏng: player gán lại `src` 1 lần khi `error`, hoặc dùng `resolveTrackSrc` phía client.
- Cross-origin redirect của `<audio>` cần CORS từ Worker (đã có trong 6.1) khi bật `crossOrigin="anonymous"`.

## 7. UI `/premium` (state-aware, một trang)
- Chưa có gói: thẻ **Free / Individual / Family**, công tắc **Monthly / Yearly** (nhãn "2 months free"), giá $12.9 / $24.9 theo tháng; $129 / $249 theo năm; bảng so sánh tính năng (lấy từ bảng Free vs Premium trong `premium-plan.md`). Không có nút dùng thử.
- Đã có gói: tên gói, trạng thái (Renews … / Cancels on … / Payment failed), nút **Manage subscription** (Portal).
- Gói Family: khối **Family members** (4 chỗ: chủ + 3), nút **Invite** (tạo link `/family/<code>`, copy), danh sách thành viên + Remove.
- Trang `/family/[code]`: xem lời mời (tên chủ, chỗ còn) + nút **Join** (mẫu `/invite/[code]`, giữ `next` qua đăng nhập như invite playlist). Thành viên thấy "You're on <chủ>'s Family plan" + **Leave**.
- Banner sau thanh toán `?checkout=success|canceled`.
- Điểm vào ở file chung (lead nối sau): link Upgrade trong `user-menu`, huy hiệu Premium cạnh avatar, nút Upgrade ở header.

## 8. Kế hoạch test (tuân thủ `CLAUDE.md`)
**Thuần logic (chạy được ngay, thêm vào `UNIT`):** `test-premium-status` (status × periodEnd × ân hạn × admin) · `test-stripe-plans` · `test-track-src` · `test-track-key-access` (tiền tố ↔ access, key giả, `ownTrackKeys` hai tiền tố) · `test-authorize-stream` · `test-is-locked` (`nextPlayableIndex`: hết bài, toàn bài khoá) · `test-stripe-event-map` · `test-stream-token` · `test-stream-worker` · `test-family-rules` (hàm thuần: còn chỗ / hết hạn / đã trong gia đình).

**DB thật (thêm vào `DB`; chỉ chạy khi Alex đã chạy migration; foreground, có timeout; xong chạy `clean-test-data.mjs --fail-if-found` và báo kết quả):**
- `test-entitlements`: user tạm `ent-<tag>@example.com` → `is_premium` đúng từng trạng thái; user **không** ghi được `subscriptions` / `stripe_events`; không dò được premium người khác; admin luôn true; `applyStripeEvent` idempotent + bỏ event cũ; webhook ký bằng `stripe.webhooks.generateTestHeaderString` (chữ ký sai → 400). Dọn trong `finally`; `clean-test-data.mjs` quét thêm `billing_customers` / `subscriptions` / `family_*` của `@example.com`.
- `test-family`: 4–5 user tạm — chủ + 3 thành viên vào được, người thứ 4 bị từ chối; link dùng 1 lần; link hết hạn; người đã trong gia đình khác bị từ chối; chủ huỷ → thành viên mất Premium; rời / gỡ trả lại chỗ.
- Test `access` không đổi được bởi non-admin (`guard_track_update`) — dùng bài tạm có `${tag}`.

**Test trên app (APP):** `/api/stream/<id>` — khách 401, free + bài premium 403, premium user 302 có `Location` về `stream-music.honetrade.com` + `no-store`. Cần 1 file thử trên bucket premium → tạo bằng script có `${tag}`, xoá ngay.

**Kiểm tay (Alex):** mục 10.

## 9. Dữ liệu hiện có & yêu cầu "xoá demo"
Đã liệt kê DB **chỉ đọc** (không ghi gì) ngày 2026-12-04:
- **2 nghệ sĩ:** Vũ, JustaTee. **10 bài `manual`**, tất cả có `audio_key` dạng `tracks/<id>/…` (file thật trên R2): 9 bài Vũ (Những lời hứa bỏ quên, Bình Yên, Bước qua mùa cô đơn, Đông kiếm em, Không yêu em thì yêu ai, Lạ Lùng, Mùa mưa ấy, Nếu những tiếc nuối, Vì anh đâu có biết) + 1 bài JustaTee (In Love). **2 playlist:** "List nhạc của Vũ", "Love playlist".
- **Không còn bài demo nào** (không có SoundHelix / URL ngoài / dữ liệu seed). Theo quy tắc `CLAUDE.md` (dữ liệu trông giống thật thì hỏi lại, không tự xoá), **tôi sẽ KHÔNG xoá gì** cho tới khi Alex xác nhận cụ thể bài / nghệ sĩ nào cần xoá. Có thể Alex đã xoá demo từ trước, hoặc muốn nói thứ khác.
- **Chuyển Premium tạm 2–4 bài:** đề xuất **3 bài**: *Lạ Lùng* (Vũ), *Đông kiếm em* (Vũ), *In Love* (JustaTee) — 2 nghệ sĩ đều có bài Premium, **7 bài còn lại vẫn Free** nên free user vẫn có nhạc nghe. Thực hiện bằng `setTrackAccess` trong admin (copy file sang `hone-media-premium`, đổi `audio_key`), **sau khi** bucket + Worker sẵn sàng; không dùng script ghi thẳng DB.

## 10. Việc Alex phải làm (theo thứ tự)
1. **Cloudflare R2:** tạo bucket **`hone-media-premium`** (APAC), **không** bật public / r2.dev. Cấp cho API token R2 hiện tại quyền *Object Read & Write* trên bucket này (cần cho upload + copy + xoá; Worker không dùng token này).
2. **Cloudflare Worker:** `cd workers/stream && pnpm dlx wrangler login && pnpm dlx wrangler secret put STREAM_SIGNING_KEY && pnpm dlx wrangler deploy` (tôi viết sẵn, Alex chạy — cần đăng nhập Cloudflare); gắn Custom Domain `stream-music.honetrade.com` cho Worker. Cùng giá trị `STREAM_SIGNING_KEY` điền Vercel + `.env.local` (tôi gợi ý cách sinh chuỗi ngẫu nhiên khi tới bước này).
3. **Stripe:** lấy `sk_test_…`; chạy `node --env-file=.env.local scripts/stripe-setup.mjs`; tạo webhook endpoint `https://hone-music.vercel.app/api/billing/webhook` (checkout.session.completed, customer.subscription.created / updated / deleted, invoice.payment_failed) → `whsec_…`; điền Vercel + `.env.local`.
4. **Supabase:** chạy `0008_billing.sql`, `0009_track_access.sql`, `0009b_family.sql` trong SQL Editor (tôi gửi nội dung + thứ tự).
5. ~~Xác nhận mục 9~~ — đã chốt: 3 bài Premium, không xoá gì.
6. **Kiểm tay** khi giao: thẻ `4242 4242 4242 4242` (OK), `4000 0000 0000 0341` (lỗi khi gia hạn); free user bấm bài Premium → dialog; sau Checkout → có Premium ngay; Portal → huỷ → vẫn Premium tới hết kỳ; Family: mời 3 tài khoản phụ, người thứ 4 bị từ chối; stream + seek trên Chrome và Safari.

## 11. Thứ tự task & tiêu chí xong
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | Migration 0008 / 0009 / 0009b (viết, **chưa chạy**) | Alex duyệt SQL |
| 2 | Hàm thuần + test thuần (premium-status, track-src, track-key-access, is-locked, authorize-stream, stripe-plans, family-rules, stream-token) | `pnpm test:unit` xanh |
| 3 | Worker `workers/stream/` + test handler giả | test-stream-worker xanh |
| 4 | `stripe.ts`, `service.ts`, `apply-stripe-event`, webhook, `proxy.ts` | tsc + eslint sạch, test event map xanh |
| 5 | `/premium` + actions + `stripe-setup.mjs` + Family RPC / UI + `/family/[code]` | build sạch |
| 6 | R2 premium: `r2.ts`, upload-url, `parseTrackInput`, `setTrackAccess`, admin UI | test key / access xanh |
| 7 | `/api/stream/[id]` + `toListTrack` + entitlement store / seed + khoá UI + dialog | build sạch |
| 8 | Alex cấu hình + chạy migration → `test-entitlements`, `test-family` (DB) + test APP | PASS + `clean-test-data --fail-if-found` sạch |
| 9 | Chuyển 3 bài sang Premium + kiểm tay Chrome / Safari | Alex xác nhận |

## 12. Câu hỏi đã chốt (Alex, 2026-12-04)
1. Xoá demo: **không cần xoá gì**.
2. 3 bài Premium (Lạ Lùng, Đông kiếm em, In Love): **ổn**.
3. Tên miền Worker: **`stream-music.honetrade.com`**.
4. Lời mời Family: hết hạn sau 7 ngày, dùng một lần: **ổn**.
5. Hạ Family → Individual giữa kỳ: để Stripe Portal tính theo mặc định: **ổn**.
