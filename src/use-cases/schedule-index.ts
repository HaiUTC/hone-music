import "server-only";
import { after } from "next/server";
import { aiConfigured } from "@/infra/ai";
import { supabaseAdmin } from "@/infra/supabase/server";
import { indexTrack } from "@/use-cases/index-track-ai";

/**
 * Sau khi admin lưu bài: lập chỉ mục AI ở nền (`after`, chạy sau khi trả response). Lỗi chỉ ghi log, KHÔNG bao giờ làm hỏng việc lưu.
 * Chưa cấu hình AI → không làm gì. Nội dung không đổi → indexTrack tự bỏ qua (không tốn tiền AI).
 */
export function scheduleIndexTrack(trackId: string) {
  if (!aiConfigured()) return;
  try {
    after(async () => {
      try {
        const r = await indexTrack(supabaseAdmin(), trackId);
        if (!r.ok) console.error("[ai-index] background index failed:", r.reason);
      } catch { console.error("[ai-index] background index crashed"); }
    });
  } catch { console.error("[ai-index] could not schedule background index"); }
}
