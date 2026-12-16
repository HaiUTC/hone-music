/**
 * Blend (Premium): A mời B → B nhận → server đọc gu CẢ HAI → playlist chung (bài cả hai cùng thích lên đầu, rồi xen kẽ) + % hợp gu.
 * Mọi hàm nhận `sb` = client SERVICE ROLE: gu của người kia không đọc được bằng client của user (RLS). CHỈ gọi sau khi server đã xác thực người gọi
 * và kiểm Premium, và `userId` / `inviterId` luôn lấy từ phiên đăng nhập, không bao giờ từ input của client.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { BLEND, BLEND_MESSAGES, blendDescription, blendName, checkAccept, inviteExpiry, type BlendFail, type BlendRow } from "./blend-rules";
import { blendMerge, matchPercent } from "./blend-merge";
import { loadTaste } from "./load-taste";
import { createPlaylistWithTracks } from "./save-mix";

type Fail = { error: string; code: BlendFail; playlistId?: string | null };
const fail = (code: BlendFail, playlistId?: string | null): Fail => ({ error: BLEND_MESSAGES[code], code, ...(playlistId !== undefined ? { playlistId } : {}) });
const db = (what: string, r: { error: { message: string } | null }) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); };

/** Blend đã nhận giữa hai người (không phân biệt ai mời ai), hoặc null. */
async function acceptedBetween(sb: SupabaseClient, a: string, b: string) {
  for (const [i, t] of [[a, b], [b, a]]) {
    const r = await sb.from("blends").select("id,playlist_id").eq("inviter_id", i).eq("target_id", t).eq("status", "accepted").maybeSingle();
    db("blends", r);
    if (r.data) return r.data as { id: string; playlist_id: string | null };
  }
  return null;
}

/** Bấm "Blend" trên hồ sơ người khác: tạo (hoặc dùng lại) lời mời gửi ĐÚNG người đó. Trả mã để dựng link /blend/<code>. */
export async function createBlendInvite(sb: SupabaseClient, input: { inviterId: string; targetId: string; now?: Date }): Promise<{ code: string; reused: boolean } | Fail> {
  const now = input.now ?? new Date();
  try {
    if (input.inviterId === input.targetId) return fail("self");
    const target = await sb.from("public_profiles").select("id,is_hone").eq("id", input.targetId).maybeSingle();
    db("public_profiles", target);
    if (!target.data || target.data.is_hone) return fail("no_user"); // tài khoản "Rhythm" (admin) không blend
    const done = await acceptedBetween(sb, input.inviterId, input.targetId);
    if (done) return fail("already", done.playlist_id);

    // lời mời cũ đã quá hạn → đánh dấu hết hạn (giải phóng chỗ "một lời mời đang chờ")
    db("blends", await sb.from("blends").update({ status: "expired" }).eq("inviter_id", input.inviterId).eq("target_id", input.targetId).eq("status", "pending").lte("expires_at", now.toISOString()));
    const findPending = async () => {
      const r = await sb.from("blends").select("code").eq("inviter_id", input.inviterId).eq("target_id", input.targetId).eq("status", "pending").gt("expires_at", now.toISOString()).maybeSingle();
      db("blends", r);
      return (r.data?.code as string | undefined) ?? null;
    };
    const old = await findPending();
    if (old) return { code: old, reused: true };

    const ins = await sb.from("blends").insert({ inviter_id: input.inviterId, target_id: input.targetId, expires_at: inviteExpiry(now).toISOString() }).select("code").single();
    if (ins.error) { const raced = await findPending(); if (raced) return { code: raced, reused: true }; throw new Error(ins.error.message); }
    return { code: (ins.data as { code: string }).code, reused: false };
  } catch (e) {
    console.error("[createBlendInvite]", e instanceof Error ? e.message : e);
    return fail("failed");
  }
}

/**
 * Người nhận bấm "Accept". Thứ tự: kiểm lời mời → TÍNH trước (chỉ đọc) → giành quyền nhận bằng một lệnh update có điều kiện
 * (hai người bấm cùng lúc: chỉ một người thắng) → tạo playlist → gắn thành viên + ghi kết quả. Bước sau lỗi thì hoàn tác các bước trước.
 */
export async function acceptBlend(sb: SupabaseClient, input: { code: string; userId: string; model: string; now?: Date }): Promise<{ playlistId: string; matchPercent: number | null } | Fail> {
  const now = input.now ?? new Date();
  try {
    const found = await sb.from("blends").select("id,inviter_id,target_id,status,expires_at,playlist_id").eq("code", input.code).maybeSingle();
    db("blends", found);
    const row = (found.data as BlendRow | null) ?? null;
    const chk = checkAccept(row, input.userId, now);
    if (!chk.ok) return fail(chk.code, chk.code === "done" ? row?.playlist_id : undefined);
    const blend = row!;
    const prior = await acceptedBetween(sb, blend.inviter_id, blend.target_id);
    if (prior) return fail("already", prior.playlist_id);

    // ── tính (chỉ đọc)
    const [ta, tb] = await Promise.all([loadTaste(sb, blend.inviter_id, input.model, now), loadTaste(sb, blend.target_id, input.model, now)]);
    const la = ta.likedIds.slice(0, BLEND.perSide), lb = tb.likedIds.slice(0, BLEND.perSide);
    const pub = await sb.from("tracks").select("id").in("id", [...new Set([...la, ...lb])]).eq("is_public", true); // bài Suno private của một người không được đưa vào playlist chung
    db("tracks", pub);
    const ok = new Set((pub.data ?? []).map((t) => t.id as string));
    const a = la.filter((id) => ok.has(id)), b = lb.filter((id) => ok.has(id));
    if (a.length < BLEND.minLikesEach || b.length < BLEND.minLikesEach) return fail("not_enough");
    const merged = blendMerge(a, b, BLEND.limit);
    if (merged.length < BLEND.minTracks) return fail("not_enough");
    const pct = matchPercent(ta.vector, tb.vector);
    const names = await sb.from("public_profiles").select("id,display_name").in("id", [blend.inviter_id, blend.target_id]);
    db("public_profiles", names);
    const nameOf = (id: string) => ((names.data ?? []).find((p) => p.id === id)?.display_name as string | undefined) ?? "Someone";

    // ── giành quyền nhận (nguyên tử): chỉ một lệnh thắng, người còn lại thấy 0 dòng
    const claim = await sb.from("blends").update({ status: "accepted", accepted_at: now.toISOString() }).eq("id", blend.id).eq("status", "pending").gt("expires_at", now.toISOString()).select("id");
    if (claim.error) {
      if (claim.error.message.includes("blends_one_accepted")) return fail("already"); // hai lời mời của cùng một cặp nhận cùng lúc: chỉ một cái thắng
      throw new Error(claim.error.message);
    }
    if (!claim.data?.length) return fail("used");
    const unclaim = () => sb.from("blends").update({ status: "pending", accepted_at: null }).eq("id", blend.id);

    // ── tạo playlist (chủ = người mời), thêm người nhận làm thành viên, ghi kết quả
    const made = await createPlaylistWithTracks(sb, blend.inviter_id, { name: blendName(nameOf(blend.inviter_id), nameOf(blend.target_id)), description: blendDescription(nameOf(blend.inviter_id), nameOf(blend.target_id)), trackIds: merged }, { now });
    if ("error" in made) { await undoClaim(unclaim, made.error); return fail("failed"); }
    const member = await sb.from("playlist_members").insert({ playlist_id: made.id, user_id: blend.target_id });
    const link = member.error ? member : await sb.from("blends").update({ playlist_id: made.id, match_percent: pct }).eq("id", blend.id);
    if (link.error) {
      const del = await sb.from("playlists").delete().eq("id", made.id);
      await undoClaim(unclaim, `${link.error.message}${del.error ? ` (and couldn't remove the playlist: ${del.error.message})` : ""}`);
      return fail("failed");
    }
    return { playlistId: made.id, matchPercent: pct };
  } catch (e) {
    console.error("[acceptBlend]", e instanceof Error ? e.message : e);
    return fail("failed");
  }
}

/** Hoàn tác "đã nhận" khi các bước sau lỗi. Hoàn tác cũng lỗi thì GHI RA (không nuốt): lời mời sẽ kẹt ở `accepted` không có playlist. */
async function undoClaim(unclaim: () => PromiseLike<{ error: { message: string } | null }>, why: string) {
  const r = await unclaim();
  console.error("[acceptBlend] rolled back:", why, r.error ? `— UNCLAIM FAILED: ${r.error.message}` : "");
}

/** Người mời thu hồi lời mời ĐANG CHỜ gửi cho `targetId` (link cũ chết ngay; có thể mời lại sau). Chỉ xoá hàng `pending` do chính họ tạo: lời mời đã nhận không bị đụng. */
export async function revokeBlendInvite(sb: SupabaseClient, input: { inviterId: string; targetId: string }): Promise<{ ok: true; removed: number } | Fail> {
  try {
    const r = await sb.from("blends").delete().eq("inviter_id", input.inviterId).eq("target_id", input.targetId).eq("status", "pending").select("id");
    db("blends", r);
    return { ok: true, removed: (r.data ?? []).length };
  } catch (e) {
    console.error("[revokeBlendInvite]", e instanceof Error ? e.message : e);
    return fail("failed");
  }
}
