// Migration 0012 phải dùng đúng EMBED_DIM cho mọi cột vector (lệch = lỗi chèn vector ở production). Chạy: node scripts/test-migration-dim.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { readFileSync } from "node:fs";
const { EMBED_DIM, MOOD_VOCAB } = await import("../src/use-cases/ai-constants.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
// bỏ chú thích -- để chữ "vector(768)" nằm trong lời giải thích không làm kết quả sai
const code = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
const sql12 = code("0012_ai_tracks.sql"), sql11 = code("0011_search_base.sql");
// tách theo từng `create or replace function` để thuộc tính (immutable / security invoker) không bị khớp nhầm sang hàm kế bên
const fn = (sql, name) => sql.split(/create or replace function /).find((c) => c.startsWith(`public.${name}(`)) ?? "";

const dims = [...sql12.matchAll(/vector\((\d+)\)/g)].map((m) => Number(m[1]));
check("0012 có đúng 2 cột vector(N) (track_embeddings + lyric_chunks)", dims.length === 2, String(dims));
check(`mọi vector(N) trong 0012 = EMBED_DIM (${EMBED_DIM})`, dims.length > 0 && dims.every((d) => d === EMBED_DIM), String(dims));
check("EMBED_DIM ≤ 2000 (giới hạn HNSW của pgvector)", EMBED_DIM <= 2000);
check("0012 tạo HNSW cosine cho cả 2 cột embedding", (sql12.match(/using hnsw \(embedding extensions\.vector_cosine_ops\)/g) ?? []).length === 2);
check("0012 bật RLS + chỉ policy đọc (không policy ghi) cho 3 bảng", ["track_ai_tags", "track_embeddings", "lyric_chunks"].every((t) => new RegExp(`alter table public\\.${t} enable row level security`).test(sql12)) && !/for (insert|update|delete|all)/i.test(sql12));
check("0012 có đủ 3 RPC security invoker", ["match_tracks", "similar_tracks", "match_lyric_chunks"].every((f) => /security invoker/.test(fn(sql12, f))));
check("check mood của track_ai_tags khớp MOOD_VOCAB", MOOD_VOCAB.every((m) => sql12.includes(`'${m}'`)) && (sql12.match(/array\[([^\]]*)\]/)?.[1].split(",").length ?? 0) === MOOD_VOCAB.length);
check("0011 không tạo vector (tách riêng khỏi pgvector)", !/vector/i.test(sql11));
check("0011: fold_text / strip_lrc / like_escape là IMMUTABLE (dùng được trong cột sinh + index)", ["fold_text", "strip_lrc", "like_escape"].every((f) => /\bimmutable\b/.test(fn(sql11, f))));
check("0011: search_catalog / suggest_correction là security invoker (RLS vẫn áp dụng)", ["search_catalog", "suggest_correction"].every((f) => /security invoker/.test(fn(sql11, f))));
check("0011: consume_ai_quota là security definer + search_path rỗng", /security definer set search_path = ''/.test(fn(sql11, "consume_ai_quota")));
check("0011: không có DROP TABLE / DELETE / TRUNCATE", !/\b(drop table|delete from|truncate)\b/i.test(sql11) && !/\b(drop table|delete from|truncate)\b/i.test(sql12));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
