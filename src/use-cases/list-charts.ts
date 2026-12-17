import type { SupabaseClient } from "@supabase/supabase-js";
import { orderCharts, type Chart } from "@/use-cases/charts";

/** Các bảng admin đã bật. Lỗi (vd. chưa chạy migration 0020) → [] để trang chủ vẫn chạy. */
export async function listCharts(sb: SupabaseClient): Promise<Chart[]> {
  const { data, error } = await sb.from("charts").select("period,region,color");
  return error ? [] : orderCharts(data ?? []);
}
