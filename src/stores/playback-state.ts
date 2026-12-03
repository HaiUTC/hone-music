import localforage from "localforage";
import type { Snapshot } from "@/use-cases/playback-snapshot";

/** Bài đang nghe + thời điểm đang nghe, lưu ở IndexedDB (localforage), mỗi tài khoản một bản. Chỉ dùng phía client. */
const db = localforage.createInstance({ name: "hone", storeName: "playback" });
const key = (userId: string) => `now-playing:${userId}`;

/** Trả dữ liệu thô — nơi gọi phải qua `parseSnapshot` (dữ liệu cũ / hỏng bị loại). */
export async function loadPlayback(userId: string): Promise<unknown> {
  try { return await db.getItem(key(userId)); } catch { return null; }
}

export async function savePlayback(userId: string, snap: Snapshot) {
  try { await db.setItem(key(userId), snap); } catch {}
}
