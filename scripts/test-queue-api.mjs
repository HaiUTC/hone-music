// Route hàng đợi thông minh trên app THẬT: /api/queue/similar (GET) và /api/queue/mood (POST) — khách / Free / Premium / input sai. Supabase thật, tự dọn.
// KHÔNG gọi API AI: chỉ dùng chip mood (không AI) và các input bị từ chối trước khi tới AI. Cần migration 0008 + 0012 và app đang chạy:
//   pnpm build && pnpm start -p 3101   (hoặc BASE=http://localhost:<cổng>). Chạy: node --env-file=.env.local scripts/test-queue-api.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: skey } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, skey, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-qapi-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

const users = [], tracks = [];
let artistId;
const get = (path, cookie) => fetch(`${base}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
const post = (path, body, cookie, raw) => fetch(`${base}${path}`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: raw ?? JSON.stringify(body) });
const UUID0 = "00000000-0000-4000-8000-000000000000";

try {
  const probe = await svc.from("track_ai_tags").select("track_id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0012_ai_tracks.sql:", probe.error.message); process.exit(2); }
  const mk = async (l) => {
    const u = (await svc.auth.admin.createUser({ email: `qapi-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const free = await mk("free"), prem = await mk("prem");
  const sub = await svc.rpc("apply_subscription_snapshot", { p_user: prem.id, p_plan: "individual", p_interval: "month", p_status: "active", p_period_end: new Date(Date.now() + 30 * 864e5).toISOString(), p_cancel_at_period_end: false, p_sub_id: `sub_test_${tag}`, p_event_at: new Date().toISOString() });
  check("chuẩn bị: user Premium có gói", !sub.error, sub.error?.message);
  artistId = (await svc.from("artists").insert({ name: `QApiArtist ${tag}` }).select("id").single()).data.id;
  const sad = [];
  for (const n of ["a", "b"]) {
    const id = (await must(svc.from("tracks").insert({ title: `QApi ${n} ${tag}`, artist_id: artistId, source: "manual", is_public: true, audio_key: `x/${tag}.mp3` }).select("id").single())).id;
    tracks.push(id); sad.push(id);
    await must(svc.from("track_ai_tags").insert({ track_id: id, moods: ["sad"], energy: 0.3, source: "llm" }));
  }

  // ── /api/queue/similar
  let r = await get(`/api/queue/similar?track=${sad[0]}`);
  check("similar: khách chưa đăng nhập → chuyển hướng (proxy), không có dữ liệu", r.status >= 300 && r.status < 400 && /^\/|^https?:\/\/[^/]+\/($|\?)/.test(r.headers.get("location") ?? ""), `${r.status} ${r.headers.get("location")}`);
  r = await get(`/api/queue/similar?track=${sad[0]}`, free.cookie);
  const j403 = await r.json().catch(() => null);
  check("similar: Free → 403 premium_required, no-store", r.status === 403 && j403?.error === "premium_required" && /no-store/.test(r.headers.get("cache-control") ?? ""), `${r.status} ${JSON.stringify(j403)}`);
  r = await get(`/api/queue/similar`, prem.cookie);
  check("similar: Premium thiếu `track` → 400", r.status === 400);
  r = await get(`/api/queue/similar?track=khong-phai-uuid`, prem.cookie);
  check("similar: Premium `track` không phải uuid → 400", r.status === 400);
  r = await get(`/api/queue/similar?track=${sad[0]}&limit=5&seed=${sad[1]},rac&exclude=${UUID0}`, prem.cookie);
  const arr = await r.json().catch(() => null);
  check("similar: Premium hợp lệ → 200 mảng (không lỗi dù chưa có embedding cùng model), không có bài hiện tại / seed, tối đa limit", r.status === 200 && Array.isArray(arr) && arr.length <= 5 && !arr.some((t) => t.id === sad[0] || t.id === sad[1]), `${r.status} ${JSON.stringify(arr)?.slice(0, 200)}`);
  check("similar: header Cache-Control no-store (dữ liệu riêng của từng người)", /no-store/.test(r.headers.get("cache-control") ?? ""));

  // ── /api/queue/mood (chỉ chip + input bị từ chối trước khi tới AI)
  r = await post("/api/queue/mood", { mood: "sad" });
  check("mood: khách → chuyển hướng", r.status >= 300 && r.status < 400, String(r.status));
  r = await post("/api/queue/mood", { mood: "sad" }, free.cookie);
  const m403 = await r.json().catch(() => null);
  check("mood: Free → 403 premium_required", r.status === 403 && m403?.error === "premium_required", `${r.status} ${JSON.stringify(m403)}`);
  const bad = async (label, body, raw) => { const x = await post("/api/queue/mood", body, prem.cookie, raw); check(`mood: Premium + ${label} → 400`, x.status === 400, String(x.status)); };
  await bad("body rỗng {}", {});
  await bad("mood lạ", { mood: "banana" });
  await bad("cả mood lẫn prompt", { mood: "sad", prompt: "gym" });
  await bad("prompt toàn khoảng trắng", { prompt: "    " });
  await bad("prompt dài 201 ký tự", { prompt: "a".repeat(201) });
  await bad("JSON hỏng", null, "{not json");
  r = await post("/api/queue/mood", { mood: "sad", length: 30 }, prem.cookie);
  const q = await r.json().catch(() => null);
  check("mood: Premium chip 'sad' → 200, có đủ 2 bài sad tạm, không lặp", r.status === 200 && Array.isArray(q) && sad.every((id) => q.some((t) => t.id === id)) && new Set(q.map((t) => t.id)).size === q.length, `${r.status} ${JSON.stringify(q)?.slice(0, 200)}`);
  check("mood: mỗi bài là ListTrack đủ trường", Array.isArray(q) && q.every((t) => t.id && t.title && typeof t.src === "string" && typeof t.duration === "number"));
  r = await post("/api/queue/mood", { mood: "sad", length: 1 }, prem.cookie);
  const one = await r.json().catch(() => null);
  check("mood: length 1 → đúng 1 bài", r.status === 200 && one?.length === 1, `${r.status} ${one?.length}`);
} finally {
  // con trước cha; lỗi xoá KHÔNG bị nuốt
  const del = async (label, p) => { const { error } = await p; if (error) { fails++; console.log(`FAIL  dọn ${label}: ${error.message}`); } };
  if (tracks.length) await del("bài", svc.from("tracks").delete().in("id", tracks));
  if (artistId) await del("nghệ sĩ", svc.from("artists").delete().eq("id", artistId));
  for (const id of users) await del("user", svc.auth.admin.deleteUser(id));
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
