# Auth (user)

**Mục tiêu:** đăng ký, đăng nhập, quên mật khẩu.

**Đã chốt**
- Supabase Auth: Google OAuth và email + mật khẩu.
- Email gửi bằng Resend qua SMTP của Supabase, dùng domain Cloudflare đã verify.
- Phân quyền route theo `profiles.role`.

**Cần bạn chuẩn bị:** Google OAuth client ID/secret; Resend API key + verify domain (DNS ở Cloudflare).

**Chưa bàn:** có bắt xác nhận email không, giao diện trang auth, redirect sau khi đăng nhập.

## Việc cần fix / chốt sau (ghi 2026-12-03) — ĐÃ XỬ LÝ 2026-12-03, xem cuối file

### Bug: Login with Google không cho chọn tài khoản
- **Hiện tượng:** bấm nút Google thì đáng lẽ mở màn chọn Gmail của Google, nhưng app đăng nhập luôn bằng tài khoản đã đăng nhập trước đó.
- **Nơi liên quan:** `signInWithGoogle` trong `src/app/(auth)/actions.ts`, hiện gọi `signInWithOAuth({ provider: "google", options: { redirectTo } })` và không truyền `queryParams`.
- **Hướng sửa (giả thuyết, chưa chạy thử):** thêm `queryParams: { prompt: "select_account" }` vào `options` để Google luôn hiện màn chọn tài khoản. Cần thử trên trình duyệt thật. Cũng cần kiểm tra là `signOut` của app chỉ xoá session của app, còn session Google trong trình duyệt vẫn còn, nên đây có thể là hành vi bình thường của Google khi thiếu `prompt`.

### Chốt: cùng email, 2 cách đăng nhập
- Theo hiểu biết về Supabase (chưa kiểm chứng trên project này): email + mật khẩu và Google dùng cùng email đã xác minh thì gộp thành 1 `auth.users` với nhiều identity, nên cùng 1 `user.id` và cùng 1 profile.
- Rủi ro: email signup chưa xác nhận mà bị dùng ở Google (hoặc ngược lại) có thể dẫn tới chiếm tài khoản. Cách chắc chắn nhất là bật **Confirm email**.
- Việc cần làm: chạy thử 2 kịch bản (email trước rồi Google; Google trước rồi signup email) với email test; kiểm tra cài đặt *Confirm email* và *Allow manual linking* trong Supabase Dashboard; form signup không nên báo "email đã tồn tại".
- Liên quan mục "Chưa bàn: có bắt xác nhận email không" ở trên.

## Kết quả xử lý (2026-12-03)
- **Google chọn tài khoản:** `signInWithGoogle` thêm `queryParams: { prompt: "select_account" }`. Kiểm tra: Supabase chuyển tiếp `prompt=select_account` sang `accounts.google.com` (`scripts/test-auth-signup.mjs`). Bước chọn tài khoản trên màn Google cần Alex thử tay.
- **Cùng email, 2 cách đăng nhập:** Confirm email đang bật → email mới phải xác nhận mới đăng nhập được; `signUp` với email đã có tài khoản trả kết quả như thường (không lộ email đã tồn tại, không session, không tạo tài khoản trùng, mật khẩu mới không dùng được). Thông báo sau đăng ký đổi thành một câu chung: "Check your email… If you already have an account with this email, log in instead, or use Forgot password." Người đăng ký Google trước muốn thêm mật khẩu thì dùng Forgot password.
- Còn dựa vào hành vi mặc định của Supabase (chưa tự kiểm chứng vì cần Google thật): email Google đã xác minh + email mật khẩu đã xác nhận → gộp thành một user.
