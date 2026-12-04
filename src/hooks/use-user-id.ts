"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/infra/supabase/browser";

let cached: Promise<string | null> | null = null;
let watching = false;

/** Id của tài khoản đang đăng nhập (đọc session ở trình duyệt, nhớ lại; đổi tài khoản thì đọc lại). null = chưa đăng nhập. */
export function getUserId(): Promise<string | null> {
  const sb = supabaseBrowser();
  if (!watching) { watching = true; sb.auth.onAuthStateChange(() => { cached = null; }); }
  return (cached ??= sb.auth.getSession().then(({ data }) => data.session?.user.id ?? null));
}

/** Giống getUserId nhưng cho component: null cho tới khi đọc xong. Dùng để khoá dữ liệu IndexedDB theo tài khoản. */
export function useUserId(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => { let alive = true; getUserId().then((v) => { if (alive) setId(v); }); return () => { alive = false; }; }, []);
  return id;
}
