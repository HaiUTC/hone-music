# Plan 7/7 — Thống kê cho admin, công cụ quản trị và Wrapped trong hồ sơ (bản cơ bản)

**Trạng thái:** bản 2 — đã áp dụng quyết định của Alex (2026-12-04): **bỏ "người nghe nhiều nhất", bỏ AI insight, bỏ trang Wrapped riêng (đưa vào hồ sơ user), bỏ thẻ chia sẻ ảnh, doanh thu hiển thị như thật (không nhãn "test"), VẪN làm công cụ thu hồi link mời + gỡ thành viên.** Chờ Alex duyệt bản này, chưa có dòng code nào.
**Ước lượng:** ≈ 22 giờ.
**Phụ thuộc:** plan 2 (dữ liệu lượt nghe + các hàm `stats_*`), plan 1 (bảng gói `subscriptions`, Family, `isPremium`), plan 3 (mood của bài, chỉ để Wrapped hiện "mood nghe nhiều nhất"; không có thì ẩn dòng đó). **Plan này không dùng AI.**

**Quyết định thêm (Alex, 2026-12-05): khu admin có giao diện RIÊNG**, không dùng chung khung của user (tìm kiếm, thư viện, panel, player). Đã làm: route group `src/app/(admin)/admin/*` (URL vẫn `/admin/*`), `AdminSidebar` + `AdminTitle` + vùng nội dung riêng, `AdminPreviewBar` (nghe thử riêng, KHÔNG ghi lượt nghe vào thống kê), `Toaster` riêng, `error.tsx` riêng. Mọi trang admin mới của plan này (Analytics, chi tiết, Listening, Manage…) nằm trong khung này; thêm mục điều hướng ở `ADMIN_NAV` (`components/admin-sidebar.tsx`).

## 1. Làm cái gì, nói bằng lời thường

### A. Tab admin mới **Analytics** (cạnh Users / Artists / Tracks / Playlists)
| Bạn thấy gì | Chi tiết |
|---|---|
| **Tổng quan** | Chọn 7 / 30 / 90 ngày. Các ô số: lượt nghe, người nghe riêng, lượt chia sẻ, số lần bị bỏ qua, tỉ lệ nghe hết bài; mỗi số kèm so với kỳ trước (▲ 12% / ▼ 5%). Biểu đồ đường lượt nghe theo ngày |
| **Bảng xếp hạng** | Top bài, top nghệ sĩ, top playlist (lượt nghe, người nghe, chia sẻ). Bấm một dòng → trang riêng của bài / nghệ sĩ / playlist có biểu đồ theo ngày hoặc tuần |
| **Người đăng ký** | Số người theo gói (Individual / Family) và chu kỳ (tháng / năm); **doanh thu hàng tháng (MRR)**; số người mới và số người huỷ trong 30 ngày |
| Trang **Users** | Thêm cột **Premium** (Free / Individual / Family, đến ngày nào) và link **Listening** từng người (xem phần B) |

### B. Xem lịch sử nghe của từng người (đã chốt ở plan 2)
Từ trang Users, bấm **Listening** cạnh một người → trang liệt kê họ nghe bài nào, lúc nào, nghe bao lâu. Mỗi lần xem **được ghi vào nhật ký kiểm toán** và trang hiện dòng "Lượt xem này được ghi lại"; cuối trang Analytics có bảng 20 lần xem gần nhất. (Bảng "người nghe nhiều nhất" **đã bỏ**.)

### C. Công cụ quản trị: thu hồi link mời + gỡ thành viên (làm trong plan này)
| Ở đâu | Làm được gì |
|---|---|
| Tab **Playlists** → nút **Manage** trên mỗi dòng | Xem danh sách thành viên playlist và **gỡ** một người; **Reset invite link** (link cũ chết ngay, tạo link mới) |
| Khối **Families** trong Analytics → Người đăng ký | Xem từng gia đình (chủ + thành viên + link mời còn hiệu lực); **gỡ thành viên** (trả lại chỗ trống); **thu hồi link mời** |
Mọi thao tác ghi vào nhật ký kiểm toán. Chủ playlist bị gỡ thì quyền chủ chuyển cho người vào sớm nhất; nếu chỉ còn một thành viên thì không cho gỡ (admin dùng chức năng xoá playlist sẵn có).

### D. **Wrapped nằm trong hồ sơ người dùng** (không có trang riêng)
Trên trang hồ sơ **của chính bạn** (`/user/<id của bạn>`) có khối **Your Wrapped**; người khác xem hồ sơ của bạn **không** thấy khối này. Chọn **This year** (từ 1/1) hoặc **Last 30 days**:
| | Free (rút gọn) | Premium (đủ bộ) |
|---|---|---|
| Tổng số phút đã nghe, số bài, số nghệ sĩ | ✅ | ✅ |
| Bài nghe nhiều nhất | Top 1 | **Top 5** |
| Nghệ sĩ nghe nhiều nhất | Top 1 | **Top 5** |
| Khung giờ hay nghe (sáng / chiều / tối / khuya), ngày nghe nhiều nhất, mood nghe nhiều nhất | — | ✅ |
Người nghe ít hơn 5 lượt thấy lời nhắn "Listen a bit more to see your Wrapped".

## 2. Cái gì **không** làm
- Bảng "người nghe nhiều nhất"; **AI insight** và mọi chỗ gọi AI trong plan này (kể cả câu AI cho Wrapped); trang `/wrapped` riêng; **ảnh thẻ chia sẻ** (nên cũng **không cần thêm font** vào repo).
- Xuất CSV, báo cáo email định kỳ, thông báo bất thường, thông báo đẩy Wrapped cuối năm.
- Doanh thu thật theo từng giao dịch / hoàn tiền / thuế: MRR chỉ tính từ bảng gói trong app.
- Không thêm thư viện biểu đồ: vẽ bằng SVG tự viết (đủ đường + cột), có bảng số kèm theo cho trình đọc màn hình.

## 3. Cách làm, nói đơn giản
- **Admin:** các trang server `/admin/analytics`, `/admin/analytics/[type]/[id]`, `/admin/analytics/users/[id]` gọi các hàm `stats_*` của plan 2. Chỉ admin gọi được (kiểm tại DB). Khoảng thời gian lấy từ địa chỉ trang (`?range=30`, giá trị lạ → 30). Mỗi khối dữ liệu có `<Suspense>` + khung chờ như các trang admin hiện có; đọc `node_modules/next/dist/docs` trước khi viết (theo `AGENTS.md`).
- **MRR:** `stats_subscribers()` đếm theo gói / chu kỳ / trạng thái; MRR = tổng (giá tháng, hoặc giá năm ÷ 12) của gói `active` / `trialing`, giá lấy từ `stripe-plans.ts` (plan 1, nguồn duy nhất). **Không gắn nhãn "test mode"** (theo Alex); lưu ý nội bộ: tới khi Stripe chuyển live, con số này phản ánh các gói thử.
- **Công cụ quản trị:** các hàm DB `security definer` chỉ admin: `admin_remove_playlist_member(pid, uid)`, `admin_reset_playlist_invite(pid)`, `admin_remove_family_member(uid)`, `admin_revoke_family_invite(code)`. Mỗi hàm ghi `admin_audit` (hành động + người bị tác động). Server action bọc bằng `requireAdmin()` rồi gọi RPC, `revalidatePath` trang liên quan. Hộp "Manage" của playlist là modal nhỏ (tái dùng kiểu modal của `edit-playlist-modal.tsx`).
- **Wrapped:** hàm DB `user_wrapped(p_from, p_to)` (`security invoker`) chỉ đọc dòng của `auth.uid()`, trả JSON gọn: tổng phút, số lượt, số bài / nghệ sĩ khác nhau, top bài, top nghệ sĩ, số lượt theo 24 giờ (UTC), ngày nghe nhiều nhất, mood (join `track_ai_tags` nếu có). Component server `<WrappedSection/>` gắn vào `user-profile-view.tsx` **chỉ khi xem hồ sơ của chính mình**; Free chỉ nhận bản rút gọn (server cắt, không chỉ ẩn giao diện). Trình duyệt tự quy đổi 24 giờ UTC sang giờ địa phương để chọn khung giờ. Kỳ chọn qua `?wrapped=year|30d` (không đổi trang).
- Chỉ dùng số liệu từ `play_events` loại bỏ lượt chưa đạt ngưỡng 60 giây khi xếp hạng (đã chốt ở plan 2); tổng phút tính từ `played_ms`.

## 4. Cơ sở dữ liệu
Migration `supabase/migrations/0016_analytics_admin_wrapped.sql` (Alex chạy trong SQL Editor; số 0015 để dành cho plan 5 đang tạm dừng), idempotent:
- Hàm `stats_subscribers()` (admin), `user_wrapped(p_from, p_to)` (giới hạn khoảng ≤ 400 ngày) và 4 hàm `admin_*` ở mục 3.
- Policy đọc cho admin: `subscriptions`, `family_members`, `family_invites` (plan 1 chỉ cho chủ / thành viên đọc).
- **Sửa nhỏ plan 1 (đã ghi vào plan 1):** cột `subscriptions.created_at` để đếm "người mới 30 ngày".
- Không thêm bảng mới (không có AI, không cache).

## 5. Bảo mật / quyền
- Mọi trang `/admin/analytics/*` nằm dưới layout admin (`requireAdmin`); các hàm `stats_*` và `admin_*` tự kiểm `is_admin()` ở DB.
- Xem lịch sử nghe từng người luôn ghi `admin_audit`; không có đường xem "âm thầm".
- `user_wrapped` không nhận `user_id` → không thể hỏi dữ liệu người khác. Khối Wrapped không render ở hồ sơ người khác.
- Hành động gỡ thành viên / thu hồi link kiểm đầu vào là uuid hợp lệ, chặn tự gỡ chủ Family, và không để một Family rơi dưới "chủ" (chủ không bị gỡ).
- **K15:** Privacy Policy phải nói rõ admin có thể xem lịch sử nghe, và dữ liệu nghe dùng để tạo Wrapped / đề xuất.

## 6. Rủi ro
- **Dữ liệu ít** (10 bài, vài người nghe): biểu đồ thưa, Wrapped nghèo; có xử lý "chưa đủ dữ liệu".
- **Múi giờ:** admin xem theo giờ Việt Nam (`Asia/Ho_Chi_Minh`), sự kiện lưu UTC; có test cho hàm chia ngày.
- Gỡ thành viên playlist là hành động mạnh (người bị gỡ mất quyền sửa playlist) → modal xác nhận.
- MRR không nhãn "test" có thể gây hiểu nhầm trong lúc Stripe còn sandbox (Alex đã chọn vậy).

## 7. Test (theo `CLAUDE.md`)
**Chạy ngay, không DB, không mạng (thêm vào `UNIT`):** `test-mrr` (tháng / năm / Family, active / trialing / canceled, làm tròn) · `test-wrapped-format` (phút → "12h 30m", quy đổi giờ UTC → sáng / chiều / tối / khuya, hoà thì chọn ổn định, cắt top 1 / top 5 theo gói) · `test-wrapped-period` (This year, Last 30 days, năm nhuận, đầu năm) · `test-chart-scale` (khoảng chia đẹp, bucket rỗng, một điểm, toàn 0) · `test-range-param` (giá trị lạ → 30) · `test-delta` (so kỳ trước, chia cho 0).
**DB thật (thêm vào `DB`; chỉ sau khi Alex chạy `0016`; foreground, có timeout; xong chạy `clean-test-data.mjs --fail-if-found` và báo kết quả):** `test-analytics-admin-wrapped` — 4–5 user tạm (`@example.com`: free, premium, admin, thêm thành viên), nghệ sĩ + bài + playlist tạm (`${tag}`), sự kiện nghe chèn bằng service role với thời điểm cố định, gói / Family thử chèn bằng service role: `stats_subscribers` khớp; `user_wrapped` chỉ trả dữ liệu của người gọi và khoảng > 400 ngày bị từ chối; user thường gọi `stats_subscribers` / `admin_*` → lỗi; `admin_remove_playlist_member` gỡ đúng người, chuyển quyền chủ, từ chối khi chỉ còn 1 người; `admin_reset_playlist_invite` đổi code (code cũ không còn dùng được cho `join_playlist`); `admin_remove_family_member` trả lại chỗ, `admin_revoke_family_invite` vô hiệu link; mỗi hành động có dòng `admin_audit`; admin đọc được `subscriptions` / `family_*`, user thường chỉ thấy dòng của mình. Dọn trong `finally` (playlist → bài → nghệ sĩ → user), không nuốt lỗi xoá; `clean-test-data.mjs` quét thêm các bảng family / subscriptions của `@example.com`.
**Kiểm tay (Alex, ~10 phút):** nghe vài bài bằng 2 tài khoản → mở Analytics, bấm một bài, bấm Listening ở Users (xem có dòng trong nhật ký), thử Manage một playlist nhóm (gỡ người, reset link), xem khối Wrapped ở hồ sơ bằng tài khoản Free và Premium (so khác biệt), xác nhận hồ sơ người khác không có khối Wrapped.

## 8. Thứ tự làm
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | Module thuần (`mrr`, `wrapped-format`, `wrapped-period`, `chart-scale`, `range-param`, `delta`) + test thuần | `test:unit` xanh |
| 2 | Tab Analytics: tổng quan + biểu đồ + bảng xếp hạng | Alex xem được số |
| 3 | Trang chi tiết bài / nghệ sĩ / playlist + trang Listening + bảng nhật ký + link ở Users | build sạch |
| 4 | `0016` (Alex chạy) + `stats_subscribers` + khối Người đăng ký + cột Premium ở Users | số khớp |
| 5 | Công cụ quản trị: Manage playlist + khối Families | thao tác chạy, có nhật ký |
| 6 | Wrapped trong hồ sơ (`user_wrapped` + `<WrappedSection/>`) | Free / Premium khác nhau đúng |
| 7 | `test-analytics-admin-wrapped` (DB) | PASS + dọn sạch |
Nếu thiếu giờ, cắt từ dưới lên: Wrapped (6) → công cụ quản trị (5); giữ Analytics + người đăng ký.

## 9. Việc Alex phải làm
1. Chạy `0016_analytics_admin_wrapped.sql` trong SQL Editor (tới bước 4).
2. Kiểm tay (mục 7); dùng 2 tài khoản nghe thử để có dữ liệu.

## 10. Đã chốt / còn hỏi
**Đã chốt:** bỏ người nghe nhiều nhất · bỏ AI insight · Wrapped vào hồ sơ · bỏ thẻ chia sẻ · MRR không nhãn test · làm công cụ thu hồi link / gỡ thành viên.
**Còn cần xác nhận (2 điểm tôi tự diễn giải):**
1. Tôi **giữ** trang xem lịch sử nghe từng người (đã chốt ở plan 2), mở từ trang Users thay vì từ bảng "người nghe nhiều nhất" — đúng ý chưa?
2. Tôi bỏ luôn **câu AI** trong Wrapped (vì bỏ AI insight, plan này không còn AI) — đúng ý chưa?
3. Phân quyền Wrapped trong hồ sơ: Free = tổng phút + top 1 bài + top 1 nghệ sĩ; Premium = đủ bộ — đồng ý?
