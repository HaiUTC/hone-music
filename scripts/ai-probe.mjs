// Dò gateway AI một lần: gọi embeddings 1 lần (in số chiều) + chat 1 lần (kiểm trả JSON, đo thời gian) qua đúng client của app (src/infra/ai.ts).
// KHÔNG ghi gì vào DB, không đụng Supabase. Gọi API thật (tốn 2 lệnh rất nhỏ) → chỉ chạy khi cần xác nhận cấu hình.
// Chạy: node --env-file=.env.local scripts/ai-probe.mjs
import "./lib/ts-alias.mjs";
const { aiConfigured, aiModels, aiUrl, embed, chatJson, AiError } = await import("../src/infra/ai.ts");
const { EMBED_DIM, MOOD_VOCAB } = await import("../src/use-cases/ai-constants.ts");

if (!aiConfigured()) {
  console.log("Thiếu biến môi trường: cần đủ AI_BASE_URL, AI_API_KEY, AI_EMBED_MODEL, AI_CHAT_MODEL trong .env.local");
  process.exit(2);
}
const { embed: em, chat: cm } = aiModels();
console.log(`Gateway : ${new URL(aiUrl(process.env.AI_BASE_URL, "embeddings")).origin}`);
console.log(`Embed   : ${em}  → POST ${aiUrl(process.env.AI_BASE_URL, "embeddings")}`);
console.log(`Chat    : ${cm}  → POST ${aiUrl(process.env.AI_BASE_URL, "chat/completions")}`);

let ok = true;
const report = (label, e) => { ok = false; console.log(`FAIL  ${label}: ${e instanceof AiError ? `${e.kind}${e.status ? ` (HTTP ${e.status})` : ""} — ${e.message}` : e?.message ?? e}`); };

// 1. embedding: mẫu tiếng Việt + tiếng Anh; in độ giống để Alex đánh giá chất lượng
try {
  const samples = ["bài hát buồn nói về cơn mưa và nỗi nhớ", "a sad song about rain and missing someone", "nhạc sôi động để chạy bộ buổi sáng"];
  const t0 = Date.now();
  const v = await embed(samples);
  const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b));
  console.log(`PASS  embeddings: ${v.length} vector, ${v[0].length} chiều (DB cần ${EMBED_DIM}), ${Date.now() - t0}ms`);
  console.log(`      độ giống vi↔en cùng nghĩa = ${cos(v[0], v[1]).toFixed(3)}  ·  buồn↔chạy bộ = ${cos(v[0], v[2]).toFixed(3)}  (kỳ vọng cái đầu cao hơn rõ rệt)`);
} catch (e) { report("embeddings", e); }

// 2. chat: ép JSON bằng prompt (không response_format), kiểm parse + validate
try {
  const t0 = Date.now();
  const out = await chatJson(
    { system: "You tag songs. Reply with ONLY a JSON object, no markdown.", user: `Song: "Mưa Trên Phố" by Test Artist. Lyrics: "Mưa rơi trên phố vắng, em đi rồi anh ở lại".\nReturn {"moods": [up to 3 of ${MOOD_VOCAB.join(", ")}], "summary": "one short sentence"}.` },
    (raw) => (raw && typeof raw === "object" && Array.isArray(raw.moods) ? raw : null),
  );
  console.log(`PASS  chat: trả JSON hợp lệ trong ${Date.now() - t0}ms → moods=${JSON.stringify(out.moods)} summary="${String(out.summary ?? "").slice(0, 80)}"`);
} catch (e) { report("chat", e); }

console.log(ok ? "\nKết luận: gateway TƯƠNG THÍCH (embeddings + chat/completions)." : "\nKết luận: CHƯA tương thích — xem dòng FAIL ở trên; chỉ cần sửa src/infra/ai.ts.");
process.exit(ok ? 0 : 1);
