/** Lịch sử thanh toán hiển thị trong app (đọc từ Stripe, không lưu DB). Thuần logic + một hàm gọi Stripe có thể thay bằng đồ giả. */

export type InvoiceLike = {
  id: string; created: number; status?: string | null; total: number; amount_paid: number; currency: string;
  hosted_invoice_url?: string | null; invoice_pdf?: string | null; lines?: { data: { description?: string | null }[] };
};
export type InvoiceStatus = "Paid" | "Unpaid" | "Failed" | "Void";
export type InvoiceRow = { id: string; date: string; description: string; amountCents: number; currency: string; status: InvoiceStatus; url: string | null; pdf: string | null };

const STATUS: Record<string, InvoiceStatus> = { paid: "Paid", open: "Unpaid", uncollectible: "Failed", void: "Void" };
const https = (u: string | null | undefined) => (typeof u === "string" && u.startsWith("https://") ? u : null); // chỉ nhận liên kết https (không bao giờ javascript: / http:)

/** Bỏ hoá đơn nháp; mới nhất trước; mô tả lấy từ dòng đầu (cắt 80 ký tự); số tiền = đã trả nếu đã trả, không thì tổng. */
export function invoiceRows(list: readonly InvoiceLike[]): InvoiceRow[] {
  return list
    .filter((i) => i.status && STATUS[i.status])
    .map((i) => ({
      id: i.id, date: new Date(i.created * 1000).toISOString(),
      description: (i.lines?.data?.[0]?.description ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || "Rhythm Premium",
      amountCents: i.status === "paid" ? i.amount_paid : i.total, currency: (i.currency || "usd").toLowerCase(),
      status: STATUS[i.status as string], url: https(i.hosted_invoice_url), pdf: https(i.invoice_pdf),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** 1290,"usd" → "$12.90". Mã tiền lạ → hiện số kèm mã. */
export function formatMoney(cents: number, currency: string): string {
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100); }
  catch { return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`; }
}

export type InvoiceSource = { invoices: { list: (p: { customer: string; limit: number }) => Promise<{ data: InvoiceLike[] }> } };

/** Tối đa `limit` hoá đơn gần nhất của khách; lỗi Stripe → null (trang hiện "couldn't load", không hỏng cả tab). */
export async function listInvoices(stripe: InvoiceSource, customerId: string, limit = 12): Promise<InvoiceRow[] | null> {
  try { return invoiceRows((await stripe.invoices.list({ customer: customerId, limit })).data); }
  catch (e) { console.error("[listInvoices]", e instanceof Error ? e.message : e); return null; }
}
