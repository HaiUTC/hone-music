import localforage from "localforage";
import type { Hit } from "@/use-cases/search";

/** Recent searches lưu ở IndexedDB (localforage), mới nhất trước, tối đa 20. Chỉ dùng phía client. */
export const MAX_RECENT = 20;
const db = localforage.createInstance({ name: "hone", storeName: "recent_searches" });
const KEY = "items";
const same = (a: Hit, b: Hit) => a.kind === b.kind && a.id === b.id;

export async function getRecents(): Promise<Hit[]> {
  try { return (await db.getItem<Hit[]>(KEY)) ?? []; } catch { return []; }
}

async function save(list: Hit[]) {
  try { await db.setItem(KEY, list); } catch {}
  return list;
}

export const addRecent = async (hit: Hit) => save([hit, ...(await getRecents()).filter((r) => !same(r, hit))].slice(0, MAX_RECENT));
export const removeRecent = async (hit: Hit) => save((await getRecents()).filter((r) => !same(r, hit)));
export const clearRecents = () => save([]);
