import localforage from "localforage";
import type { PlayerTrack } from "@/domain/types";

/** Bài đã nghe gần đây (mới nhất trước, tối đa 20) — tạm lưu ở IndexedDB (localforage). Chỉ dùng phía client. */
export const MAX_PLAYED = 20;
const db = localforage.createInstance({ name: "hone", storeName: "recently_played" });
const KEY = "items";

export async function getPlayed(): Promise<PlayerTrack[]> {
  try { return (await db.getItem<PlayerTrack[]>(KEY)) ?? []; } catch { return []; }
}

export async function addPlayed(track: PlayerTrack) {
  const list = [track, ...(await getPlayed()).filter((t) => t.id !== track.id)].slice(0, MAX_PLAYED);
  try { await db.setItem(KEY, list); } catch {}
  return list;
}
