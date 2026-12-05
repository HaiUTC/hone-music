"use client";

import { useEffect } from "react";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { useEntitlement } from "@/stores/entitlement-store";

/** Hỏi một lần khi vào app: người này có Premium không (RPC is_premium) → nạp vào store. Không render gì. Lỗi → giữ "chưa biết" (không khoá). */
export default function EntitlementLoader() {
  const set = useEntitlement((s) => s.set);
  useEffect(() => {
    set(null); // đổi tài khoản không được dính quyền của người trước
    let alive = true;
    supabaseBrowser().rpc("is_premium").then(({ data, error }) => { if (alive && !error) set(data === true); });
    return () => { alive = false; };
  }, [set]);
  return null;
}
