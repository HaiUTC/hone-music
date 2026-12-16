import { aiModels } from "@/infra/ai";
import { supabaseServer } from "@/infra/supabase/server";
import { isPremium } from "@/use-cases/is-premium";
import { buildMixes, type Mix } from "@/use-cases/recommend/daily-mix";
import { DISCOVER_KIND, RADAR_KIND, type MixKind } from "@/use-cases/recommend/mix-kind";
import { describeArtists } from "@/use-cases/recommend/release-radar";
import { releaseRadarFor } from "@/use-cases/recommend/release-radar-query";

/** Release Radar dưới dạng Mix (cùng hình dạng để trang / nút "Save as playlist" dùng chung). */
async function radarMix(sb: Awaited<ReturnType<typeof supabaseServer>>, userId: string): Promise<Mix> {
  const r = await releaseRadarFor(sb, userId);
  return {
    kind: RADAR_KIND, title: "Release Radar", mood: null, tracks: r.tracks, artists: r.artists,
    description: r.source === "followed" ? `New releases from ${describeArtists(r.artists)}.` : "The newest songs on Rhythm. Follow artists to see their new releases here.",
  };
}

/** Mọi thứ trong "Made for you" của người đang đăng nhập. `premium` false → không tính Daily Mix / Discover (Free chỉ thấy thẻ khoá). Chưa đăng nhập → null. */
export async function getMadeForYou(): Promise<{ premium: boolean; mixes: Mix[]; radar: Mix } | null> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const premium = await isPremium(sb);
  const [radar, mixes] = await Promise.all([radarMix(sb, user.id), premium ? buildMixes(sb, user.id, { model: aiModels().embed }) : Promise.resolve([] as Mix[])]);
  return { premium, mixes, radar };
}

/** Một mix theo loại. Daily Mix / Discover mà chưa Premium → `{ premium: false, mix: null }` (server không tính gì). Mix không còn đủ bài → mix: null. */
export async function getMix(kind: MixKind): Promise<{ signedIn: boolean; premium: boolean; mix: Mix | null }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { signedIn: false, premium: false, mix: null };
  if (kind.type === "radar") return { signedIn: true, premium: await isPremium(sb), mix: await radarMix(sb, user.id) };
  if (!(await isPremium(sb))) return { signedIn: true, premium: false, mix: null };
  const mixes = await buildMixes(sb, user.id, { model: aiModels().embed });
  const want = kind.type === "discover" ? DISCOVER_KIND : `daily-mix-${kind.index + 1}`;
  return { signedIn: true, premium: true, mix: mixes.find((m) => m.kind === want) ?? null };
}
