// Lập chỉ mục AI (mood tag + embedding hồ sơ bài + embedding đoạn lyric) cho các bài nhạc admin ĐÃ CÓ trong DB. KHÔNG tạo dữ liệu mẫu.
// Mặc định là --dry-run: chỉ in danh sách việc sẽ làm (đọc DB, KHÔNG gọi AI, KHÔNG ghi). Gọi AI + ghi DB chỉ khi có --run.
//   node --env-file=.env.local scripts/backfill-ai.mjs                  # dry-run
//   node --env-file=.env.local scripts/backfill-ai.mjs --run            # chạy thật, tuần tự, foreground
//   thêm --force (làm lại cả bài đã cập nhật) · --limit=N (tối đa N bài)
// Idempotent theo content_hash (bài không đổi → bỏ qua). Bài admin đã sửa tag tay: moods / energy / valence / genres / language không bị ghi đè.
// Cần migration 0011 + 0012 và 6 biến: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AI_BASE_URL, AI_API_KEY, AI_EMBED_MODEL, AI_CHAT_MODEL.
import "./lib/ts-alias.mjs";
import { createClient } from "@supabase/supabase-js";
const { aiConfigured, aiModels } = await import("../src/infra/ai.ts");
const { indexTrack, listIndexCandidates } = await import("../src/use-cases/index-track-ai.ts");

const args = process.argv.slice(2);
const run = args.includes("--run"), force = args.includes("--force");
const limit = Number(args.find((a) => a.startsWith("--limit="))?.split("=")[1]) || Infinity;

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) { console.log("Thiếu NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (chạy với --env-file=.env.local)"); process.exit(2); }
if (!aiConfigured()) { console.log("Thiếu biến AI_*: cần đủ AI_BASE_URL, AI_API_KEY, AI_EMBED_MODEL, AI_CHAT_MODEL"); process.exit(2); }
const sb = createClient(url, key, { auth: { persistSession: false } });

// kiểm migration 0012 đã chạy chưa (chưa thì dừng, không gọi AI vô ích)
const probe = await sb.from("track_embeddings").select("track_id").limit(1);
if (probe.error) { console.log("Chưa chạy migration 0012_ai_tracks.sql:", probe.error.message); process.exit(2); }

const candidates = await listIndexCandidates(sb);
const todo = candidates.filter((c) => force || c.needs).slice(0, limit);
const { embed, chat } = aiModels();
console.log(`${run ? "CHẠY THẬT" : "DRY-RUN (không gọi AI, không ghi DB)"} · embed=${embed} · chat=${chat} · ${candidates.length} bài nhạc admin, ${todo.length} bài sẽ xử lý${force ? " (--force)" : ""}`);
for (const c of candidates) console.log(`  ${todo.includes(c) ? "→" : " "} ${c.title} — ${c.artist || "?"}  [${c.hasLyrics ? "có lyric" : "không lyric"}]  ${force && !c.needs ? "force" : c.why}`);
if (!run) { console.log("\nThêm --run để gọi AI và ghi tag / embedding."); process.exit(0); }

let ok = 0, failed = 0;
for (const c of todo) {
  const t0 = Date.now();
  const r = await indexTrack(sb, c.id, { force });
  if (r.ok) { ok++; console.log(`PASS  ${c.title}: ${r.skipped ? "bỏ qua (không đổi)" : `${r.tagged ? "đã gắn tag" : "KHÔNG gắn được tag"}, ${r.chunks} đoạn lyric`} (${((Date.now() - t0) / 1000).toFixed(1)}s)`); }
  else { failed++; console.log(`FAIL  ${c.title}: ${r.reason}`); }
}
console.log(`\nXong: ${ok} ok, ${failed} lỗi.`);
process.exit(failed ? 1 : 0);
