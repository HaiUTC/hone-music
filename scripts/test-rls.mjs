// Kiểm tra RLS/trigger trên Supabase thật. Chạy: node --env-file=.env.local scripts/test-rls.mjs
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: svcKey } = process.env;
const svc = createClient(url, svcKey, { auth: { persistSession: false } });
const pw = "Test-" + Math.random().toString(36).slice(2) + "!9";
const tag = Date.now();
let fails = 0;
const check = (name, ok, extra = "") => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + extra}`);
};

async function user(label) {
  const email = `rls-${label}-${tag}@example.com`;
  const { data, error } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) throw error;
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error: e2 } = await c.auth.signInWithPassword({ email, password: pw });
  if (e2) throw e2;
  return { id: data.user.id, email, c };
}

const ids = {};
try {
  const A = await user("a"), B = await user("b");

  const { data: prof } = await svc.from("profiles").select("*").eq("id", A.id).single();
  check("trigger tạo profile + display_name", prof?.display_name === `rls-a-${tag}` && prof.role === "user", JSON.stringify(prof));

  const { data: seeded } = await svc.from("tracks").select("id").eq("source", "manual");
  console.log(`INFO  seed: ${seeded?.length ?? 0} bài manual`);

  // profiles
  const up = await A.c.from("profiles").update({ role: "admin" }).eq("id", A.id);
  const { data: afterUp } = await svc.from("profiles").select("role").eq("id", A.id).single();
  check("user không tự nâng role", !!up.error && afterUp.role === "user", JSON.stringify(up.error));
  const { data: seeOthers } = await A.c.from("profiles").select("id");
  check("user chỉ đọc profile của mình", seeOthers.length === 1 && seeOthers[0].id === A.id);
  const { data: pub } = await A.c.from("public_profiles").select("*").eq("id", B.id);
  check("public_profiles xem được user khác, không có email", pub.length === 1 && !("email" in pub[0]));

  // artists
  const ins = await A.c.from("artists").insert({ name: "x" });
  check("user không tạo được artist", !!ins.error);
  const { data: art } = await svc.from("artists").insert({ name: `RLS test ${tag}` }).select().single();
  ids.artist = art.id;
  const { data: seeArt } = await A.c.from("artists").select("id").eq("id", art.id);
  check("user đọc được artist", seeArt.length === 1);

  // tracks
  const { data: man } = await svc.from("tracks").insert({ title: "m", artist_id: art.id, audio_key: "k", source: "manual", is_public: true }).select().single();
  check("check constraint: manual đọc được", !!man);
  const bad = await svc.from("tracks").insert({ title: "bad", artist_id: art.id, audio_key: "k", source: "manual", is_public: false });
  check("constraint chặn manual private", !!bad.error);
  const { data: sn } = await svc.from("tracks").insert({ title: "suno", owner_id: A.id, audio_key: "k", source: "suno" }).select().single();
  const rB1 = await B.c.from("tracks").select("id").eq("id", sn.id);
  check("bài Suno private: người khác không thấy", rB1.data.length === 0);
  const rA = await A.c.from("tracks").select("id").eq("id", sn.id);
  check("bài Suno private: chủ thấy", rA.data.length === 1);
  const tUp = await A.c.from("tracks").update({ title: "hack" }).eq("id", sn.id);
  check("chủ không sửa được title", !!tUp.error, "no error");
  await A.c.from("tracks").update({ is_public: true }).eq("id", sn.id);
  const rB2 = await B.c.from("tracks").select("id").eq("id", sn.id);
  check("chủ bật public → người khác thấy", rB2.data.length === 1);
  const del = await B.c.from("tracks").delete().eq("id", sn.id);
  const { data: still } = await svc.from("tracks").select("id").eq("id", sn.id);
  check("người khác không xoá được bài", still.length === 1, JSON.stringify(del.error));

  // artist restrict
  const delArt = await svc.from("artists").delete().eq("id", art.id);
  check("chặn xoá artist còn nhạc", !!delArt.error);

  // playlists
  const { data: pl } = await A.c.from("playlists").insert({ owner_id: A.id, name: "p" }).select().single();
  await A.c.from("playlist_tracks").insert({ playlist_id: pl.id, track_id: man.id });
  const bPl = await B.c.from("playlists").select("id").eq("id", pl.id);
  check("playlist private: người khác không thấy", bPl.data.length === 0);
  await A.c.from("playlists").update({ is_public: true }).eq("id", pl.id);
  const bPl2 = await B.c.from("playlists").select("id").eq("id", pl.id);
  const bPt = await B.c.from("playlist_tracks").select("track_id").eq("playlist_id", pl.id);
  check("playlist public: người khác thấy + thấy bài", bPl2.data.length === 1 && bPt.data.length === 1);
  const bAdd = await B.c.from("playlist_tracks").insert({ playlist_id: pl.id, track_id: sn.id });
  check("người khác không thêm bài vào playlist của A", !!bAdd.error);
  const bRen = await B.c.from("playlists").update({ name: "hack" }).eq("id", pl.id).select();
  check("người khác không đổi tên playlist", bRen.data.length === 0);
  const feat = await A.c.from("playlists").update({ is_featured: true }).eq("id", pl.id);
  check("user không bật is_featured", !!feat.error);
  const ownIns = await A.c.from("playlists").insert({ owner_id: B.id, name: "x" });
  check("không tạo playlist giả chủ", !!ownIns.error);

  // likes
  await A.c.from("likes").insert({ user_id: A.id, track_id: man.id });
  const bLikes = await B.c.from("likes").select("*");
  check("likes riêng tư", bLikes.data.length === 0);
  const likeAgain = await A.c.from("likes").upsert({ user_id: A.id, track_id: man.id }, { onConflict: "user_id,track_id", ignoreDuplicates: true });
  const { data: aLikes } = await A.c.from("likes").select("track_id").eq("track_id", man.id);
  check("likes: thích lại (upsert) không lỗi, không nhân đôi", !likeAgain.error && aLikes.length === 1, JSON.stringify(likeAgain.error));
  const fakeLike = await A.c.from("likes").insert({ user_id: B.id, track_id: man.id });
  check("likes: không thích hộ người khác", !!fakeLike.error);
  await A.c.from("likes").delete().eq("track_id", man.id);
  const { data: aLikes2 } = await svc.from("likes").select("track_id").eq("user_id", A.id);
  check("likes: bỏ thích", aLikes2.length === 0);

  // ── playlist cộng tác (migration 0002) ──
  {
  const { data: cp } = await A.c.from("playlists").insert({ owner_id: A.id, name: "collab" }).select().single();
  const { data: mem } = await A.c.from("playlist_members").select("user_id").eq("playlist_id", cp.id);
  check("collab: chủ tự thành thành viên (trigger)", mem.length === 1 && mem[0].user_id === A.id);
  const { data: inv } = await A.c.from("playlist_invites").select("code").eq("playlist_id", cp.id).single();
  check("collab: thành viên đọc được mã mời", !!inv?.code);
  await A.c.from("playlists").update({ is_public: true }).eq("id", cp.id);
  const bInv = await B.c.from("playlist_invites").select("code").eq("playlist_id", cp.id);
  check("collab: playlist public nhưng người ngoài KHÔNG đọc được mã mời", bInv.data.length === 0);
  const selfJoin = await B.c.from("playlist_members").insert({ playlist_id: cp.id, user_id: B.id });
  check("collab: không tự chèn mình vào playlist_members (phải qua join_playlist)", !!selfJoin.error);
  const fakeInv = await B.c.from("playlist_invites").update({ code: "00000000-0000-0000-0000-000000000001" }).eq("playlist_id", cp.id).select();
  const { data: realInv } = await svc.from("playlist_invites").select("code").eq("playlist_id", cp.id).single();
  check("collab: người ngoài không đổi được mã mời", (fakeInv.data?.length ?? 0) === 0 && realInv.code === inv.code);
  const bAdd0 = await B.c.from("playlist_tracks").insert({ playlist_id: cp.id, track_id: man.id });
  check("collab: người ngoài không thêm được bài", !!bAdd0.error);
  const badJoin = await B.c.rpc("join_playlist", { invite: "00000000-0000-0000-0000-000000000000" });
  check("collab: mã mời sai → lỗi", !!badJoin.error);
  const prev = await B.c.rpc("playlist_invite_preview", { invite: inv.code });
  check("collab: xem trước lời mời (tên playlist + chủ)", prev.data?.[0]?.name === "collab" && prev.data[0].owner_name?.startsWith("rls-a"), JSON.stringify(prev));
  const join = await B.c.rpc("join_playlist", { invite: inv.code });
  check("collab: tham gia bằng mã mời", !join.error && join.data === cp.id, JSON.stringify(join.error));
  const bAdd = await B.c.from("playlist_tracks").insert({ playlist_id: cp.id, track_id: man.id });
  check("collab: thành viên thêm được bài", !bAdd.error, JSON.stringify(bAdd.error));
  const { data: pt } = await B.c.from("playlist_tracks").select("added_by").eq("playlist_id", cp.id);
  check("collab: added_by = người thêm", pt?.[0]?.added_by === B.id);
  const bRename = await B.c.from("playlists").update({ name: "renamed by member", description: "d" }).eq("id", cp.id).select();
  check("collab: thành viên đổi được tên + mô tả", bRename.data?.length === 1 && bRename.data[0].name === "renamed by member", JSON.stringify(bRename.error));
  const bVis = await B.c.from("playlists").update({ is_public: false }).eq("id", cp.id).select();
  check("collab: thành viên đổi được public/private", bVis.data?.length === 1 && bVis.data[0].is_public === false, JSON.stringify(bVis.error));
  // playlist đang private (vừa đổi ở trên): từ 0005 trigger lặng lẽ giữ featured = false → không lỗi nhưng cũng không có tác dụng
  await B.c.from("playlists").update({ is_featured: true }).eq("id", cp.id);
  check("collab: thành viên không bật được is_featured trên playlist private (không có tác dụng)", (await svc.from("playlists").select("is_featured").eq("id", cp.id).single()).data.is_featured === false);
  await svc.from("playlists").update({ is_public: true }).eq("id", cp.id);
  const bFeat = await B.c.from("playlists").update({ is_featured: true }).eq("id", cp.id);
  check("collab: thành viên vẫn không bật is_featured khi playlist public (RLS chặn)", !!bFeat.error);
  await svc.from("playlists").update({ is_public: false }).eq("id", cp.id);
  const bSteal = await B.c.from("playlists").update({ owner_id: B.id }).eq("id", cp.id);
  const { data: own } = await svc.from("playlists").select("owner_id").eq("id", cp.id).single();
  check("collab: thành viên không tự chiếm quyền chủ", !!bSteal.error && own.owner_id === A.id, JSON.stringify(bSteal.error));
  const aGive = await A.c.from("playlists").update({ owner_id: (await svc.auth.admin.createUser({ email: `rls-c-${tag}@example.com`, password: pw, email_confirm: true }).then((r) => (ids.extra = r.data.user.id))) }).eq("id", cp.id);
  check("collab: chủ không chuyển quyền cho người ngoài", !!aGive.error, JSON.stringify(aGive.error));
  const aVis = await A.c.from("playlists").update({ is_public: true }).eq("id", cp.id).select();
  check("collab: chủ đổi được public/private", aVis.data?.length === 1, JSON.stringify(aVis.error));
  await B.c.from("playlists").delete().eq("id", cp.id);
  const { data: still2 } = await svc.from("playlists").select("id").eq("id", cp.id);
  check("collab: không xoá trực tiếp playlist (phải qua leave_playlist)", still2.length === 1);
  const bRm = await B.c.from("playlist_tracks").delete().eq("playlist_id", cp.id).eq("track_id", man.id).select();
  check("collab: thành viên bỏ được bài", bRm.data.length === 1);
  const aLeave = await A.c.rpc("leave_playlist", { pid: cp.id });
  check("collab: chủ rời khi còn người khác → 'left'", aLeave.data === "left", JSON.stringify(aLeave));
  const { data: cp2 } = await svc.from("playlists").select("owner_id").eq("id", cp.id).single();
  check("collab: quyền chủ chuyển cho thành viên còn lại", cp2.owner_id === B.id);
  const aAgain = await A.c.rpc("leave_playlist", { pid: cp.id });
  check("collab: người không còn là thành viên không rời được", !!aAgain.error);
  const bLeave = await B.c.rpc("leave_playlist", { pid: cp.id });
  const { data: gone } = await svc.from("playlists").select("id").eq("id", cp.id);
  check("collab: thành viên cuối rời → xoá vĩnh viễn", bLeave.data === "deleted" && gone.length === 0, JSON.stringify(bLeave));
  }

  // admin
  await svc.from("profiles").update({ role: "admin" }).eq("id", B.id);
  const adm = await B.c.from("artists").insert({ name: `RLS admin ${tag}` }).select().single();
  if (adm.data) ids.artist2 = adm.data.id;
  check("admin tạo được artist", !!adm.data, JSON.stringify(adm.error));
  await svc.from("playlists").update({ is_public: true }).eq("id", pl.id); // 0005: chỉ playlist public mới featured được
  const admFeat = await B.c.from("playlists").update({ is_featured: true }).eq("id", pl.id);
  check("admin bật is_featured", !admFeat.error, JSON.stringify(admFeat.error));
  const admAll = await B.c.from("profiles").select("id");
  check("admin đọc mọi profile", admAll.data.length >= 2);

  ids.users = [A.id, B.id];
} catch (e) {
  fails++;
  console.error("ERROR", e);
} finally {
  // dọn: xoá user (cascade profiles/playlists/likes/tracks suno) rồi tracks manual + artists test
  for (const id of [...(ids.users ?? []), ...(ids.extra ? [ids.extra] : [])]) await svc.auth.admin.deleteUser(id);
  if (ids.artist) {
    await svc.from("tracks").delete().eq("artist_id", ids.artist);
    await svc.from("artists").delete().eq("id", ids.artist);
  }
  if (ids.artist2) await svc.from("artists").delete().eq("id", ids.artist2);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
