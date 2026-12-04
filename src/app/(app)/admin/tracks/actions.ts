"use server";

import { revalidatePath } from "next/cache";
import { deleteObject } from "@/infra/r2";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { requireAdmin } from "@/use-cases/require-admin";
import { ownTrackKeys, parseTrackInput, type TrackInput } from "@/use-cases/track-upload";

type Result = { error?: string };
const refresh = () => revalidatePath("/", "layout"); // bài hiện ở trang nghệ sĩ / search / playlist

/** Tạo bài với id do client sinh sẵn (file nhạc + ảnh upload vào `tracks/<id>/` trước khi lưu). Nhạc admin: source manual, luôn public. */
export async function createTrack(id: string, input: TrackInput): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(id)) return { error: "Invalid request" };
  const parsed = parseTrackInput(id, input, true);
  if ("error" in parsed) return parsed;
  const { error } = await admin.sb.from("tracks").insert({ id, ...parsed.value, source: "manual", is_public: true });
  if (error) return { error: error.code === "23503" ? "That artist no longer exists" : "Couldn't add the song" };
  refresh();
  return {};
}

/** Sửa bài. Thay file nhạc / ảnh → xoá file cũ trên R2 (chỉ file nằm đúng `tracks/<id>/`). */
export async function updateTrack(id: string, input: TrackInput): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(id)) return { error: "Invalid request" };
  const parsed = parseTrackInput(id, input, false);
  if ("error" in parsed) return parsed;
  const { data: before } = await admin.sb.from("tracks").select("audio_key, cover_key").eq("id", id).eq("source", "manual").maybeSingle();
  if (!before) return { error: "Song not found" };
  const { data, error } = await admin.sb.from("tracks").update(parsed.value).eq("id", id).select("id");
  if (error || !data?.length) return { error: error?.code === "23503" ? "That artist no longer exists" : "Couldn't save the song" };
  const replaced = [parsed.value.audio_key !== undefined && parsed.value.audio_key !== before.audio_key ? before.audio_key : null,
    parsed.value.cover_key !== undefined && parsed.value.cover_key !== before.cover_key ? before.cover_key : null];
  await Promise.all(ownTrackKeys(id, replaced).map(deleteObject));
  refresh();
  return {};
}

/** Xoá bài: DB tự gỡ khỏi playlist + likes; xoá luôn file trên R2. */
export async function deleteTrack(id: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(id)) return { error: "Invalid request" };
  const { data: before } = await admin.sb.from("tracks").select("audio_key, cover_key").eq("id", id).eq("source", "manual").maybeSingle();
  if (!before) return { error: "Song not found" };
  const { data, error } = await admin.sb.from("tracks").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't delete the song" };
  await Promise.all(ownTrackKeys(id, [before.audio_key, before.cover_key]).map(deleteObject));
  refresh();
  return {};
}
