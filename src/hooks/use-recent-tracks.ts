"use client";

import { useEffect, useState } from "react";
import type { ListTrack } from "@/domain/types";
import { useUserId } from "@/hooks/use-user-id";
import { getPlayed } from "@/stores/recently-played";

const SETTLE_MS = 400; // đợi player kịp ghi bài vừa chuyển vào IndexedDB

/**
 * Bài đã nghe gần đây của tài khoản này (mới nhất trước): đọc id từ IndexedDB rồi lấy lại thông tin mới nhất từ server
 * (bài đã xoá / không còn xem được tự biến mất, src luôn đúng). null = đang tải. `refreshKey` đổi → tải lại.
 */
export function useRecentTracks(refreshKey?: string) {
  const userId = useUserId();
  const [tracks, setTracks] = useState<ListTrack[] | null>(null);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const t = setTimeout(async () => {
      const ids = (await getPlayed(userId)).map((x) => x.id);
      const list: ListTrack[] = ids.length ? await (await fetch(`/api/tracks?ids=${ids.join(",")}`)).json().catch(() => []) : [];
      if (alive) setTracks(list);
    }, SETTLE_MS);
    return () => { alive = false; clearTimeout(t); };
  }, [userId, refreshKey]);

  return tracks;
}
