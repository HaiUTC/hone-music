// Migration 0018 trên Supabase THẬT: job nhạc AI (claim, ràng buộc, RLS) + bài AI riêng tư của user.
// Cần 0018_ai_music.sql. Chạy: node --env-file=.env.local scripts/test-ai-music-db.mjs   (Node >= 22)
// Dữ liệu tạm có ${tag} (Date.now()) + user @example.com. Dọn trong finally: bài → job → user. Lỗi xoá KHÔNG bị nuốt.
// Chạy xong: node --env-file=.env.local scripts/clean-test-data.mjs --fail-if-found
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-aim-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const ids = { users: [], jobs: [], tracks: [] };
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
const mkUser = async (label) => {
  const u = (await svc.auth.admin.createUser({ email: `aim-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  ids.users.push(u.id);
  await must(svc.from("profiles").update({ display_name: `AiMusic ${label} ${tag}` }).eq("id", u.id));
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
  if (error) throw error;
  return { id: u.id, c };
};
const mkJob = async (userId, extra = {}) => { const j = await must(svc.from("suno_jobs").insert({ user_id: userId, prompt: `aim job ${tag}`, status: "pending", params: { input: { mode: "simple" }, attempts: 0 }, ...extra }).select("id").single()); ids.jobs.push(j.id); return j.id; };

try {
  const probe = await svc.from("suno_jobs").select("params,error,updated_at").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0018_ai_music.sql:", probe.error.message); process.exit(2); }

  const [A, B] = [await mkUser("a"), await mkUser("b")];

  // ═══ ràng buộc + RLS của job
  const ins = await A.c.from("suno_jobs").insert({ user_id: A.id, prompt: `forged ${tag}`, status: "pending" });
  check("user KHÔNG tự chèn được job (policy 'jobs insert' đã bỏ → không lách được trần đồng thời)", !!ins.error, J(ins));
  const j1 = await mkJob(A.id, { provider_task_id: `task-${tag}` });
  const dup = await svc.from("suno_jobs").insert({ user_id: A.id, prompt: `dup ${tag}`, status: "pending", provider_task_id: `task-${tag}` });
  check("provider_task_id trùng bị chặn (unique)", !!dup.error && /duplicate|unique/i.test(dup.error.message), J(dup.error));
  const badStatus = await svc.from("suno_jobs").insert({ user_id: A.id, prompt: `bad ${tag}`, status: "weird" });
  check("trạng thái lạ bị chặn (check)", !!badStatus.error, J(badStatus.error));
  const proc = await svc.from("suno_jobs").update({ status: "processing" }).eq("id", j1);
  check("trạng thái 'processing' hợp lệ", !proc.error, J(proc.error));
  await must(svc.from("suno_jobs").update({ status: "pending" }).eq("id", j1));

  const own = await A.c.from("suno_jobs").select("id,status,params").eq("id", j1).maybeSingle();
  check("chủ đọc được job của mình", !own.error && own.data?.id === j1, J(own));
  const other = await B.c.from("suno_jobs").select("id").eq("id", j1).maybeSingle();
  check("người khác KHÔNG đọc được job của mình (RLS)", !other.error && other.data === null, J(other));

  // ═══ claim_ai_job
  const noUser = await A.c.rpc("claim_ai_job", { p_job: j1 });
  check("user thường KHÔNG gọi được claim_ai_job (chỉ service role)", !!noUser.error, J(noUser));
  const c1 = await svc.rpc("claim_ai_job", { p_job: j1 });
  const c2 = await svc.rpc("claim_ai_job", { p_job: j1 });
  check("claim lần 1 thắng, lần 2 thua (đúng MỘT nơi xử lý)", c1.data === true && c2.data === false, J([c1.data, c2.data, c1.error, c2.error]));
  const st = await must(svc.from("suno_jobs").select("status").eq("id", j1).single());
  check("sau claim job ở 'processing'", st.status === "processing", J(st));
  await must(svc.from("suno_jobs").update({ updated_at: new Date(Date.now() - 4 * 60_000).toISOString() }).eq("id", j1));
  const c3 = await svc.rpc("claim_ai_job", { p_job: j1 });
  check("job kẹt 'processing' > 3 phút được nhận lại", c3.data === true, J([c3.data, c3.error]));
  await must(svc.from("suno_jobs").update({ status: "done" }).eq("id", j1));
  const c4 = await svc.rpc("claim_ai_job", { p_job: j1 });
  check("job đã 'done' không nhận lại được", c4.data === false, J(c4));
  const c5 = await svc.rpc("claim_ai_job", { p_job: "00000000-0000-4000-8000-000000000000" });
  check("job không tồn tại → false, không lỗi", c5.data === false && !c5.error, J(c5));

  // ═══ bài AI: riêng tư, thuộc job
  const mkTrack = async (extra = {}) => { const t = await must(svc.from("tracks").insert({ title: `AiMusic song ${tag}`, owner_id: A.id, audio_key: `tracks/aim-${tag}/a.mp3`, duration: 120, source: "suno", is_public: false, access: "free", ai_job_id: j1, ...extra }).select("id").single()); ids.tracks.push(t.id); return t.id; };
  const t1 = await mkTrack();
  const mine = await A.c.from("tracks").select("id,ai_job_id,is_public").eq("source", "suno").eq("owner_id", A.id);
  check("chủ thấy bài AI của mình, riêng tư, gắn job", !mine.error && mine.data.length === 1 && mine.data[0].ai_job_id === j1 && mine.data[0].is_public === false, J(mine));
  const theirs = await B.c.from("tracks").select("id").eq("id", t1).maybeSingle();
  check("người khác KHÔNG thấy bài AI riêng tư (RLS)", !theirs.error && theirs.data === null, J(theirs));
  const retitle = await A.c.from("tracks").update({ title: "hacked" }).eq("id", t1);
  check("chủ chỉ đổi được is_public, không sửa tiêu đề / file (trigger)", !!retitle.error && /only change is_public/i.test(retitle.error.message), J(retitle.error));
  const noArtist = await svc.from("tracks").insert({ title: `bad ${tag}`, owner_id: A.id, artist_id: null, audio_key: "x", source: "suno", ai_job_id: null, is_public: false });
  check("(đối chứng) bài suno hợp lệ khi có chủ và không nghệ sĩ", !noArtist.error, J(noArtist.error));
  if (!noArtist.error) { const g = await must(svc.from("tracks").select("id").eq("title", `bad ${tag}`)); ids.tracks.push(...g.map((x) => x.id)); }
  const del = await B.c.from("tracks").delete().eq("id", t1).select("id");
  check("người khác không xoá được bài của mình", !del.error && (del.data ?? []).length === 0, J(del));
  const delOwn = await A.c.from("tracks").delete().eq("id", t1).select("id");
  check("chủ xoá được bài AI của mình", !delOwn.error && delOwn.data?.length === 1, J(delOwn));
  ids.tracks = ids.tracks.filter((x) => x !== t1);

  // xoá job → bài (nếu còn) mất liên kết chứ không bị xoá
  const t2 = await mkTrack();
  await must(svc.from("suno_jobs").delete().eq("id", j1));
  ids.jobs = ids.jobs.filter((x) => x !== j1);
  const after = await must(svc.from("tracks").select("id,ai_job_id").eq("id", t2).single());
  check("xoá job → bài còn nguyên, ai_job_id về null (on delete set null)", after.ai_job_id === null, J(after));
} finally {
  const errs = [];
  const del = async (p) => { const { error } = await p; if (error) errs.push(error.message); };
  if (ids.tracks.length) await del(svc.from("tracks").delete().in("id", ids.tracks));
  if (ids.jobs.length) await del(svc.from("suno_jobs").delete().in("id", ids.jobs));
  for (const u of ids.users) { const { error } = await svc.auth.admin.deleteUser(u); if (error) errs.push(error.message); }
  if (errs.length) { fails++; console.log("FAIL  dọn dữ liệu tạm lỗi:", errs.join("; ")); }
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
