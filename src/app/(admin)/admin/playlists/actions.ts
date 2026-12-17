"use server";

import { revalidatePath } from "next/cache";
import { mediaUrl } from "@/infra/media";
import { adminErrorMessage } from "@/use-cases/analytics/admin-tools";
import type { ArtistRegion } from "@/use-cases/artist-input";
import { chartSlug, findKind, isChartColor, type ChartColor, type ChartPeriod, type ChartRegion } from "@/use-cases/charts";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { isRadioColor, type RadioColor } from "@/use-cases/radios";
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

/** Bật một bảng xếp hạng (hoặc đổi màu bìa nếu đã bật). */
export async function saveChart(period: ChartPeriod, region: ChartRegion, color: ChartColor): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!findKind(chartSlug({ period, region })) || !isChartColor(color)) return { error: "Invalid request" };
  const { error } = await admin.sb.from("charts").upsert({ period, region, color }, { onConflict: "period,region" });
  if (error) return { error: "Couldn't save the chart" };
  revalidatePath("/", "layout");
  return {};
}

export async function removeChart(period: ChartPeriod, region: ChartRegion): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!findKind(chartSlug({ period, region }))) return { error: "Invalid request" };
  const { error } = await admin.sb.from("charts").delete().eq("period", period).eq("region", region);
  if (error) return { error: "Couldn't remove the chart" };
  revalidatePath("/", "layout");
  return {};
}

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

export type PlaylistMember = { id: string; name: string; isOwner: boolean; joinedAt: string };

/** Danh sách thành viên của một playlist (cho hộp Manage), chủ trước rồi theo ngày vào. */
export async function listPlaylistMembers(pid: string): Promise<Result & { members?: PlaylistMember[] }> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(pid)) return { error: "Invalid request" };
  const [pl, mem] = await Promise.all([
    admin.sb.from("playlists").select("owner_id").eq("id", pid).maybeSingle(),
    admin.sb.from("playlist_members").select("user_id,joined_at").eq("playlist_id", pid),
  ]);
  if (pl.error || mem.error) return { error: "Couldn't load the members" };
  if (!pl.data) return { error: adminErrorMessage("playlist_not_found") };
  const ids = (mem.data ?? []).map((m) => m.user_id as string);
  const names = new Map<string, string>();
  if (ids.length) {
    const p = await admin.sb.from("profiles").select("id,display_name").in("id", ids);
    if (p.error) return { error: "Couldn't load the members" };
    for (const x of p.data ?? []) names.set(x.id as string, x.display_name as string);
  }
  const members = (mem.data ?? []).map((m) => ({ id: m.user_id as string, name: names.get(m.user_id as string) ?? "(deleted user)", isOwner: m.user_id === pl.data!.owner_id, joinedAt: m.joined_at as string }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.joinedAt.localeCompare(b.joinedAt));
  return { members };
}

/** Gỡ một thành viên khỏi playlist (chủ bị gỡ → quyền chủ sang người vào sớm nhất; còn 1 người thì DB từ chối). */
export async function removePlaylistMember(pid: string, uid: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(pid) || !isUuid(uid)) return { error: "Invalid request" };
  const { error } = await admin.sb.rpc("admin_remove_playlist_member", { pid, uid });
  if (error) return { error: adminErrorMessage(error.message) };
  revalidatePath("/admin/playlists");
  return {};
}

/** Đặt lại link mời playlist: link cũ chết ngay, mã mới do chủ / thành viên tự xem (admin không thấy mã). */
export async function resetPlaylistInvite(pid: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(pid)) return { error: "Invalid request" };
  const { error } = await admin.sb.rpc("admin_reset_playlist_invite", { pid });
  if (error) return { error: adminErrorMessage(error.message) };
  return {};
}
