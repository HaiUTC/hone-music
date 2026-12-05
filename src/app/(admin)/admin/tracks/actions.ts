"use server";

import { revalidatePath } from "next/cache";
import { copyObject, deleteObject, premiumConfigured } from "@/infra/r2";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { requireAdmin } from "@/use-cases/require-admin";
import { scheduleIndexTrack } from "@/use-cases/schedule-index";
import { parseAccess, planAccessChange, type TrackAccess } from "@/use-cases/track-key-access";
import { ownTrackKeys, parseTrackInput, type TrackInput } from "@/use-cases/track-upload";

type Result = { error?: string };
const refresh = () => revalidatePath("/", "layout"); // bài hiện ở trang nghệ sĩ / search / playlist

/** Tạo bài với id do client sinh sẵn (file nhạc + ảnh upload vào `tracks/<id>/` — nhạc Premium vào `premium/tracks/<id>/` — trước khi lưu). Nhạc admin: source manual, luôn public. */
export async function createTrack(id: string, input: TrackInput): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(id)) return { error: "Invalid request" };
  const parsed = parseTrackInput(id, input, true);
  if ("error" in parsed) return parsed;
  const { error } = await admin.sb.from("tracks").insert({ id, ...parsed.value, source: "manual", is_public: true });
  if (error) return { error: error.code === "23503" ? "That artist no longer exists" : "Couldn't add the song" };
  scheduleIndexTrack(id); // AI: mood + embedding ở nền, lỗi chỉ log
  refresh();
  return {};
}

/** Sửa bài. Thay file nhạc / ảnh → xoá file cũ trên R2 (chỉ file nằm đúng `tracks/<id>/` hoặc `premium/tracks/<id>/`). Không đổi access của file đã lưu ở đây: dùng setTrackAccess. */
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
  scheduleIndexTrack(id); // AI: mood + embedding ở nền (nội dung không đổi → tự bỏ qua), lỗi chỉ log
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

/** Đổi access của MỘT bài (không revalidate; người gọi tự làm). */
async function changeAccess(sb: NonNullable<Awaited<ReturnType<typeof requireAdmin>>>["sb"], id: string, access: TrackAccess): Promise<Result> {
  const { data: t } = await sb.from("tracks").select("audio_key, access").eq("id", id).eq("source", "manual").maybeSingle();
  if (!t) return { error: "Song not found" };
  const plan = planAccessChange(id, t.audio_key, t.access, access);
  if ("error" in plan) return plan;
  if ("noop" in plan) return {};
  if (!premiumConfigured()) return { error: "Premium storage isn't set up yet" }; // đổi theo hướng nào cũng đụng bucket private
  // thứ tự: copy → đổi DB → xoá file cũ. Lỗi giữa chừng không bao giờ làm mất file nhạc.
  try { await copyObject(plan.fromKey, plan.toKey); } catch { return { error: "Couldn't copy the audio file" }; }
  const { data, error } = await sb.from("tracks").update({ audio_key: plan.toKey, access }).eq("id", id).eq("audio_key", plan.fromKey).select("id");
  if (error || !data?.length) { await deleteObject(plan.toKey); return { error: "Couldn't change access" }; }
  await deleteObject(plan.fromKey);
  return {};
}

/** Đổi bài Free ↔ Premium: chuyển file nhạc sang bucket / thư mục tương ứng (bài là link ngoài thì không đổi được). */
export async function setTrackAccess(id: string, access: TrackAccess): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(id) || !parseAccess(access)) return { error: "Invalid request" };
  const r = await changeAccess(admin.sb, id, access);
  refresh();
  return r;
}

/** Đổi access nhiều bài (tối đa 50), lần lượt từng bài; báo số bài đã đổi + lỗi đầu tiên (nếu có). */
export async function setTracksAccess(ids: string[], access: TrackAccess): Promise<Result & { done: number }> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only", done: 0 };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50 || !ids.every((x) => typeof x === "string" && isUuid(x)) || !parseAccess(access)) return { error: "Invalid request", done: 0 };
  let done = 0;
  let error: string | undefined;
  for (const id of new Set(ids)) {
    const r = await changeAccess(admin.sb, id, access);
    if (r.error) { error ??= r.error; continue; }
    done++;
  }
  refresh();
  return { done, error };
}
