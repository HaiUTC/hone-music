// Blend trên Supabase THẬT: ràng buộc của bảng `blends` (check / unique), RLS, createBlendInvite + acceptBlend bằng service role thật,
// tranh chấp (hai lần nhận cùng lúc / hai lời mời ngược chiều của một cặp), cascade khi xoá playlist. KHÔNG gọi AI (vector GIẢ cố định).
// Cần migration 0013_discovery.sql (+ 0010, 0012). Chạy: node --env-file=.env.local scripts/test-blend-db.mjs
// Dữ liệu tạm có ${tag} (Date.now()) + user @example.com + model embedding riêng. Dọn trong finally: playlist → bài → nghệ sĩ → user (blend xoá theo user / playlist).
// Chạy xong: node --env-file=.env.local scripts/clean-test-data.mjs --fail-if-found
import "./lib/ts-alias.mjs";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-blend-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);

const { createBlendInvite, acceptBlend } = await import("../src/use-cases/recommend/blend.ts");

const D = 1536, MODEL = `test-model-${tag}`, DAY = 86_400_000;
const lit = (a) => `[${a.join(",")}]`;
const vecOf = (dir, i = 0) => { const a = new Array(D).fill(0); a[dir] = 1; a[3] = i * 0.02; return a; };
const ids = { users: [], artists: [], tracks: [], playlists: [] };
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
const mkUser = async (label) => {
  const u = (await svc.auth.admin.createUser({ email: `blend-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  ids.users.push(u.id);
  await must(svc.from("profiles").update({ display_name: `Blend ${label.toUpperCase()} ${tag}` }).eq("id", u.id));
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
  if (error) throw error;
  return { id: u.id, c };
};
const blendsOf = async (a, b) => (await must(svc.from("blends").select("*").in("inviter_id", [a, b]).in("target_id", [a, b])));
const playlistsNamed = async () => (await must(svc.from("playlists").select("id,name,owner_id,is_public").like("name", `%${tag}%`)));

try {
  const probe = await svc.from("blends").select("id").limit(1); // KHÔNG dùng head:true: HEAD không có thân nên bảng thiếu vẫn không báo lỗi
  if (probe.error) { console.log("Chưa chạy migration 0013_discovery.sql:", probe.error.message); process.exit(2); }
  const emb = await svc.from("track_embeddings").select("track_id").limit(1);
  if (emb.error) { console.log("Chưa chạy migration 0012_ai_tracks.sql:", emb.error.message); process.exit(2); }

  const [A, B, C, X] = [await mkUser("a"), await mkUser("b"), await mkUser("c"), await mkUser("x")];
  const artist = (await must(svc.from("artists").insert({ name: `Blend Artist ${tag}` }).select("id").single())).id; ids.artists.push(artist);
  const T = {};
  for (let i = 1; i <= 14; i++) {
    const id = (await must(svc.from("tracks").insert({ title: `Bl-${i} ${tag}`, artist_id: artist, audio_key: `x/${tag}.mp3`, source: "manual", is_public: true }).select("id").single())).id;
    ids.tracks.push(id); T[i] = id;
    await must(svc.from("track_embeddings").insert({ track_id: id, model: MODEL, embedding: lit(vecOf(0, i)) }));
  }
  const priv = (await must(svc.from("tracks").insert({ title: `Bl-private ${tag}`, owner_id: A.id, audio_key: `x/${tag}.mp3`, source: "suno", is_public: false }).select("id").single())).id; ids.tracks.push(priv);
  const like = (u, list) => must(svc.from("likes").insert(list.map((t) => ({ user_id: u.id, track_id: t }))));
  await like(A, [T[1], T[2], T[3], T[4], T[5], T[6], priv]);   // A: 1–6 + một bài private
  await like(B, [T[5], T[6], T[7], T[8], T[9], T[10]]);       // B: 5–10 (chung với A: 5, 6)
  await like(C, [T[11], T[12], T[13]]);                        // C: 3 bài, không chung với A
  await like(X, [T[1]]);                                       // X: chỉ 1 bài → không đủ gu

  // ═══ A. Ràng buộc của bảng (service role, bỏ qua RLS → chỉ còn check / unique / FK)
  const exp = new Date(Date.now() + DAY).toISOString();
  const bad = async (row) => (await svc.from("blends").insert(row)).error;
  check("check: không tự blend với chính mình", !!(await bad({ inviter_id: A.id, target_id: A.id })));
  check("check: status 'accepted' mà thiếu accepted_at bị chặn", !!(await bad({ inviter_id: A.id, target_id: X.id, status: "accepted" })));
  check("check: status pending mà có accepted_at bị chặn", !!(await bad({ inviter_id: A.id, target_id: X.id, accepted_at: new Date().toISOString() })));
  check("check: status lạ bị chặn", !!(await bad({ inviter_id: A.id, target_id: X.id, status: "weird" })));
  check("check: match_percent ngoài 0..100 bị chặn", !!(await bad({ inviter_id: A.id, target_id: X.id, match_percent: 101 })) && !!(await bad({ inviter_id: A.id, target_id: X.id, match_percent: -1 })));
  const p1 = await must(svc.from("blends").insert({ inviter_id: A.id, target_id: X.id, expires_at: exp }).select("id,code,status,expires_at").single());
  check("mặc định: pending, mã uuid tự sinh", p1.status === "pending" && /^[0-9a-f-]{36}$/.test(p1.code));
  check("unique: cùng người mời → cùng người nhận chỉ MỘT lời mời đang chờ", !!(await bad({ inviter_id: A.id, target_id: X.id })));
  const okOther = await svc.from("blends").insert({ inviter_id: X.id, target_id: A.id, expires_at: exp }).select("id").single();
  check("nhưng chiều ngược lại (X mời A) là lời mời khác, được phép", !okOther.error, okOther.error?.message);
  const now = new Date().toISOString();
  await must(svc.from("blends").update({ status: "accepted", accepted_at: now }).eq("id", p1.id));
  const dup = await svc.from("blends").update({ status: "accepted", accepted_at: now }).eq("id", okOther.data.id);
  check("unique: một CẶP chỉ có MỘT blend đã nhận (không phân biệt ai mời ai)", !!dup.error, "cả hai chiều đều thành accepted");
  await must(svc.from("blends").delete().in("inviter_id", [A.id, X.id]));

  // ═══ B. RLS
  const inv = await createBlendInvite(svc, { inviterId: A.id, targetId: B.id });
  check("createBlendInvite (DB thật): trả mã, reused=false", "code" in inv && inv.reused === false, J(inv));
  const rowFor = (u, code) => u.c.from("blends").select("id,code,status").eq("code", code);
  check("RLS: người mời (A) và người nhận (B) đọc được hàng", (await rowFor(A, inv.code)).data?.length === 1 && (await rowFor(B, inv.code)).data?.length === 1);
  check("RLS: người lạ (C) KHÔNG đọc được hàng / mã", (await rowFor(C, inv.code)).data?.length === 0);
  check("RLS: khách chưa đăng nhập KHÔNG đọc được bảng blends", ((await createClient(url, anon, { auth: { persistSession: false } }).from("blends").select("id")).data ?? []).length === 0);
  const w1 = await B.c.from("blends").insert({ inviter_id: B.id, target_id: C.id });
  const w2 = await B.c.from("blends").update({ status: "expired" }).eq("code", inv.code).select("id");
  const w3 = await A.c.from("blends").delete().eq("code", inv.code).select("id");
  check("RLS: user KHÔNG tự thêm / sửa / xoá lời mời (chỉ server)", !!w1.error && (w2.data?.length ?? 0) === 0 && (w3.data?.length ?? 0) === 0, J([w1.error?.message, w2.data, w3.data]));
  check("lời mời còn nguyên sau các lần thử ghi", (await blendsOf(A.id, B.id)).length === 1 && (await blendsOf(A.id, B.id))[0].status === "pending");
  const again = await createBlendInvite(svc, { inviterId: A.id, targetId: B.id });
  check("bấm Blend lần nữa → dùng lại mã cũ (DB thật, unique index không bị vi phạm)", again.code === inv.code && again.reused === true);
  check("mời người không tồn tại → no_user; mời chính mình → self", (await createBlendInvite(svc, { inviterId: A.id, targetId: crypto.randomUUID() })).code === "no_user" && (await createBlendInvite(svc, { inviterId: A.id, targetId: A.id })).code === "self");

  // ═══ C. Từ chối khi nhận
  const acc = (code, user, extra = {}) => acceptBlend(svc, { code, userId: user.id, model: MODEL, ...extra });
  console.error = () => {}; // nhánh lỗi cố ý ghi log
  check("người lạ (C) dùng link của B → invalid", (await acc(inv.code, C)).code === "invalid");
  check("người mời (A) tự nhận → self", (await acc(inv.code, A)).code === "self");
  const invX = await createBlendInvite(svc, { inviterId: A.id, targetId: X.id });
  const nx = await acc(invX.code, X);
  check("X chỉ thích 1 bài → not_enough; lời mời GIỮ pending, chưa có playlist", nx.code === "not_enough" && (await blendsOf(A.id, X.id))[0].status === "pending" && (await playlistsNamed()).length === 0, J(nx));
  const past = await createBlendInvite(svc, { inviterId: A.id, targetId: C.id });
  await must(svc.from("blends").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("code", past.code));
  check("quá hạn → expired", (await acc(past.code, C)).code === "expired");
  const fresh = await createBlendInvite(svc, { inviterId: A.id, targetId: C.id });
  check("tạo lời mời mới khi cái cũ đã quá hạn: cái cũ → expired, mã mới khác, không vi phạm unique", fresh.code !== past.code && fresh.reused === false && (await blendsOf(A.id, C.id)).filter((b) => b.status === "expired").length === 1, J(fresh));
  await must(svc.from("blends").delete().in("target_id", [X.id, C.id]));

  // ═══ D. Nhận thành công
  const r = await acc(inv.code, B);
  ids.playlists.push(r.playlistId);
  check("nhận thành công: trả playlistId + % hợp gu (cùng hướng vector → 100)", !!r.playlistId && r.matchPercent === 100, J(r));
  const [pl] = await must(svc.from("playlists").select("*").eq("id", r.playlistId));
  check("playlist: chủ = A, PRIVATE, tên chứa tên hai người, mô tả", pl.owner_id === A.id && pl.is_public === false && pl.name === `Blend A ${tag} + Blend B ${tag}` && /favorites/.test(pl.description), J(pl));
  const mem = (await must(svc.from("playlist_members").select("user_id").eq("playlist_id", r.playlistId))).map((m) => m.user_id).sort();
  check("thành viên: A (trigger) và B", J(mem) === J([A.id, B.id].sort()), J(mem));
  const pts = (await must(svc.from("playlist_tracks").select("track_id,added_at").eq("playlist_id", r.playlistId).order("added_at"))).map((x) => x.track_id);
  const num = (t) => Number(Object.entries(T).find(([, v]) => v === t)?.[0]);
  check("bài: 10 bài (1–10) — chung (5, 6) đứng đầu; KHÔNG có bài private của A", pts.length === 10 && J(pts.slice(0, 2).map(num).sort()) === "[5,6]" && !pts.includes(priv), J(pts.map(num)));
  const [b] = await blendsOf(A.id, B.id);
  check("hàng blend: accepted, gắn playlist, match_percent 100, accepted_at", b.status === "accepted" && b.playlist_id === r.playlistId && b.match_percent === 100 && !!b.accepted_at, J(b));
  const seeBlend = async (u) => (await u.c.from("blends").select("match_percent").eq("playlist_id", r.playlistId)).data ?? [];
  check("RLS: A và B đọc được % hợp gu của playlist; C thì không (header Blend chỉ hiện cho hai người)", (await seeBlend(A)).length === 1 && (await seeBlend(B)).length === 1 && (await seeBlend(C)).length === 0);
  check("RLS playlist: C không thấy playlist private của hai người; B (thành viên) thấy", (await C.c.from("playlists").select("id").eq("id", r.playlistId)).data.length === 0 && (await B.c.from("playlists").select("id").eq("id", r.playlistId)).data.length === 1);
  const reB = await acc(inv.code, B);
  check("B mở lại link → done + playlistId, không tạo playlist thứ hai", reB.code === "done" && reB.playlistId === r.playlistId && (await playlistsNamed()).length === 1, J(reB));
  check("C (người lạ) mở link đã nhận → invalid; A mở → self", (await acc(inv.code, C)).code === "invalid" && (await acc(inv.code, A)).code === "self");
  check("mời lại khi đã có Blend → already + playlistId", await (async () => { const x = await createBlendInvite(svc, { inviterId: B.id, targetId: A.id }); return x.code === "already" && x.playlistId === r.playlistId; })());

  // ═══ E. Cascade: xoá playlist → blend biến mất → hai người blend lại được
  await must(svc.from("playlists").delete().eq("id", r.playlistId)); ids.playlists.pop();
  check("xoá playlist → hàng blend bị xoá theo (cascade)", (await blendsOf(A.id, B.id)).length === 0);
  const inv2 = await createBlendInvite(svc, { inviterId: B.id, targetId: A.id });
  check("sau đó B mời lại A được", "code" in inv2);
  await must(svc.from("blends").delete().eq("code", inv2.code));

  // ═══ F. Tranh chấp (DB thật)
  await like(A, [T[11], T[12]]); // để A và C có đủ bài chung / riêng cho blend A–C
  const iAC = await createBlendInvite(svc, { inviterId: A.id, targetId: C.id });
  const [r1, r2] = await Promise.all([acc(iAC.code, C), acc(iAC.code, C)]);
  for (const x of [r1, r2]) if (x.playlistId && !x.code) ids.playlists.push(x.playlistId);
  const wins = [r1, r2].filter((x) => x.playlistId && !x.code).length;
  const plsAC = (await playlistsNamed()).filter((p) => p.name.includes(`Blend C ${tag}`));
  check("hai lần nhận CÙNG LÚC cùng một lời mời: đúng MỘT thắng, đúng MỘT playlist", wins === 1 && plsAC.length === 1, J([r1, r2, plsAC.length]));
  const stale = (await blendsOf(A.id, C.id)).filter((x) => x.status === "accepted");
  check("blend A–C: đúng 1 hàng accepted, đã gắn playlist", stale.length === 1 && stale[0].playlist_id === plsAC[0].id, J(stale));
  // hai lời mời NGƯỢC CHIỀU của cùng một cặp (B→X và X→B), nhận cùng lúc: unique index chỉ cho một cái
  await like(X, [T[7], T[8], T[9], T[10]]); await like(B, [T[1], T[2]]);
  const [iBX, iXB] = [await createBlendInvite(svc, { inviterId: B.id, targetId: X.id }), await createBlendInvite(svc, { inviterId: X.id, targetId: B.id })];
  const [q1, q2] = await Promise.all([acc(iBX.code, X), acc(iXB.code, B)]);
  for (const x of [q1, q2]) if (x.playlistId && !x.code) ids.playlists.push(x.playlistId);
  const winsBX = [q1, q2].filter((x) => x.playlistId && !x.code).length;
  const acceptedBX = (await blendsOf(B.id, X.id)).filter((x) => x.status === "accepted");
  const plsBX = (await playlistsNamed()).filter((p) => p.name.includes(`Blend X ${tag}`));
  check("hai lời mời NGƯỢC CHIỀU nhận cùng lúc: tối đa MỘT blend đã nhận cho cặp, không playlist mồ côi", winsBX <= 1 && acceptedBX.length <= 1 && plsBX.length === winsBX, J([q1.code ?? "ok", q2.code ?? "ok", acceptedBX.length, plsBX.length]));
  check("người thua không để lại lời mời kẹt ở 'accepted' không có playlist", (await blendsOf(B.id, X.id)).every((x) => x.status !== "accepted" || x.playlist_id), J(await blendsOf(B.id, X.id)));
  console.error = () => {};
} finally {
  // con trước cha; lỗi xoá KHÔNG bị nuốt
  const del = async (label, p) => { const { error } = await p; if (error) { fails++; console.log(`FAIL  dọn ${label}: ${error.message}`); } };
  const pls = await svc.from("playlists").select("id").like("name", `%${tag}%`); // gồm cả playlist mồ côi nếu test lỗi giữa chừng
  const all = [...new Set([...ids.playlists, ...(pls.data ?? []).map((p) => p.id)])];
  if (all.length) await del("playlist", svc.from("playlists").delete().in("id", all));
  if (ids.users.length) await del("blends", svc.from("blends").delete().in("inviter_id", ids.users));
  if (ids.tracks.length) await del("bài (kéo theo embedding / like)", svc.from("tracks").delete().in("id", ids.tracks));
  if (ids.artists.length) await del("nghệ sĩ", svc.from("artists").delete().in("id", ids.artists));
  for (const id of ids.users) await del("user", svc.auth.admin.deleteUser(id));
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
