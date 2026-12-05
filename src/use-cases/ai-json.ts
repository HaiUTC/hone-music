/** Tách JSON ra khỏi câu trả lời của LLM (có thể bọc ```json, kèm lời dẫn, dấu phẩy thừa, khối <think>). Thuần logic. */

export type JsonResult = { ok: true; value: unknown } | { ok: false };

/** Bỏ khối suy luận <think>…</think> (một số model suy luận in thẳng vào nội dung) và code fence. */
function clean(text: string): string {
  let t = text.replace(/^﻿/, "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fence = /```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)```/.exec(t);
  if (fence) t = fence[1].trim();
  return t;
}

/** Cắt đúng khối `{…}` / `[…]` đầu tiên (đếm ngoặc, bỏ qua dấu ngoặc nằm trong chuỗi). Không thấy → null. */
function firstBlock(t: string): string | null {
  const start = t.search(/[{[]/);
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") inStr = false; continue; }
    if (c === "\"") inStr = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") { if (--depth === 0) return t.slice(start, i + 1); }
  }
  return null;
}

/** Xoá dấu phẩy ngay trước `}` / `]` (ngoài chuỗi). */
function dropTrailingCommas(s: string): string {
  let out = "", inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { out += c; if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") inStr = false; continue; }
    if (c === "\"") { inStr = true; out += c; continue; }
    if (c === ",") {
      let j = i + 1;
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] === "}" || s[j] === "]") continue;
    }
    out += c;
  }
  return out;
}

const tryParse = (s: string): JsonResult => { try { return { ok: true, value: JSON.parse(s) }; } catch { return { ok: false }; } };

/** Phân tích JSON chịu lỗi. Không dùng được → { ok: false } (không ném). */
export function parseJsonLoose(text: string): JsonResult {
  const t = clean(text);
  const direct = tryParse(t);
  if (direct.ok) return direct;
  const block = firstBlock(t);
  if (!block) return { ok: false };
  const blockParsed = tryParse(block);
  return blockParsed.ok ? blockParsed : tryParse(dropTrailingCommas(block));
}
