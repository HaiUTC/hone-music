"use client";

import { useEffect } from "react";
import { reportShareVisit } from "@/lib/track-events";
import { parseShareRef, type ShareType } from "@/use-cases/share-link";

/**
 * Không có UI. Trang được mở bằng link chia sẻ (`?ref=<người chia sẻ>`) → báo 1 lượt mở link, rồi bỏ `ref` khỏi URL (refresh không bắn lại; server vẫn chặn trùng 24h).
 * Bắn trong useEffect (chỉ chạy khi trang thật sự mở ở trình duyệt) → Next prefetch khi rê chuột vào link KHÔNG tạo lượt giả.
 * Khách mở link: proxy chuyển về đăng nhập rồi quay lại đúng URL (còn ?ref=) nên chỉ tính sau khi đăng nhập.
 */
export default function ShareVisitBeacon({ type, id }: { type: ShareType; id: string }) {
  useEffect(() => {
    const ref = parseShareRef(window.location.search);
    if (!ref) return;
    reportShareVisit({ entity: type, id, sharerId: ref });
    const url = new URL(window.location.href);
    url.searchParams.delete("ref");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [type, id]);
  return null;
}
