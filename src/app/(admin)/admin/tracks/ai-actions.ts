"use server";

import { aiConfigured } from "@/infra/ai";
import { supabaseAdmin } from "@/infra/supabase/server";
import { MOOD_VOCAB } from "@/use-cases/ai-constants";
import { normGenres, normLanguage, normMoods } from "@/use-cases/ai-tags-validate";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { indexTrack } from "@/use-cases/index-track-ai";
import { requireAdmin } from "@/use-cases/require-admin";

/** Thẻ AI của một bài (cho form admin). source 'admin' = đã sửa tay → lập chỉ mục lại không ghi đè. */
export type TrackAiInfo = {
  aiReady: boolean;
  tags: { moods: string[]; energy: number | null; valence: number | null; genres: string[]; language: string | null; summary: string; themes: string[]; source: "llm" | "admin" } | null;
  embeddedModel: string | null;
  chunks: number;
};
export type TagInput = { moods: string[]; energy: number; valence: number; genres: string; language: string };
type Result = { error?: string };

export async function getTrackAiInfo(trackId: string): Promise<TrackAiInfo | { error: string }> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(trackId)) return { error: "Invalid request" };
  const { sb } = admin;
  const [{ data: tags }, { data: emb }, { count }] = await Promise.all([
    sb.from("track_ai_tags").select("moods,energy,valence,genres,language,summary,themes,source").eq("track_id", trackId).maybeSingle(),
    sb.from("track_embeddings").select("model").eq("track_id", trackId).maybeSingle(),
    sb.from("lyric_chunks").select("idx", { count: "exact", head: true }).eq("track_id", trackId),
  ]);
  return {
    aiReady: aiConfigured(),
    tags: tags ? { ...tags, summary: tags.summary ?? "" } : null,
    embeddedModel: (emb?.model as string | undefined) ?? null,
    chunks: count ?? 0,
  };
}

/** Admin sửa tay mood / energy / valence / genre / language → source 'admin' (lập chỉ mục lại không ghi đè). Mọi giá trị đi qua cùng bộ ép từ vựng như kết quả LLM. */
export async function saveTrackAiTags(trackId: string, input: TagInput): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(trackId)) return { error: "Invalid request" };
  const moods = normMoods(input?.moods);
  if (!moods.length) return { error: `Pick 1–3 moods (${MOOD_VOCAB.join(", ")})` };
  const unit = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);
  const lang = typeof input?.language === "string" ? input.language.trim() : "";
  const language = lang ? normLanguage(lang) : null;
  if (lang && !language) return { error: "Language must be a code like vi or en" };
  const fields = { moods, energy: unit(input.energy), valence: unit(input.valence), genres: normGenres(input.genres), language, source: "admin" as const, tagged_at: new Date().toISOString() };

  const sb = supabaseAdmin();
  const { data: track } = await sb.from("tracks").select("id").eq("id", trackId).maybeSingle();
  if (!track) return { error: "Song not found" };
  const { data: existing } = await sb.from("track_ai_tags").select("track_id").eq("track_id", trackId).maybeSingle();
  const { error } = existing
    ? await sb.from("track_ai_tags").update(fields).eq("track_id", trackId)
    : await sb.from("track_ai_tags").insert({ track_id: trackId, summary: "", themes: [], model: null, ...fields });
  return error ? { error: "Couldn't save the tags" } : {};
}

/** Bấm Re-index: lập chỉ mục lại ngay (force) trong request này. */
export async function reindexTrackAi(trackId: string): Promise<Result & { tagged?: boolean; chunks?: number }> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(trackId)) return { error: "Invalid request" };
  if (!aiConfigured()) return { error: "AI is not configured (set the AI_* variables)" };
  const r = await indexTrack(supabaseAdmin(), trackId, { force: true });
  if (!r.ok) return { error: r.reason === "not_found" ? "Song not found" : `Couldn't index this song (${r.reason})` };
  return { tagged: r.tagged, chunks: r.chunks };
}
