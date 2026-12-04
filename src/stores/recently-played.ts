import localforage from "localforage";
import type { PlayerTrack } from "@/domain/types";

/** Bài đã nghe gần đây (mới nhất trước, tối đa 20) — lưu ở IndexedDB (localforage), mỗi tài khoản một bản. Chỉ dùng phía client. */
export const MAX_PLAYED = 20;
const db = localforage.createInstance({ name: "hone", storeName: "recently_played" });
const key = (userId: string) => `items:${userId}`;

export async function getPlayed(userId: string): Promise<PlayerTrack[]> {
  try { return (await db.getItem<PlayerTrack[]>(key(userId))) ?? []; } catch { return []; }
}

export async function addPlayed(userId: string, track: PlayerTrack) {
  const list = [track, ...(await getPlayed(userId)).filter((t) => t.id !== track.id)].slice(0, MAX_PLAYED);
  try { await db.setItem(key(userId), list); } catch {}
  return list;
}
