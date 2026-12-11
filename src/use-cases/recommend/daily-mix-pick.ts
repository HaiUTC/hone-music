/** Chọn bài cho một mix: ~60% "quen" + ~40% "mới", xê dịch theo hạt giống của ngày, trần nghệ sĩ. Thuần logic, không AI. */
import { mulberry32 } from "./daily-seed";
import { mmr } from "./mmr";
import { MIX } from "./mix-kind";

export type MixCand = { id: string; artistId: string | null; similarity: number };
export type PickOptions = {
  /** Bài đã thích / đã nghe gần đây / nghệ sĩ quen → thuộc nhóm "quen"; còn lại là "mới". */
  liked: ReadonlySet<string>;
  played: ReadonlySet<string>;
  familiarArtists: ReadonlySet<string>;
  /** Hạt giống ổn định theo (user, ngày, mix) — xem `seedFor`. */
  seed: number;
  limit?: number;
  familiarShare?: number;
  jitter?: number;
};

/**
 * Trả id bài của mix, tối đa `limit`, KHÔNG lặp, đã áp trần nghệ sĩ (≤ 2 / 10 bài liền nhau, hard cap nên có thể ít hơn).
 * Cùng đầu vào + cùng seed → cùng kết quả (mix không đổi trong ngày); seed khác (ngày khác) → thứ tự / lựa chọn có thể khác.
 * Nhóm nào thiếu thì nhóm kia bù (catalog nhỏ không làm mix ngắn đi vô cớ).
 */
export function pickMix(cands: MixCand[], o: PickOptions): string[] {
  const limit = Math.max(0, Math.floor(o.limit ?? MIX.limit));
  const share = Math.min(1, Math.max(0, o.familiarShare ?? MIX.familiarShare));
  const jitter = Math.max(0, o.jitter ?? MIX.jitter);
  const rnd = mulberry32(o.seed);
  const seen = new Set<string>();
  // jitter gán theo thứ tự đầu vào (RPC trả cố định theo độ giống) nên cùng dữ liệu → cùng kết quả
  const scored = cands
    .filter((c) => Number.isFinite(c.similarity) && !seen.has(c.id) && (seen.add(c.id), true))
    .map((c) => ({ id: c.id, artistId: c.artistId, score: c.similarity + (rnd() - 0.5) * jitter }));
  const isFamiliar = (c: { id: string; artistId: string | null }) => o.liked.has(c.id) || o.played.has(c.id) || (!!c.artistId && o.familiarArtists.has(c.artistId));
  const fam = scored.filter(isFamiliar), fresh = scored.filter((c) => !isFamiliar(c));

  const targetFam = Math.round(limit * share);
  let famSel = mmr(fam, { limit: targetFam });
  let newSel = mmr(fresh, { limit: limit - targetFam });
  if (famSel.length < targetFam) newSel = mmr(fresh, { limit: limit - famSel.length });
  else if (newSel.length < limit - targetFam) famSel = mmr(fam, { limit: limit - newSel.length });
  return mmr([...famSel, ...newSel], { limit, fillShort: true }).map((c) => c.id);
}
