"use client";

import { useEffect } from "react";
import { fetchSimilar } from "@/lib/queue-client";
import { useAutoplay } from "@/stores/autoplay-store";
import { useEntitlement } from "@/stores/entitlement-store";
import { usePlayer } from "@/stores/player-store";
import { fetchKey, shouldFetchAutoplay, similarParams } from "@/use-cases/smart-queue";

/**
 * Autoplay (Premium): khi sắp hết hàng đợi, xin `/api/queue/similar` và nối bài giống vào cuối (nguồn phát = queue).
 * Không vẽ gì. Lỗi / không có bài gợi ý → bỏ qua im lặng, nhạc dừng như cũ. Mỗi "tình huống" (bài đang phát + độ dài hàng đợi) chỉ xin một lần.
 */
export default function AutoplayBridge() {
  useEffect(() => { useAutoplay.getState().load(); }, []);

  useEffect(() => {
    let inFlight = false;
    let lastKey: string | null = null;
    const check = () => {
      const s = usePlayer.getState();
      const cur = s.queue[s.index];
      const ctx = { enabled: useAutoplay.getState().enabled, premium: useEntitlement.getState().isPremium, playing: s.playing, repeat: s.repeat, shuffle: s.shuffle, queueLen: s.queue.length, index: s.index, lastKey, inFlight };
      if (!cur || !shouldFetchAutoplay(ctx, cur.id)) return;
      const params = similarParams(s.queue, s.index);
      if (!params) return;
      inFlight = true;
      lastKey = fetchKey(cur.id, s.queue.length);
      void fetchSimilar(params).then((r) => {
        if (!r.ok) { if (r.reason === "premium") useEntitlement.getState().set(false); return; }
        const now = usePlayer.getState();
        if (now.queue[now.index]?.id !== cur.id) return; // trong lúc chờ đã đổi bài / phát hàng đợi khác: kết quả này không còn hợp
        now.append(r.tracks, { unique: true, smart: true });
      }).finally(() => { inFlight = false; check(); });
    };
    const unsubs = [usePlayer.subscribe(check), useAutoplay.subscribe(check), useEntitlement.subscribe(check)];
    check();
    return () => unsubs.forEach((u) => u());
  }, []);

  return null;
}
