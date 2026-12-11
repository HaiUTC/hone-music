"use server";

import { revalidatePath } from "next/cache";
import { aiMusicDeps } from "@/infra/ai-music-deps";
import { deleteObject } from "@/infra/r2";
import { supabaseServer } from "@/infra/supabase/server";
import { supabaseService } from "@/infra/supabase/service";
import { refreshAiMusicJob, startAiMusicJob, type JobView } from "@/use-cases/ai-music/flow";
import { requirePremium } from "@/use-cases/require-premium";

export type GenerateResult = { jobId: string; label: string; error?: undefined } | { error: string; premium?: boolean; jobId?: undefined; label?: undefined };

/** Tạo một bài nhạc AI. Chỉ Premium; KHÔNG có hạn mức lượt (chỉ trần 2 job chạy cùng lúc). */
export async function generateMusic(raw: unknown): Promise<GenerateResult> {
  const g = await requirePremium();
  if (!g) return { error: "AI music is for Premium members.", premium: true };
  const r = await startAiMusicJob(aiMusicDeps(), g.user.id, raw);
  return r.ok ? { jobId: r.jobId, label: r.label } : { error: r.message };
}

/** Hỏi trạng thái một job của mình (client gọi mỗi vài giây); xong thì tải file về R2 + tạo bài ngay trong lần gọi này. Không cần còn Premium: bài đã trả tiền tạo thì cho lấy nốt. */
export async function refreshMusicJob(jobId: string): Promise<JobView | null> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || typeof jobId !== "string") return null;
  const view = await refreshAiMusicJob(aiMusicDeps(), jobId, user.id);
  if (view?.status === "done") revalidatePath("/ai-music");
  return view;
}

/** Bỏ một job đã hỏng khỏi danh sách (chỉ job của mình, chỉ khi đã failed). */
export async function dismissMusicJob(jobId: string): Promise<{ ok: boolean }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || typeof jobId !== "string") return { ok: false };
  const { error } = await supabaseService().from("suno_jobs").delete().eq("id", jobId).eq("user_id", user.id).eq("status", "failed");
  if (!error) revalidatePath("/ai-music");
  return { ok: !error };
}

/** Xoá bài AI của mình: dòng DB (kèm khỏi playlist / tim, do FK cascade) rồi file trên R2. Đọc + xoá bằng client của user nên RLS tự chặn bài của người khác. */
export async function deleteAiSong(trackId: string): Promise<{ ok: boolean; error?: string }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || typeof trackId !== "string") return { ok: false, error: "Please sign in." };
  const { data: t } = await sb.from("tracks").select("id,audio_key,cover_key").eq("id", trackId).eq("source", "suno").eq("owner_id", user.id).maybeSingle();
  if (!t) return { ok: false, error: "Song not found." };
  const { error } = await sb.from("tracks").delete().eq("id", trackId);
  if (error) return { ok: false, error: "Couldn't delete the song. Please try again." };
  await Promise.all([t.audio_key, t.cover_key].filter(Boolean).map((k) => deleteObject(k as string)));
  revalidatePath("/ai-music");
  return { ok: true };
}
