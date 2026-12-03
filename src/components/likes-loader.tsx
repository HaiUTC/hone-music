"use client";

import { useEffect } from "react";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { useLikes } from "@/stores/likes-store";

/** Nạp danh sách bài đã thích vào store khi vào app (không render gì). Xoá dữ liệu cũ trước để đổi tài khoản không dính tim của người trước. */
export default function LikesLoader() {
  const load = useLikes((s) => s.load);
  const reset = useLikes((s) => s.reset);
  useEffect(() => {
    reset();
    supabaseBrowser().from("likes").select("track_id").then(({ data }) => load((data ?? []).map((r) => r.track_id as string)));
  }, [load, reset]);
  return null;
}
