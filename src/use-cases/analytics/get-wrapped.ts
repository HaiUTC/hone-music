import type { SupabaseClient } from "@supabase/supabase-js";
import { enoughForWrapped, trimWrapped, type WrappedData } from "./wrapped-format";
import { WRAPPED_LABELS, wrappedRange, type WrappedKind } from "./wrapped-period";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const rec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** JSON của `user_wrapped` → WrappedData, hoặc null nếu sai dạng (không bao giờ hiện số liệu hỏng). Chuỗi hiển thị bị cắt độ dài. */
export function parseWrapped(raw: unknown): WrappedData | null {
  if (!rec(raw)) return null;
  const { minutes, plays, tracks, artists, topTracks, topArtists, hoursUtc, busiestDay, topMood } = raw;
  if (![minutes, plays, tracks, artists].every(isNum)) return null;
  if (!Array.isArray(topTracks) || !Array.isArray(topArtists) || !Array.isArray(hoursUtc) || hoursUtc.length !== 24 || !hoursUtc.every(isNum)) return null;
  const tt = topTracks.map((t) => (rec(t) && isStr(t.id) && isStr(t.title) && isNum(t.plays) ? { id: t.id, title: t.title.slice(0, 200), plays: t.plays } : null));
  const ta = topArtists.map((a) => (rec(a) && isStr(a.id) && isStr(a.name) && isNum(a.plays) ? { id: a.id, name: a.name.slice(0, 200), plays: a.plays } : null));
  if (tt.includes(null) || ta.includes(null)) return null;
  return {
    minutes: minutes as number, plays: plays as number, tracks: tracks as number, artists: artists as number,
    topTracks: tt as WrappedData["topTracks"], topArtists: ta as WrappedData["topArtists"], hoursUtc: hoursUtc as number[],
    busiestDay: isStr(busiestDay) && /^\d{4}-\d{2}-\d{2}$/.test(busiestDay) ? busiestDay : null,
    topMood: isStr(topMood) && topMood ? topMood.slice(0, 30) : null,
  };
}

export type WrappedResult =
  | { ok: true; kind: WrappedKind; label: string; premium: boolean; enough: boolean; data: WrappedData }
  | { ok: false; kind: WrappedKind; label: string };

/**
 * Wrapped của CHÍNH người đang đăng nhập (RPC không nhận user id). Free chỉ nhận bản rút gọn: dữ liệu Premium bị cắt Ở ĐÂY (server),
 * không chỉ ẩn ở giao diện. Lỗi (chưa chạy migration, DB lỗi, dữ liệu sai dạng) → ok:false; không bao giờ làm hỏng trang hồ sơ.
 */
export async function getWrapped(sb: SupabaseClient, kind: WrappedKind, premium: boolean, now: Date = new Date()): Promise<WrappedResult> {
  const label = WRAPPED_LABELS[kind];
  try {
    const { from, to } = wrappedRange(kind, now);
    const { data, error } = await sb.rpc("user_wrapped", { p_from: from, p_to: to });
    if (error) throw new Error(error.message);
    const parsed = parseWrapped(data);
    if (!parsed) throw new Error("unexpected shape");
    return { ok: true, kind, label, premium, enough: enoughForWrapped(parsed.plays), data: trimWrapped(parsed, premium) };
  } catch (e) {
    console.error("[getWrapped]", e instanceof Error ? e.message : e);
    return { ok: false, kind, label };
  }
}
