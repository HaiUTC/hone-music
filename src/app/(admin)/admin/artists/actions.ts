"use server";

import { revalidatePath } from "next/cache";
import { deleteObject } from "@/infra/r2";
import { supabaseAdmin } from "@/infra/supabase/server";
import { parseArtistInput, type ArtistInput } from "@/use-cases/artist-input";
import { ARTIST_IMAGE_FIELDS, hasDuplicateArtistImages, isArtistImageKey, parseArtistImages, staleArtistImages } from "@/use-cases/cover-upload";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { requireAdmin } from "@/use-cases/require-admin";
import { ownTrackKeys } from "@/use-cases/track-upload";

type Result = { error?: string };
const refresh = () => revalidatePath("/", "layout"); // nghệ sĩ hiện ở Home / Search / sidebar

/** Tạo nghệ sĩ với id do client sinh sẵn (để upload ảnh vào đúng thư mục `artists/<id>/` trước khi lưu). */
export async function createArtist(id: string, input: ArtistInput): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  const parsed = parseArtistInput(input);
  if ("error" in parsed) return parsed;
  if (!isUuid(id)) return { error: "Invalid request" };
  const images = parseArtistImages(id, input);
  if ("error" in images) return images;
  const { error } = await admin.sb.from("artists").insert({ id, ...parsed.value, ...images.value });
  if (error) return { error: "Couldn't create the artist" };
  refresh();
  return {};
}

export async function updateArtist(id: string, input: ArtistInput): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  const parsed = parseArtistInput(input);
  if ("error" in parsed) return parsed;
  if (!isUuid(id)) return { error: "Invalid request" };
  const images = parseArtistImages(id, input);
  if ("error" in images) return images;
  const { data: before } = await admin.sb.from("artists").select(ARTIST_IMAGE_FIELDS.map(([c]) => c).join(",")).eq("id", id).maybeSingle();
  const old = (before ?? {}) as Record<string, string | null>;
  if (hasDuplicateArtistImages(old, images.value)) return { error: "Invalid image" };
  const { data, error } = await admin.sb.from("artists").update({ ...parsed.value, ...images.value }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't save the artist" };
  // ảnh cũ không còn dùng → xoá khỏi R2
  await Promise.all(staleArtistImages(id, old, images.value).map(deleteObject));
  refresh();
  return {};
}

/** Xoá nghệ sĩ sẽ kéo theo những gì: số bài, số playlist đang chứa các bài đó, số lượt thích (đọc bằng service role vì RLS chỉ cho xem like của chính mình). */
export async function getArtistDeleteImpact(id: string): Promise<Result & { songs?: number; playlists?: number; likes?: number }> {
  if (!(await requireAdmin())) return { error: "Admins only" };
  if (!isUuid(id)) return { error: "Invalid request" };
  const { data, error } = await supabaseAdmin().from("tracks").select("id, playlist_tracks(playlist_id), likes(count)").eq("artist_id", id);
  if (error) return { error: "Couldn't check this artist's songs" };
  const rows = data as unknown as { playlist_tracks: { playlist_id: string }[]; likes: { count: number }[] }[];
  return {
    songs: rows.length,
    playlists: new Set(rows.flatMap((t) => t.playlist_tracks.map((p) => p.playlist_id))).size,
    likes: rows.reduce((n, t) => n + (t.likes[0]?.count ?? 0), 0),
  };
}

/**
 * Xoá nghệ sĩ. Còn bài thì chặn, trừ khi `withSongs`: khi đó xoá hết bài (DB tự gỡ khỏi playlist + likes) và file của bài trên R2
 * (chỉ file do hệ thống upload ở `tracks/<id>/…`), rồi xoá nghệ sĩ + ảnh.
 */
export async function deleteArtist(id: string, opts: { withSongs?: boolean } = {}): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(id)) return { error: "Invalid request" };
  const { data: tracks } = await admin.sb.from("tracks").select("id, audio_key, cover_key").eq("artist_id", id);
  if (tracks?.length) {
    if (!opts.withSongs) return { error: `Delete its ${tracks.length} song${tracks.length > 1 ? "s" : ""} first` };
    const { error } = await admin.sb.from("tracks").delete().eq("artist_id", id);
    if (error) return { error: "Couldn't delete the songs" };
    await Promise.all(tracks.flatMap((t) => ownTrackKeys(t.id, [t.audio_key, t.cover_key]).map(deleteObject)));
  }
  const { data: before } = await admin.sb.from("artists").select(ARTIST_IMAGE_FIELDS.map(([c]) => c).join(",")).eq("id", id).maybeSingle();
  const { data, error } = await admin.sb.from("artists").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't delete the artist" };
  const row = (before ?? {}) as Record<string, string | null>;
  await Promise.all(ARTIST_IMAGE_FIELDS.map(([c]) => row[c]).filter((k): k is string => !!k && isArtistImageKey(id, k)).map(deleteObject));
  refresh();
  return {};
}
