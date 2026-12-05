/** Định dạng + cắt gói cho Wrapped. Thuần logic. */

export const WRAPPED_MIN_PLAYS = 5;
export const enoughForWrapped = (plays: number) => plays >= WRAPPED_MIN_PLAYS;

/** 45_000 → "<1m"; 2_700_000 → "45m"; 45_000_000 → "12h 30m"; tròn giờ → "2h". */
export function formatListening(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0m";
  const min = Math.round(ms / 60_000);
  if (min < 1) return "<1m";
  const h = Math.floor(min / 60), m = min % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export type DayPart = "Morning" | "Afternoon" | "Evening" | "Night";
/** Giờ (0–23): sáng 5–11, chiều 12–17, tối 18–21, khuya 22–4. */
export const dayPartOfHour = (h: number): DayPart => (h >= 5 && h < 12 ? "Morning" : h >= 12 && h < 18 ? "Afternoon" : h >= 18 && h < 22 ? "Evening" : "Night");
const ORDER: DayPart[] = ["Morning", "Afternoon", "Evening", "Night"];

/**
 * `hoursUtc[0..23]` = số lượt nghe theo giờ UTC. `offsetMinutes` = chênh lệch giờ máy so với UTC (Việt Nam +420; từ `-new Date().getTimezoneOffset()`).
 * Trả khung giờ nghe nhiều nhất; hoà → theo thứ tự Morning, Afternoon, Evening, Night (ổn định). Không có lượt nào → null.
 */
export function topDayPart(hoursUtc: readonly number[], offsetMinutes: number): DayPart | null {
  if (hoursUtc.length !== 24) return null;
  const shift = Math.round(offsetMinutes / 60);
  const sums: Record<DayPart, number> = { Morning: 0, Afternoon: 0, Evening: 0, Night: 0 };
  hoursUtc.forEach((n, h) => { if (Number.isFinite(n) && n > 0) sums[dayPartOfHour((((h + shift) % 24) + 24) % 24)] += n; });
  let best: DayPart | null = null;
  for (const p of ORDER) if (sums[p] > 0 && (best === null || sums[p] > sums[best])) best = p;
  return best;
}

export type WrappedData = {
  minutes: number; plays: number; tracks: number; artists: number;
  topTracks: { id: string; title: string; plays: number }[];
  topArtists: { id: string; name: string; plays: number }[];
  hoursUtc: number[]; busiestDay: string | null; topMood: string | null;
};

/** Free: tổng + top 1; Premium: đủ bộ (top 5 + khung giờ, ngày nhiều nhất, mood). SERVER cắt — dữ liệu Premium không bao giờ tới trình duyệt của người Free. */
export function trimWrapped(w: WrappedData, premium: boolean): WrappedData {
  if (premium) return { ...w, topTracks: w.topTracks.slice(0, 5), topArtists: w.topArtists.slice(0, 5) };
  return { ...w, topTracks: w.topTracks.slice(0, 1), topArtists: w.topArtists.slice(0, 1), hoursUtc: [], busiestDay: null, topMood: null };
}
