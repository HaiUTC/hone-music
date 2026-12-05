import { stripe, stripeConfigured } from "@/infra/stripe";
import { supabaseService } from "@/infra/supabase/service";
import { applyStripeEvent } from "@/use-cases/apply-stripe-event";

/**
 * Webhook Stripe (proxy.ts cho qua không cần đăng nhập — tự xác thực bằng chữ ký).
 * Cần body THÔ nguyên bản để kiểm chữ ký → `req.text()`, không parse JSON trước.
 * 400 = chữ ký sai · 200 = đã xử lý hoặc event trùng · 500 = lỗi tạm, Stripe sẽ gửi lại.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !stripeConfigured()) return Response.json({ error: "billing_not_configured" }, { status: 503 });
  const signature = req.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "missing_signature" }, { status: 400 });

  const body = await req.text();
  let event;
  try {
    event = stripe().webhooks.constructEvent(body, signature, secret);
  } catch {
    return Response.json({ error: "invalid_signature" }, { status: 400 });
  }

  try {
    const svc = supabaseService();
    // đã xử lý rồi → 200, không làm lại. Ghi sổ SAU khi xử lý xong: lỗi giữa chừng thì Stripe gửi lại vẫn được xử lý.
    const { data: seen, error: readErr } = await svc.from("stripe_events").select("id").eq("id", event.id).maybeSingle();
    if (readErr) throw new Error(`stripe_events: ${readErr.message}`);
    if (seen) return Response.json({ received: true, duplicate: true });

    const result = await applyStripeEvent(svc, event, { getSubscription: (id) => stripe().subscriptions.retrieve(id) });
    const { error } = await svc.from("stripe_events").upsert({ id: event.id, type: event.type }, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(`stripe_events: ${error.message}`);
    return Response.json({ received: true, applied: result.applied, ...(result.reason ? { reason: result.reason } : {}) });
  } catch (e) {
    // không log body / token; chỉ id + loại event + lý do
    console.error(`[stripe webhook] ${event.id} ${event.type}:`, e instanceof Error ? e.message : e);
    return Response.json({ error: "processing_failed" }, { status: 500 });
  }
}
