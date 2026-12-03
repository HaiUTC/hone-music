"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/infra/supabase/server";

/** Thích / bỏ thích một bài (RLS: chỉ ghi được dòng của chính mình). */
export async function setLike(trackId: string, liked: boolean): Promise<{ error?: string }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Not signed in" };
  const { error } = liked
    ? await sb.from("likes").upsert({ user_id: user.id, track_id: trackId }, { onConflict: "user_id,track_id", ignoreDuplicates: true })
    : await sb.from("likes").delete().eq("user_id", user.id).eq("track_id", trackId);
  if (error) return { error: "Couldn't update your liked songs" };
  revalidatePath("/liked");
  return {};
}
