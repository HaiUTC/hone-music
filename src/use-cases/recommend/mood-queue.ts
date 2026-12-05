/** Hàng đợi theo mood: chip (không gọi AI) hoặc câu gõ tự do ("tập gym": 1 embedding + 1 chat nhỏ). */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListTrack } from "@/domain/types";
import { aboveMin } from "@/use-cases/rrf";
import { DEFAULT_INTENT, type MoodIntent } from "./mood-intent";
import { planForMood } from "./mood-map";
import { arrangeToTracks, loadTags, matchTracks, tagOf, type Candidate, type Tag } from "./queue-data";
import type { MoodRequest } from "./queue-input";

/** Phần AI được tiêm vào (test dùng bản giả). `null` = chưa cấu hình AI. */
export type QueueAi = {
  embed: (text: string) => Promise<number[]>;
  /** Không bao giờ ném lỗi: AI lỗi / trả rác thì trả DEFAULT_INTENT. */
  intent: (prompt: string) => Promise<MoodIntent>;
};

export const MOOD_QUEUE = {
  candidates: 60,
  /** Độ giống tối thiểu giữa câu gõ và hồ sơ bài. Tạm đoán (thấp hơn SEMANTIC_MIN của search vì đây là hàng đợi, thà ra bài gần đúng); chỉnh theo dữ liệu thật. */
  promptMin: 0.2,
  /** Lọc theo mood / energy của câu gõ mà còn ít hơn chừng này bài thì bỏ lọc (catalog nhỏ không được làm trống hàng đợi). */
  minAfterFilter: 5,
  untaggedScan: 60,
  untaggedRelevance: 0.1,
  outOfRangePenalty: 0.25,
} as const;

export async function moodQueue(sb: SupabaseClient, req: MoodRequest, deps: { model: string; ai: QueueAi | null }): Promise<ListTrack[]> {
  return req.kind === "mood" ? chipQueue(sb, req.mood, req.length) : promptQueue(sb, req.prompt, req.length, deps);
}

/** Chip: bài mang mood của chip (mood chính điểm cao nhất) + vài bài chưa gắn tag (điểm thấp) → xếp theo đường cong của mood. */
async function chipQueue(sb: SupabaseClient, mood: Parameters<typeof planForMood>[0], length: number): Promise<ListTrack[]> {
  const plan = planForMood(mood);
  const [{ data: tagged, error }, { data: newest, error: e2 }] = await Promise.all([
    sb.from("track_ai_tags").select("track_id,moods,energy").overlaps("moods", plan.moods).limit(300),
    sb.from("tracks").select("id").order("created_at", { ascending: false }).limit(MOOD_QUEUE.untaggedScan),
  ]);
  if (error || e2) throw new Error(`mood queue: ${(error ?? e2)!.message}`);
  const tags = new Map<string, Tag>();
  const pool: Candidate[] = [];
  for (const r of tagged ?? []) {
    const t = tagOf(r);
    tags.set(r.track_id as string, t);
    const rank = t.moods[0] === mood ? 1 : plan.moods.includes(t.moods[0]) ? 0.85 : 0.7;
    const outside = t.energy != null && (t.energy < plan.energyRange[0] || t.energy > plan.energyRange[1]);
    pool.push({ id: r.track_id as string, relevance: rank - (outside ? MOOD_QUEUE.outOfRangePenalty : 0) });
  }
  const ids = (newest ?? []).map((r) => r.id as string).filter((id) => !tags.has(id));
  if (ids.length) {
    const known = await loadTags(sb, ids); // bài mới có thể đã có tag mood khác
    for (const id of ids) if (!known.has(id)) pool.push({ id, relevance: MOOD_QUEUE.untaggedRelevance });
  }
  return arrangeToTracks(sb, pool, tags, length, plan.shape);
}

/** Gõ tự do: embedding + ý định → bài gần nghĩa nhất → lọc mềm theo mood / energy → xếp. AI không dùng được thì rơi về tìm theo từ khoá. */
async function promptQueue(sb: SupabaseClient, prompt: string, length: number, deps: { model: string; ai: QueueAi | null }): Promise<ListTrack[]> {
  const semantic = await embedPrompt(prompt, deps.ai);
  if (!semantic) return keywordQueue(sb, prompt, length);

  const found = aboveMin(await matchTracks(sb, semantic.vec, deps.model, MOOD_QUEUE.candidates, []), MOOD_QUEUE.promptMin);
  const tags = await loadTags(sb, found.map((c) => c.id));
  const intent = semantic.intent;
  const fits = (id: string) => {
    const t = tags.get(id);
    if (!t) return true; // chưa gắn tag: không đủ cơ sở để loại
    const moodOk = !intent.moods.length || t.moods.some((m) => intent.moods.includes(m));
    const energyOk = t.energy == null || (t.energy >= intent.energyMin && t.energy <= intent.energyMax);
    return moodOk && energyOk;
  };
  const filtered = found.filter((c) => fits(c.id));
  const use = filtered.length >= Math.min(length, MOOD_QUEUE.minAfterFilter) ? filtered : found;
  return arrangeToTracks(sb, use.map((c) => ({ id: c.id, relevance: c.similarity })), tags, length, intent.shape);
}

async function embedPrompt(prompt: string, ai: QueueAi | null): Promise<{ vec: number[]; intent: MoodIntent } | null> {
  if (!ai) return null;
  try {
    const [vec, intent] = await Promise.all([ai.embed(prompt), ai.intent(prompt).catch(() => DEFAULT_INTENT)]);
    return { vec, intent };
  } catch (e) {
    console.error("[mood-queue] AI unavailable, using keyword search:", e instanceof Error ? e.message : "error");
    return null;
  }
}

/** Không có AI: tìm theo tên / lyric (search_catalog), xếp theo hạng khớp. */
async function keywordQueue(sb: SupabaseClient, prompt: string, length: number): Promise<ListTrack[]> {
  const { data, error } = await sb.rpc("search_catalog", { p_q: prompt, p_songs: Math.max(length, 30), p_artists: 0, p_playlists: 0 });
  if (error) throw new Error(`search_catalog: ${error.message}`);
  const songs = ((data ?? []) as { kind: string; id: string; rank: number }[]).filter((r) => r.kind === "song");
  const tags = await loadTags(sb, songs.map((s) => s.id));
  return arrangeToTracks(sb, songs.map((s) => ({ id: s.id, relevance: 1 - s.rank * 0.15 })), tags, length, "arc");
}
