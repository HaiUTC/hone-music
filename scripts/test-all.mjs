// Chạy toàn bộ test của Rhythm và in tóm tắt. Không cần cài thêm gì.
//   pnpm test            : unit + DB/R2 + test trên app (tự bật `next start` ở :3100 nếu chưa chạy; cần đã `pnpm build`)
//   pnpm test:unit       : chỉ logic thuần (không cần mạng / .env.local)
//   node --env-file=.env.local scripts/test-all.mjs --build      : build trước rồi chạy tất cả
//   node --env-file=.env.local scripts/test-all.mjs --with-auth   : thêm test-auth-signup (gửi mail thật qua Resend sandbox)
import { spawn, spawnSync } from "node:child_process";
import { createConnection } from "node:net";

const args = new Set(process.argv.slice(2));
const PORT = Number(process.env.PORT ?? 3100);
const BASE = process.env.BASE ?? `http://localhost:${PORT}`;

const UNIT = ["mobile-nav", "ai-music-input", "ai-music-kie", "ai-music-flow", "add-panel-store", "artist-id", "artist-input", "cover-image", "cover-upload", "featured-cover", "filter-options", "format-duration", "likes-store", "lyrics", "m4a", "mp3", "parse-lrc", "playback-state", "player-store", "queue-edit", "track-menu", "smart-queue", "queue-client", "immersive", "translate-store", "about-song", "translate-input", "translate-lyrics", "translate-client", "analytics-pure", "analytics-overview", "analytics-detail", "analytics-subscribers", "analytics-wrapped", "admin-preview-store", "playlist-input", "profile-input", "recent-searches", "right-panel-store", "safe-next", "toast-store", "track-upload", "premium-status", "billing-paths", "billing-stripe", "stripe-plans", "family-rules", "stripe-event-map", "authorize-stream", "is-locked", "stream-token", "stream-worker", "track-key-access", "track-src", "play-tracker", "play-event-input", "share-link", "stats-range", "fold-parity", "ai-json", "ai-tags-validate", "lyric-chunks", "embed-text", "rrf", "search-rank", "query-embed-cache", "migration-dim", "ai-client", "index-track-ai", "reindex-input", "taste-weights", "mix-vector", "mmr", "daily-seed", "mood-map", "energy-curve", "mix-clusters", "blend-merge", "blend", "blend-invites", "playlist-collab", "blend-rules", "mood-intent", "queue-input", "ai-playlist-input", "vector-text", "similar-queue", "mood-queue", "release-radar", "mix-kind", "daily-mix-pick", "daily-mix", "save-mix", "ai-playlist"];
const DB = ["rls", "save-track", "lyrics-read", "signup-redirect", "r2", "entitlements", "family", "events", "search-db", "discovery", "blend-db", "translate-db", "analytics-admin-wrapped", "debt-db", "ai-music-db", ...(args.has("--with-auth") ? ["auth-signup"] : [])]; // Supabase / R2 thật, không cần server
const APP = ["guard", "pages", "cover-flow", "tracks-by-ids", "artist-info", "admin-users", "admin-artists", "admin-tracks", "admin-playlists", "hone-identity", "saved-playlists", "follow", "profile", "metadata", "billing-webhook", "premium-stream", "queue-api"]; // cần app đang chạy

const open = () => new Promise((ok) => { const s = createConnection(PORT, "127.0.0.1"); s.on("connect", () => { s.destroy(); ok(true); }); s.on("error", () => ok(false)); });
const run = (name) => new Promise((ok) => {
  const t0 = Date.now(), out = [];
  const p = spawn(process.execPath, ["--env-file=.env.local", `scripts/test-${name}.mjs`], { env: { ...process.env, BASE, NODE_NO_WARNINGS: "1" } });
  p.stdout.on("data", (d) => out.push(d)); p.stderr.on("data", (d) => out.push(d));
  p.on("close", (code) => {
    const text = Buffer.concat(out).toString();
    const pass = (text.match(/^PASS/gm) ?? []).length;
    const bad = text.split("\n").filter((l) => /^(FAIL|ERROR|Chưa chạy migration)/.test(l));
    // thoát 0 mà không check nào chạy = lỗi bị nuốt (vd. process.exit trong finally) → coi là FAIL
    if (code === 0 && pass === 0) bad.push("FAIL  không có check nào chạy (lỗi bị nuốt?)");
    ok({ name, code: code === 0 && pass === 0 ? 1 : code, ms: Date.now() - t0, pass, bad });
  });
});

const results = [];
const runGroup = async (title, names) => {
  console.log(`\n── ${title}`);
  for (const n of names) {
    const r = await run(n); results.push(r);
    console.log(`${r.code === 0 ? "ok  " : "FAIL"}  ${n.padEnd(18)} ${String(r.pass).padStart(3)} check  ${(r.ms / 1000).toFixed(1)}s`);
    r.bad.forEach((l) => console.log(`        ${l}`));
  }
};

let server;
try {
  await runGroup("unit (logic thuần)", UNIT);
  if (!args.has("--unit")) {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) { console.error("\nThiếu biến môi trường: chạy bằng `pnpm test` (đã nạp .env.local)."); process.exit(1); }
    await runGroup("DB / R2 thật", DB);
    if (args.has("--build")) { console.log("\n… pnpm build"); if (spawnSync("pnpm", ["build"], { stdio: "inherit" }).status !== 0) process.exit(1); }
    if (!(await open())) {
      console.log(`\n… bật next start ở :${PORT}`);
      server = spawn("pnpm", ["start", "-p", String(PORT)], { stdio: "ignore" });
      for (let i = 0; i < 40 && !(await open()); i++) await new Promise((r) => setTimeout(r, 500));
      if (!(await open())) { console.error("Không bật được server (đã `pnpm build` chưa?)"); process.exit(1); }
    }
    await runGroup("app (cần server)", APP);
    // lưới an toàn: test nào để sót user / artist / playlist rác trên Supabase thật thì xoá luôn và báo FAIL
    const c = spawnSync(process.execPath, ["--env-file=.env.local", "scripts/clean-test-data.mjs", "--fail-if-found"], { encoding: "utf8", env: { ...process.env, NODE_NO_WARNINGS: "1" } });
    console.log(`\n── dữ liệu test còn sót\n${c.status === 0 ? "ok    không có" : "FAIL  " + c.stdout.trim().split("\n").join("\n        ")}`);
    results.push({ name: "dữ-liệu-test-còn-sót", code: c.status === 0 ? 0 : 1, ms: 0, pass: c.status === 0 ? 1 : 0, bad: [] });
  }
} finally {
  server?.kill();
}
const failed = results.filter((r) => r.code !== 0);
const checks = results.reduce((n, r) => n + r.pass, 0);
console.log(`\n${failed.length ? `${failed.length} FAIL: ${failed.map((r) => r.name).join(", ")}` : "ALL PASS"} — ${results.length} file test, ${checks} check`);
process.exit(failed.length ? 1 : 0);
