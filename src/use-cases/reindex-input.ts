/** Kiểm body của POST /api/admin/ai/reindex. Thuần logic. */

export const REINDEX_DEFAULT_LIMIT = 5; // mỗi lần tối đa vài bài: mỗi bài ≈ 1 lệnh chat + 1 lệnh embeddings (vài chục giây trong trường hợp xấu)
export const REINDEX_MAX_LIMIT = 20;

export type ReindexInput = { trackId: string; force: boolean } | { all: true; limit: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `{ trackId, force? }` (một bài, force mặc định true: admin bấm Re-index chủ động) hoặc `{ all: true, limit? }` (các bài còn thiếu, không force). Sai → null. */
export function parseReindexBody(body: unknown): ReindexInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.trackId === "string") return UUID.test(b.trackId) && b.all === undefined ? { trackId: b.trackId.toLowerCase(), force: b.force !== false } : null;
  if (b.all === true) {
    const n = typeof b.limit === "number" && Number.isFinite(b.limit) ? Math.floor(b.limit) : REINDEX_DEFAULT_LIMIT;
    return { all: true, limit: Math.min(REINDEX_MAX_LIMIT, Math.max(1, n)) };
  }
  return null;
}
