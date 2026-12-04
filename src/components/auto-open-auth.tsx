"use client";

import { useEffect } from "react";
import { useGuestAuth } from "@/components/guest-shell";
import type { AuthMode } from "@/components/auth-view";

/** Khách vào `/?auth=login|signup|forgot[&next=…]` (từ link mời, trang cần đăng nhập, link cũ…) → mở modal đăng nhập ngay, rồi dọn query khỏi URL. */
export default function AutoOpenAuth({ mode, next }: { mode: AuthMode; next: string }) {
  const open = useGuestAuth();
  useEffect(() => {
    open(mode, next);
    window.history.replaceState(null, "", "/");
  }, [open, mode, next]);
  return null;
}
