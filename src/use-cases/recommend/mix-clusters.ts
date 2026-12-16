/** Gom bài đã thích theo mood chủ đạo → các cụm cho Daily Mix; đặt tên từ từ vựng mood (không cần LLM). Thuần logic. */
import { MOOD_VOCAB, type Mood } from "../ai-constants";

export type ClusterItem = { id: string; moods: Mood[] };
export type MixCluster = { mood: Mood | null; name: string; ids: string[] };

export const MOOD_MIX_NAME: Record<Mood, string> = {
  chill: "Chill Mix", sad: "Sad Mix", romantic: "Romantic Mix", happy: "Happy Mix", energetic: "Energy Mix",
  focus: "Focus Mix", party: "Party Mix", nostalgic: "Nostalgia Mix", angry: "Intense Mix", dreamy: "Dreamy Mix",
};
/** Tên cụm gộp (các mood nhỏ + bài chưa có tag). */
export const MIXED_NAME = "Rhythm Mix";
export const CLUSTER_DEFAULTS = { minSize: 5, maxClusters: 4 } as const;

/**
 * Mỗi bài thuộc mood ĐẦU TIÊN trong tag (LLM liệt kê mood nổi bật nhất trước). Cụm có ít hơn `minSize` bài được gộp chung với bài chưa có tag
 * thành một cụm "Rhythm Mix" (chỉ giữ nếu đủ `minSize`). Trả tối đa `maxClusters` cụm: cụm lớn trước (hoà → theo thứ tự từ vựng mood), cụm gộp luôn cuối.
 * Bài trùng id chỉ tính một lần. Mọi cụm trả về đều có ≥ `minSize` bài.
 */
export function clusterByMood(items: ClusterItem[], opts: { minSize?: number; maxClusters?: number } = {}): MixCluster[] {
  const minSize = Math.max(1, opts.minSize ?? CLUSTER_DEFAULTS.minSize);
  const maxClusters = Math.max(0, opts.maxClusters ?? CLUSTER_DEFAULTS.maxClusters);
  const seen = new Set<string>();
  const byMood = new Map<Mood, string[]>();
  const rest: string[] = [];
  for (const it of items) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const m = it.moods.find((x) => (MOOD_VOCAB as readonly string[]).includes(x));
    if (m) byMood.set(m, [...(byMood.get(m) ?? []), it.id]); else rest.push(it.id);
  }
  const big: MixCluster[] = [];
  for (const mood of MOOD_VOCAB) {
    const ids = byMood.get(mood);
    if (!ids) continue;
    if (ids.length >= minSize) big.push({ mood, name: MOOD_MIX_NAME[mood], ids }); else rest.push(...ids);
  }
  big.sort((a, b) => b.ids.length - a.ids.length); // sort ổn định: hoà giữ thứ tự từ vựng
  const out: MixCluster[] = big.slice(0, maxClusters);
  if (rest.length >= minSize && out.length < maxClusters) out.push({ mood: null, name: MIXED_NAME, ids: rest });
  return out;
}
