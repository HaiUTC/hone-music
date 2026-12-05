import "server-only";
import { aiConfigured, aiModels, AiError, embed } from "@/infra/ai";
import { QUERY_MIN_CHARS, RRF_WEIGHTS, SEMANTIC_MIN, SEMANTIC_TOP } from "@/use-cases/ai-constants";
import { hitKey, loadHits, type RankedHit, type Sb } from "@/use-cases/catalog-hits";
import { normalizeQuery } from "@/use-cases/embed-text";
import { createQueryEmbedCache } from "@/use-cases/query-embed-cache";
import { aboveMin, pinFirst, rrf, type RankedList } from "@/use-cases/rrf";

/** Embedding của câu truy vấn, giữ 10 phút trong bộ nhớ server (giảm số lần gọi AI khi nhiều người / bấm lại cùng một câu). */
export const queryCache = createQueryEmbedCache(); // export: hàng đợi mood (recommend/queue-ai.ts) dùng chung

type Profile = { track_id: string; similarity: number };
type Chunk = { track_id: string; idx: number; content: string; similarity: number };

const snippetOf = (text: string) => { const t = text.replace(/\s*\n\s*/g, " / ").trim(); return t.length > 140 ? `${t.slice(0, 139)}…` : t; };

/**
 * Tầng 2 — tìm theo ý nghĩa (mọi user, không credit / hạn mức). Chỉ chạy khi bấm Enter trên trang /search, không bao giờ khi đang gõ.
 * Gộp bằng RRF: tên (tầng 1) > lyric chính xác > vector đoạn lyric > vector hồ sơ bài. Kết quả khớp tên chính xác / tiền tố / chứa luôn đứng đầu.
 * Trả null (→ caller dùng nguyên tầng 1, không báo lỗi) khi: chưa cấu hình AI · câu quá ngắn · lỗi AI / timeout · chưa chạy migration 0012.
 */
export async function semanticMerge(query: string, tier1: RankedHit[], sb: Sb): Promise<RankedHit[] | null> {
  if (!aiConfigured()) return null;
  const q = normalizeQuery(query);
  if (Array.from(q).length < QUERY_MIN_CHARS) return null;
  const model = aiModels().embed;

  try {
    // timeout ngắn: người dùng đang chờ trang kết quả, AI chậm thì bỏ qua tầng 2
    const vec = await queryCache.getOrCompute(model, q, async () => (await embed([q], { timeoutMs: 6_000, maxRetries: 1 }))[0]);
    const arg = { p_embedding: `[${vec.join(",")}]`, p_model: model, p_limit: SEMANTIC_TOP };
    const [prof, chunk] = await Promise.all([sb.rpc("match_tracks", arg), sb.rpc("match_lyric_chunks", arg)]);
    if (prof.error && chunk.error) { console.error("[semantic] match RPCs failed:", prof.error.code ?? prof.error.message); return null; }

    const profiles = aboveMin((prof.data ?? []) as Profile[], SEMANTIC_MIN);
    const chunks = aboveMin((chunk.data ?? []) as Chunk[], SEMANTIC_MIN);
    const bestChunk = new Map<string, Chunk>(); // RPC đã sắp giảm dần theo độ giống → lần đầu là đoạn khớp nhất
    for (const c of chunks) if (!bestChunk.has(c.track_id)) bestChunk.set(c.track_id, c);

    const byKey = new Map(tier1.map((r) => [hitKey(r.hit), r]));
    const song = (id: string) => `song:${id}`;
    const lists: RankedList[] = [
      { name: "name", weight: RRF_WEIGHTS.name, ids: tier1.filter((r) => r.rank <= 3).map((r) => hitKey(r.hit)) },
      { name: "lyric", weight: RRF_WEIGHTS.lyric, ids: tier1.filter((r) => r.rank === 4).map((r) => hitKey(r.hit)) },
      { name: "chunk", weight: RRF_WEIGHTS.chunk, ids: [...bestChunk.keys()].map(song) },
      { name: "profile", weight: RRF_WEIGHTS.profile, ids: profiles.map((p) => song(p.track_id)) },
    ];
    const fused = pinFirst(tier1.filter((r) => r.rank <= 2).map((r) => hitKey(r.hit)), rrf(lists));

    // bài chỉ có ở tầng 2: nạp chi tiết + lý do khớp (đoạn lyric gần nhất, không có thì tóm tắt của bài)
    const extraIds = fused.map((f) => f.id).filter((k) => !byKey.has(k) && k.startsWith("song:")).map((k) => k.slice(5));
    if (!extraIds.length) return fused.flatMap((f) => byKey.get(f.id) ?? []);
    const [details, tags] = await Promise.all([
      loadHits(sb, extraIds.map((id) => ({ kind: "song" as const, id }))),
      sb.from("track_ai_tags").select("track_id,summary").in("track_id", extraIds),
    ]);
    const summary = new Map((tags.data ?? []).map((t) => [t.track_id as string, (t.summary as string | null) ?? ""]));
    const sim = new Map(profiles.map((p) => [p.track_id, p.similarity]));

    return fused.flatMap((f): RankedHit[] => {
      const known = byKey.get(f.id);
      if (known) return [known];
      const id = f.id.slice(5), hit = details.get(f.id);
      if (!hit) return []; // RLS giấu hoặc đã bị xoá
      const text = bestChunk.get(id)?.content ? snippetOf(bestChunk.get(id)!.content) : summary.get(id) ?? "";
      hit.match = { kind: "semantic", text };
      return [{ kind: "song", rank: 5, score: bestChunk.get(id)?.similarity ?? sim.get(id) ?? 0, hit }];
    });
  } catch (e) {
    // chỉ ghi loại lỗi (không ghi nội dung câu tìm / phản hồi); rơi về tầng 1
    console.error("[semantic] fallback to tier 1:", e instanceof AiError ? e.kind : "error");
    return null;
  }
}
