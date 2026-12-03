"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/infra/supabase/server";
import { applyTrackSaves, createPlaylistFromTrack as createFromTrack, type SaveChange } from "@/use-cases/save-track";

async function me() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  return { sb, userId: user?.id };
}

/** Popover "Add to playlist" → Done. */
export async function saveTrack(trackId: string, change: SaveChange): Promise<{ error?: string }> {
  const { sb, userId } = await me();
  if (!userId) return { error: "Not signed in" };
  const res = await applyTrackSaves(sb, userId, trackId, change);
  if (res.error) return { error: res.error };
  if (change.liked !== undefined) revalidatePath("/liked");
  res.touched.forEach((id) => revalidatePath(`/playlist/${id}`));
  return {};
}

/** "New playlist" trong popover: tên + ảnh bìa lấy từ bài hát. */
export async function createPlaylistFromTrack(trackId: string): Promise<{ error: string } | { id: string; name: string }> {
  const { sb, userId } = await me();
  if (!userId) return { error: "Not signed in" };
  const res = await createFromTrack(sb, userId, trackId);
  if (!("error" in res)) revalidatePath("/", "layout"); // sidebar hiện playlist mới
  return res;
}
