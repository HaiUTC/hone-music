/** Kiểm tra khoá Stripe: trả về chuỗi lỗi, hoặc null nếu dùng được. Khoá live (sk_live_ / rk_live_) bị chặn trừ khi STRIPE_ALLOW_LIVE=1 (cổng K15). */
export function checkStripeKey(key: string | undefined, allowLive: string | undefined): string | null {
  if (!key) return "STRIPE_SECRET_KEY is not set";
  if (!/^(sk|rk)_(test|live)_/.test(key)) return "STRIPE_SECRET_KEY must start with sk_test_ (or rk_test_)";
  if (/^(sk|rk)_live_/.test(key) && allowLive !== "1") return "Refusing to use a live Stripe key: sandbox only until launch (set STRIPE_ALLOW_LIVE=1 to allow)";
  return null;
}
