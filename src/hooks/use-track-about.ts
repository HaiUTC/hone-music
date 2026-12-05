"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { aboutSong, type About } from "@/use-cases/about-song";

const cache = new Map<string, About | null>(); // nhớ trong phiên: phân tích AI hiếm khi đổi, nghe lại bài không tải lại

/**
 * Thẻ "About this song" của một bài: đọc `track_ai_tags` bằng client của người dùng (RLS: chỉ khi thấy được bài) — KHÔNG gọi AI.
 * `loading` = đang tải; chưa có phân tích → about null (không hiện thẻ). Lỗi đọc cũng không hiện thẻ nhưng KHÔNG được nhớ → mở lại panel sẽ thử lại.
 */
export function useTrackAbout(trackId: string | undefined) {
  const [, rerender] = useState(0);
  const [failedId, setFailedId] = useState<string | null>(null);

  useEffect(() => {
    if (!trackId || cache.has(trackId)) return;
    let alive = true;
    supabaseBrowser().from("track_ai_tags").select("summary,moods,genres,language,themes").eq("track_id", trackId).maybeSingle()
      .then(({ data, error }) => {
        if (error) { if (alive) setFailedId(trackId); return; }
        cache.set(trackId, aboutSong(data));
        if (alive) rerender((n) => n + 1);
      });
    return () => { alive = false; };
  }, [trackId]);

  const cached = trackId ? cache.get(trackId) : null;
  return { loading: !!trackId && cached === undefined && failedId !== trackId, about: cached ?? null };
}
