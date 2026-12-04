"use server";

import { revalidatePath } from "next/cache";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { requireAdmin } from "@/use-cases/require-admin";

type Result = { error?: string };

/** Bật / tắt "featured" (hiện ở Home). Chỉ playlist public mới featured được (DB cũng chặn bằng check + trigger). */
export async function setFeatured(id: string, featured: boolean): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(id) || typeof featured !== "boolean") return { error: "Invalid request" };
  const { data: pl } = await admin.sb.from("playlists").select("is_public").eq("id", id).maybeSingle();
  if (!pl) return { error: "Playlist not found" };
  if (featured && !pl.is_public) return { error: "Only public playlists can be featured" };
  const { data, error } = await admin.sb.from("playlists").update({ is_featured: featured }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't update the playlist" };
  revalidatePath("/", "layout"); // Home + trang nghệ sĩ + sidebar
  return {};
}
