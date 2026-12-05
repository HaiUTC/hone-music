/** Cache embedding của câu truy vấn trong bộ nhớ server (khoá = model + câu đã chuẩn hoá, hết hạn sau TTL). Thuần logic. */
import { QUERY_CACHE_MAX, QUERY_CACHE_TTL_MS } from "./ai-constants";
import { queryCacheKey } from "./embed-text";

export type QueryEmbedCache = ReturnType<typeof createQueryEmbedCache>;

export function createQueryEmbedCache({ ttlMs = QUERY_CACHE_TTL_MS, max = QUERY_CACHE_MAX, now = Date.now }: { ttlMs?: number; max?: number; now?: () => number } = {}) {
  const store = new Map<string, { at: number; vec: number[] }>();
  const inflight = new Map<string, Promise<number[]>>();

  const get = (model: string, q: string): number[] | null => {
    const key = queryCacheKey(model, q), hit = store.get(key);
    if (!hit) return null;
    if (now() - hit.at >= ttlMs) { store.delete(key); return null; }
    return hit.vec;
  };
  const set = (model: string, q: string, vec: number[]) => {
    const key = queryCacheKey(model, q);
    store.delete(key); // đưa lên cuối (mới nhất)
    store.set(key, { at: now(), vec });
    while (store.size > max) store.delete(store.keys().next().value as string); // đầy → bỏ cái cũ nhất
  };
  /** Hit → trả ngay; miss → gọi `compute` (nhiều lượt cùng câu đồng thời chỉ gọi 1 lần). Lỗi không bị cache. */
  const getOrCompute = async (model: string, q: string, compute: () => Promise<number[]>): Promise<number[]> => {
    const hit = get(model, q);
    if (hit) return hit;
    const key = queryCacheKey(model, q);
    const pending = inflight.get(key);
    if (pending) return pending;
    const p = compute().then((vec) => { set(model, q, vec); return vec; }).finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
  return { get, set, getOrCompute, size: () => store.size };
}
