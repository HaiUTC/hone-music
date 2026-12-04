"use client";

import { useEffect, useState } from "react";
import { artistIdFromHref } from "@/use-cases/artist-id";
import type { ArtistInfo } from "@/use-cases/get-artist-info";

const cache = new Map<string, ArtistInfo | null>(); // nhớ trong phiên: đổi bài trong cùng nghệ sĩ không tải lại

/** Thông tin nghệ sĩ của link `/artist/<id>`. `loading` = đang tải; bài không thuộc nghệ sĩ (Suno) → info null, không loading. */
export function useArtistInfo(href: string) {
  const id = artistIdFromHref(href);
  const [, rerender] = useState(0);

  useEffect(() => {
    if (!id || cache.has(id)) return;
    let alive = true;
    fetch(`/api/artist-info?id=${id}`).then((r) => r.json()).catch(() => null).then((info: ArtistInfo | null) => {
      cache.set(id, info);
      if (alive) rerender((n) => n + 1);
    });
    return () => { alive = false; };
  }, [id]);

  const cached = id ? cache.get(id) : null; // undefined = chưa tải xong
  return { loading: cached === undefined, info: cached ?? null };
}
