"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/infra/supabase/server";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";

type Result = { error?: string };

/** Theo dõi nghệ sĩ → hiện trong Your Library. Đã theo dõi rồi thì coi như xong. */
export async function followArtist(id: string): Promise<Result> {
  if (!isUuid(id)) return { error: "Invalid request" };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Log in to follow artists" };
  const { error } = await sb.from("artist_follows").insert({ user_id: user.id, artist_id: id });
  if (error && error.code !== "23505") return { error: error.code === "23503" ? "This artist no longer exists" : "Couldn't follow this artist" };
  revalidatePath("/", "layout");
  return {};
}

/** Bỏ theo dõi (chưa theo dõi thì coi như xong). */
export async function unfollowArtist(id: string): Promise<Result> {
  if (!isUuid(id)) return { error: "Invalid request" };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Log in first" };
  const { error } = await sb.from("artist_follows").delete().eq("user_id", user.id).eq("artist_id", id);
  if (error) return { error: "Couldn't unfollow this artist" };
  revalidatePath("/", "layout");
  return {};
}
