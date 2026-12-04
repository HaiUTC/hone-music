import localforage from "localforage";
import type { Hit } from "@/use-cases/search";

/** Recent searches lưu ở IndexedDB (localforage), mới nhất trước, tối đa 20, mỗi tài khoản một bản. Chỉ dùng phía client. */
export const MAX_RECENT = 20;
const db = localforage.createInstance({ name: "hone", storeName: "recent_searches" });
const key = (userId: string) => `items:${userId}`;
const same = (a: Hit, b: Hit) => a.kind === b.kind && a.id === b.id;

export async function getRecents(userId: string): Promise<Hit[]> {
  try { return (await db.getItem<Hit[]>(key(userId))) ?? []; } catch { return []; }
}

async function save(userId: string, list: Hit[]) {
  try { await db.setItem(key(userId), list); } catch {}
  return list;
}

export const addRecent = async (userId: string, hit: Hit) => save(userId, [hit, ...(await getRecents(userId)).filter((r) => !same(r, hit))].slice(0, MAX_RECENT));
export const removeRecent = async (userId: string, hit: Hit) => save(userId, (await getRecents(userId)).filter((r) => !same(r, hit)));
export const clearRecents = (userId: string) => save(userId, []);
