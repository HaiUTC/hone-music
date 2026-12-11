/** MMR (Maximal Marginal Relevance): chọn dãy bài vừa liên quan vừa đa dạng, có trần số bài / nghệ sĩ. Thuần logic. */
import { cosine } from "./mix-vector";

export type MmrCandidate = {
  id: string;
  artistId?: string | null;
  /** Độ liên quan với đích (vd. similarity từ `match_tracks`), lớn = hợp hơn. */
  score: number;
  /** Embedding của bài (có thì dùng đo độ trùng lặp với bài đã chọn; thiếu thì coi như không trùng). */
  vec?: number[] | null;
};

export type MmrOptions = {
  limit: number;
  /** 1 = chỉ theo liên quan, 0 = chỉ theo đa dạng. */
  lambda?: number;
  /** Trần: trong bất kỳ `window` bài liền nhau, một nghệ sĩ có tối đa chừng này bài. */
  maxPerArtist?: number;
  window?: number;
  exclude?: Iterable<string>;
  /**
   * Hết ứng viên hợp lệ mà chưa đủ `limit` (catalog ít nghệ sĩ) → bù tiếp bằng các bài còn lại, bỏ trần nghệ sĩ cho phần bù (vẫn theo thứ tự liên quan / đa dạng).
   * Tắt (mặc định) = trần cứng, trả ít bài hơn. Bật cho hàng đợi / mix, nơi một danh sách ngắn tệ hơn việc lặp nghệ sĩ.
   */
  fillShort?: boolean;
};

export const MMR_DEFAULTS = { lambda: 0.7, maxPerArtist: 2, window: 10 } as const;

/**
 * Chọn tham lam tối đa `limit` bài: mỗi bước lấy bài tối đa hoá `λ·score − (1−λ)·(giống nhất với bài đã chọn)`.
 * - Bỏ `exclude`, id trùng (giữ lần đầu), `score` không hữu hạn.
 * - Trần nghệ sĩ là TRẦN CỨNG: catalog ít nghệ sĩ thì trả ÍT bài hơn `limit` (không vi phạm trần, không lặp, không lỗi). Muốn tắt: maxPerArtist = Infinity. Muốn đủ số bài: `fillShort`.
 * - Hoà điểm → bài đứng trước trong danh sách đầu vào (kết quả ổn định).
 */
export function mmr(cands: MmrCandidate[], opts: MmrOptions): MmrCandidate[] {
  const lambda = Math.min(1, Math.max(0, opts.lambda ?? MMR_DEFAULTS.lambda));
  const maxPer = opts.maxPerArtist ?? MMR_DEFAULTS.maxPerArtist;
  const window = Math.max(1, opts.window ?? MMR_DEFAULTS.window);
  const banned = new Set(opts.exclude ?? []);
  const seen = new Set<string>();
  const pool = cands.filter((c) => {
    if (banned.has(c.id) || seen.has(c.id) || !Number.isFinite(c.score)) return false;
    seen.add(c.id);
    return true;
  });
  const chosen: MmrCandidate[] = [];
  const limit = Math.max(0, Math.floor(opts.limit));
  while (chosen.length < limit && pool.length) {
    const recent = chosen.slice(-(window - 1));
    let best = -1, bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (c.artistId && recent.filter((r) => r.artistId === c.artistId).length >= maxPer) continue;
      const redundancy = c.vec ? chosen.reduce((m, s) => (s.vec ? Math.max(m, cosine(c.vec!, s.vec)) : m), 0) : 0;
      const val = lambda * c.score - (1 - lambda) * redundancy;
      if (val > bestVal) { bestVal = val; best = i; }
    }
    if (best < 0) break; // mọi ứng viên còn lại đều chạm trần nghệ sĩ
    chosen.push(pool.splice(best, 1)[0]);
  }
  // bù phần thiếu: bỏ trần nghệ sĩ, vẫn chọn tham lam theo liên quan − trùng lặp
  while (opts.fillShort && chosen.length < limit && pool.length) {
    let best = 0, bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      const redundancy = c.vec ? chosen.reduce((m, s) => (s.vec ? Math.max(m, cosine(c.vec!, s.vec)) : m), 0) : 0;
      const val = lambda * c.score - (1 - lambda) * redundancy;
      if (val > bestVal) { bestVal = val; best = i; }
    }
    chosen.push(pool.splice(best, 1)[0]);
  }
  return chosen;
}
