"use client";

import { useEffect, useState } from "react";
import { fetchTranslation, type TranslateClientResult } from "@/lib/translate-client";
import { useEntitlement } from "@/stores/entitlement-store";
import { useTranslate } from "@/stores/translate-store";

const cache = new Map<string, string[]>(); // `${trackId}:${lang}` → các dòng dịch; nhớ trong phiên
const inflight = new Map<string, Promise<TranslateClientResult>>(); // panel nhỏ + toàn màn hình cùng mở: chỉ một lượt gọi

/**
 * Bản dịch lyrics của bài `trackId` theo ngôn ngữ đang chọn (store `useTranslate`). Chỉ gọi khi `enabled` (đang hiển thị lời), đã chọn ngôn ngữ và không phải Free.
 * `lines[i]` là bản dịch của dòng i; null khi chưa có. Lỗi không bị nhớ: bấm "Try again" (`retry`) hoặc đổi ngôn ngữ để thử lại.
 */
export function useLyricsTranslation(trackId: string | undefined, enabled: boolean) {
  const lang = useTranslate((s) => s.lang);
  const nonce = useTranslate((s) => s.nonce);
  const premium = useEntitlement((s) => s.isPremium);
  const hydrate = useTranslate((s) => s.hydrate);
  useEffect(() => { hydrate(); }, [hydrate]); // nhớ ngôn ngữ đã chọn lần trước (chỉ chạy một lần mỗi phiên)
  const [, bump] = useState(0);
  const [err, setErr] = useState<{ at: string; message: string } | null>(null);
  const key = trackId && lang ? `${trackId}:${lang}` : null;
  const at = key ? `${key}#${nonce}` : null;

  useEffect(() => {
    if (!enabled || !trackId || !lang || !key || premium === false || cache.has(key)) return;
    let alive = true;
    let p = inflight.get(key);
    if (!p) { p = fetchTranslation(trackId, lang).finally(() => inflight.delete(key)); inflight.set(key, p); }
    void p.then((r) => {
      if (r.ok) cache.set(key, r.lines);
      else if (r.reason === "premium") useEntitlement.getState().set(false);
      if (!alive) return;
      if (r.ok) bump((n) => n + 1);
      else setErr({ at: `${key}#${nonce}`, message: r.message });
    });
    return () => { alive = false; };
  }, [enabled, trackId, lang, key, premium, nonce]);

  const lines = key ? cache.get(key) ?? null : null;
  const error = err && err.at === at ? err.message : null;
  return { lang, lines, error, loading: !!key && enabled && premium !== false && !lines && !error };
}
