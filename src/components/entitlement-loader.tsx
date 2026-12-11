"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { useEntitlement } from "@/stores/entitlement-store";

let generation = 0; // chỉ nhận kết quả của lần hỏi mới nhất (tránh kết quả cũ về muộn ghi đè); app chỉ có một loader

/**
 * Giữ cờ Premium của người dùng trong store (RPC is_premium). Không render gì. Lỗi → giữ nguyên giá trị đang có ("chưa biết" thì không khoá).
 * Hỏi lại khi: vào app / đổi URL (kể cả chỉ đổi query: join Family → `?joined=1`, đổi gói → `?changed=1`) / quay lại tab.
 * Nhờ vậy vừa vào Family, đổi gói, hoặc bị chủ gỡ khỏi Family thì khoá nhạc Premium đổi theo mà không cần tải lại trang.
 */
export default function EntitlementLoader() {
  const set = useEntitlement((s) => s.set);
  const pathname = usePathname();
  const search = useSearchParams().toString();

  const refresh = useCallback(() => {
    const n = ++generation;
    supabaseBrowser().rpc("is_premium").then(({ data, error }) => { if (n === generation && !error) set(data === true); });
  }, [set]);

  useEffect(() => { set(null); return () => { generation++; }; }, [set]); // đổi tài khoản không được dính quyền của người trước
  useEffect(() => { refresh(); }, [refresh, pathname, search]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("focus", onVisible); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);
  return null;
}
