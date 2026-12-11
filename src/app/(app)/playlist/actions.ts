"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/infra/supabase/server";
import { deleteObject } from "@/infra/r2";
import { isCoverKey } from "@/use-cases/cover-upload";
import { isInviteCode } from "@/use-cases/get-invite";
import { collabErrorMessage } from "@/use-cases/playlist-collab";
import { parsePlaylistInput, type PlaylistInput } from "@/use-cases/playlist-input";

/** Tạo playlist "My Playlist #n" (private) rồi mở trang của nó. */
export async function createPlaylist() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/?auth=login");
  const { count } = await sb.from("playlists").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
  const { data, error } = await sb.from("playlists").insert({ owner_id: user.id, name: `My Playlist #${(count ?? 0) + 1}` }).select("id").single();
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout"); // sidebar hiện playlist mới
  redirect(`/playlist/${data.id}`);
}

type Result = { error?: string };

/** Sửa tên / mô tả / ảnh bìa / public — mọi thành viên của playlist (RLS chặn người ngoài → 0 dòng). */
export async function updatePlaylist(id: string, input: PlaylistInput): Promise<Result> {
  const parsed = parsePlaylistInput(input);
  if ("error" in parsed) return { error: parsed.error };
  if (input.coverKey && !isCoverKey(id, input.coverKey)) return { error: "Invalid cover image" };

  const sb = await supabaseServer();
  const { data: before } = await sb.from("playlists").select("cover_key").eq("id", id).maybeSingle();
  const changes = input.coverKey === undefined ? parsed.value : { ...parsed.value, cover_key: input.coverKey };
  const { data, error } = await sb.from("playlists").update(changes).eq("id", id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can't edit this playlist" };

  // ảnh cũ không còn dùng → xoá khỏi R2
  const old = before?.cover_key as string | null | undefined;
  if (old && input.coverKey !== undefined && old !== input.coverKey && isCoverKey(id, old)) await deleteObject(old);
  revalidatePath("/", "layout");
  return {};
}

/** "Xoá": còn thành viên khác → chỉ rời; thành viên cuối → xoá vĩnh viễn (hàm leave_playlist trong DB). */
export async function deletePlaylist(id: string): Promise<Result> {
  const sb = await supabaseServer();
  const { data: before } = await sb.from("playlists").select("cover_key").eq("id", id).maybeSingle();
  const { data, error } = await sb.rpc("leave_playlist", { pid: id });
  if (error) return { error: error.message };
  // xoá vĩnh viễn → ảnh bìa người dùng đã upload cũng bỏ khỏi R2
  const cover = before?.cover_key as string | null | undefined;
  if (data === "deleted" && cover && isCoverKey(id, cover)) await deleteObject(cover);
  revalidatePath("/", "layout");
  redirect("/");
}

/** Thêm bài vào playlist (thành viên nào cũng được — RLS). Bài đã có thì coi như xong. */
export async function addTrack(playlistId: string, trackId: string): Promise<Result> {
  const { error } = await (await supabaseServer()).from("playlist_tracks").insert({ playlist_id: playlistId, track_id: trackId });
  if (error && error.code !== "23505") return { error: "Couldn't add this song" };
  revalidatePath(`/playlist/${playlistId}`);
  return {};
}

export async function removeTrack(playlistId: string, trackId: string): Promise<Result> {
  const { data, error } = await (await supabaseServer()).from("playlist_tracks").delete().eq("playlist_id", playlistId).eq("track_id", trackId).select("track_id");
  if (error || !data?.length) return { error: "Couldn't remove this song" };
  revalidatePath(`/playlist/${playlistId}`);
  return {};
}

/** Tham gia playlist bằng mã mời rồi mở playlist. */
export async function joinPlaylist(code: string) {
  if (!isInviteCode(code)) throw new Error("Invalid invite");
  const { data, error } = await (await supabaseServer()).rpc("join_playlist", { invite: code });
  if (error) throw new Error("This invite link isn't valid");
  revalidatePath("/", "layout");
  redirect(`/playlist/${data}`);
}

/** Chủ gỡ một cộng tác viên (RPC kiểm người gọi đúng là chủ; chủ không tự gỡ mình). */
export async function removeCollaborator(playlistId: string, userId: string): Promise<Result> {
  if (!isInviteCode(playlistId) || !isInviteCode(userId)) return { error: "Invalid request" };
  const { error } = await (await supabaseServer()).rpc("remove_playlist_member", { pid: playlistId, uid: userId });
  if (error) return { error: collabErrorMessage(error.message) };
  revalidatePath(`/playlist/${playlistId}`);
  return {};
}

/** Chủ đặt lại link mời: link cũ chết ngay, trả mã mới để UI copy luôn. */
export async function resetInviteLink(playlistId: string): Promise<Result & { code?: string }> {
  if (!isInviteCode(playlistId)) return { error: "Invalid request" };
  const { data, error } = await (await supabaseServer()).rpc("reset_playlist_invite", { pid: playlistId });
  if (error || typeof data !== "string") return { error: collabErrorMessage(error?.message) };
  revalidatePath(`/playlist/${playlistId}`);
  return { code: data };
}

/** Lưu playlist công khai của người khác vào Your Library (chỉ nghe — không thành thành viên). Đã lưu rồi thì coi như xong. RLS chặn playlist private / của mình. */
export async function savePlaylist(id: string): Promise<Result> {
  if (!isInviteCode(id)) return { error: "Invalid request" };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Log in to save playlists" };
  const { error } = await sb.from("saved_playlists").insert({ user_id: user.id, playlist_id: id });
  if (error && error.code !== "23505") return { error: "You can't save this playlist" };
  revalidatePath("/", "layout");
  return {};
}

/** Bỏ lưu playlist (không có thì coi như xong). */
export async function unsavePlaylist(id: string): Promise<Result> {
  if (!isInviteCode(id)) return { error: "Invalid request" };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Log in first" };
  const { error } = await sb.from("saved_playlists").delete().eq("user_id", user.id).eq("playlist_id", id);
  if (error) return { error: "Couldn't remove the playlist" };
  revalidatePath("/", "layout");
  return {};
}
