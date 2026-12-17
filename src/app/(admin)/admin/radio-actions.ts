"use server";

import { revalidatePath } from "next/cache";
import { mediaUrl } from "@/infra/media";
import type { ArtistRegion } from "@/use-cases/artist-input";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { isRadioColor, type RadioColor } from "@/use-cases/radios";
import { requireAdmin } from "@/use-cases/require-admin";

type Result = { error?: string };

export type RadioChoice = { id: string; name: string; region: ArtistRegion; image: string | null; /** null = chưa bật radio */ color: RadioColor | null };

/** Nghệ sĩ đã có bài (chọn làm gốc cho radio), kèm radio đã bật. */
export async function getRadioChoices(): Promise<Result & { artists?: RadioChoice[] }> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  const [artists, radios] = await Promise.all([
    admin.sb.from("artists").select("id,name,region,image_key,tracks(count)").order("name"),
    admin.sb.from("radios").select("artist_id,color"),
  ]);
  if (artists.error || radios.error) return { error: "Couldn't load the artists" };
  const colors = new Map((radios.data ?? []).map((r) => [r.artist_id as string, r.color as RadioColor]));
  return {
    artists: (artists.data ?? []).filter((a) => ((a.tracks as { count: number }[])[0]?.count ?? 0) > 0)
      .map((a) => ({ id: a.id, name: a.name, region: a.region as ArtistRegion, image: mediaUrl(a.image_key), color: colors.get(a.id) ?? null })),
  };
}

/** Bật radio của một nghệ sĩ (hoặc đổi màu bìa nếu đã bật). */
export async function saveRadio(artistId: string, color: RadioColor): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(artistId) || !isRadioColor(color)) return { error: "Invalid request" };
  const { error } = await admin.sb.from("radios").upsert({ artist_id: artistId, color }, { onConflict: "artist_id" });
  if (error) return { error: "Couldn't save the radio" };
  revalidatePath("/", "layout");
  return {};
}

export async function removeRadio(artistId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(artistId)) return { error: "Invalid request" };
  const { error } = await admin.sb.from("radios").delete().eq("artist_id", artistId);
  if (error) return { error: "Couldn't remove the radio" };
  revalidatePath("/", "layout");
  return {};
}
