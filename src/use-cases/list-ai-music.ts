import { supabaseServer } from "@/infra/supabase/server";
import { failureMessage } from "@/use-cases/ai-music/flow";
import { JOB_TIMEOUT_MS } from "@/use-cases/ai-music/input";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";
import type { ListTrack } from "@/domain/types";

export type UiJob = { id: string; label: string; status: "pending" | "failed"; error?: string };

/** Trang AI Music: job đang chạy / vừa hỏng (24 giờ) + các bài AI của mình (mới nhất trước). RLS: chỉ thấy của mình. */
export async function listAiMusic(): Promise<{ jobs: UiJob[]; tracks: ListTrack[] }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { jobs: [], tracks: [] };
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [{ data: jobRows }, { data: trackRows }] = await Promise.all([
    sb.from("suno_jobs").select("id,prompt,status,error,params,created_at").eq("user_id", user.id).in("status", ["pending", "processing", "failed"]).gte("created_at", dayAgo).order("created_at", { ascending: false }),
    sb.from("tracks").select(`${TRACK_JOIN_COLUMNS},created_at`).eq("source", "suno").eq("owner_id", user.id).order("created_at", { ascending: false }),
  ]);
  const now = Date.now();
  const jobs = (jobRows ?? []).flatMap<UiJob>((j) => {
    const stuck = now - Date.parse(j.created_at as string) > JOB_TIMEOUT_MS;
    if (j.status === "failed") return [{ id: j.id as string, label: j.prompt as string, status: "failed" as const, error: failureMessage(j.error as string, (j.params as { input?: { mode?: string } } | null)?.input?.mode) }];
    return stuck ? [] : [{ id: j.id as string, label: j.prompt as string, status: "pending" as const }]; // chạy quá lâu: client không poll nữa (server sẽ đánh dấu hỏng khi được hỏi)
  });
  const rows = ((trackRows ?? []) as (TrackJoin & { created_at: string })[]).map((t) => ({ ...t, added_at: t.created_at }));
  return { jobs, tracks: await resolveTracks(sb, rows) };
}

export type CoverChoice = { id: string; title: string; artist: string };

/** Bài nhạc của app để chọn cover (xếp theo tên). */
export async function listCoverChoices(): Promise<CoverChoice[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("tracks").select("id,title,artists(name)").eq("source", "manual").order("title").limit(1000);
  return (data ?? []).map((t) => {
    const a = Array.isArray(t.artists) ? t.artists[0] : t.artists;
    return { id: t.id as string, title: t.title as string, artist: (a as { name?: string } | null)?.name ?? "" };
  });
}
