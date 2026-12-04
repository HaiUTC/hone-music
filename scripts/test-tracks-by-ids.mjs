// /api/tracks?ids=… (trang Recently played): thứ tự, bài đã xoá / bài private của người khác biến mất, chưa đăng nhập bị chặn, parseIds. Tự dọn.
// Cần server ở $BASE (mặc định http://localhost:3100). Chạy: node --env-file=.env.local scripts/test-tracks-by-ids.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { MAX_IDS, parseIds } from "../src/use-cases/parse-ids.ts";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-ids-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

check("parseIds: bỏ rác / không phải uuid, bỏ trùng, giữ thứ tự", JSON.stringify(parseIds(` ${U(2)},abc,${U(1)},${U(2)},,1;drop table `)) === JSON.stringify([U(2), U(1)]));
check("parseIds: null / rỗng → []", parseIds(null).length === 0 && parseIds("").length === 0);
check(`parseIds: tối đa ${MAX_IDS}`, parseIds(Array.from({ length: 80 }, (_, i) => U(i + 1)).join(",")).length === MAX_IDS);

const users = [], tracks = [];
let artist;
try {
  const mk = async (l) => {
    const u = (await svc.auth.admin.createUser({ email: `ids-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const me = await mk("me"), other = await mk("other");
  artist = (await svc.from("artists").insert({ name: `Ids ${tag}` }).select("id").single()).data;
  const manual = async (title) => { const t = await svc.from("tracks").insert({ title, artist_id: artist.id, audio_key: `tracks/_ids${tag}/a.mp3`, duration: 30, source: "manual", is_public: true }).select("id").single(); if (t.error) throw new Error(t.error.message); tracks.push(t.data.id); return t.data.id; };
  const [a, b, c] = [await manual(`A ${tag}`), await manual(`B ${tag}`), await manual(`C ${tag}`)];
  const priv = (await svc.from("tracks").insert({ title: `Priv ${tag}`, owner_id: other.id, audio_key: `suno/_ids${tag}.mp3`, duration: 30, source: "suno", is_public: false }).select("id").single()).data.id;
  tracks.push(priv);
  const get = async (ids, cookie) => { const r = await fetch(`${base}/api/tracks?ids=${ids.join(",")}`, { headers: cookie ? { cookie } : {}, redirect: "manual" }); return { status: r.status, body: r.status === 200 ? await r.json() : null, loc: r.headers.get("location") }; };

  let r = await get([c, a, b], me.cookie);
  check("trả đúng thứ tự ids (c, a, b), có tên nghệ sĩ + link + thời lượng", r.status === 200 && r.body.map((t) => t.id).join() === [c, a, b].join() && r.body[0].artist === `Ids ${tag}` && r.body[0].artistHref === `/artist/${artist.id}` && r.body[0].duration === 30, JSON.stringify(r.body));
  await svc.from("tracks").delete().eq("id", b); tracks.splice(tracks.indexOf(b), 1);
  r = await get([c, a, b], me.cookie);
  check("bài đã bị xoá tự biến mất, còn lại giữ thứ tự", r.body.map((t) => t.id).join() === [c, a].join(), JSON.stringify(r.body));
  r = await get([a, priv], me.cookie);
  check("bài Suno private của người khác không lộ (RLS)", r.body.map((t) => t.id).join() === [a].join(), JSON.stringify(r.body));
  r = await get([a, priv], other.cookie);
  check("chủ bài Suno thấy bài của mình (tên chủ, /user/…)", r.body.some((t) => t.id === priv && t.artistHref === `/user/${other.id}`), JSON.stringify(r.body));
  r = await get([], me.cookie);
  check("không có ids → []", r.status === 200 && r.body.length === 0);
  r = await get(["not-a-uuid", "1; drop table tracks"], me.cookie);
  check("ids rác → [] (không lỗi)", r.status === 200 && r.body.length === 0);
  r = await get([a]);
  check("chưa đăng nhập → chuyển tới modal đăng nhập", r.status === 307 && (r.loc ?? "").includes("auth=login"), `${r.status} ${r.loc}`);
} catch (e) {
  fails++; console.log(`FAIL  lỗi không mong đợi: ${e?.message ?? e}`);
} finally {
  for (const id of tracks) await svc.from("tracks").delete().eq("id", id);
  if (artist) await svc.from("artists").delete().eq("id", artist.id);
  for (const id of users) await svc.auth.admin.deleteUser(id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
