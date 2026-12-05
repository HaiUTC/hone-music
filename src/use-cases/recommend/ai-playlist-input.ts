/** Kiểm tra input + kết quả đặt tên của "AI Playlist". Thuần logic. */
import { QUERY_MAX_CHARS } from "../ai-constants";

export const AI_PLAYLIST = { promptMin: 3, lengthMax: 30, lengthDefault: 20, minTracks: 5, nameMax: 50, descMax: 160 } as const;

export type AiPlaylistInput = { prompt: string; length: number };

export function parseAiPlaylistInput(i: { prompt: unknown; length?: unknown }): { error: string } | { value: AiPlaylistInput } {
  if (typeof i.prompt !== "string") return { error: "Describe the playlist you want" };
  const prompt = i.prompt.replace(/\s+/g, " ").trim();
  if (prompt.length < AI_PLAYLIST.promptMin) return { error: "Describe the playlist you want (at least 3 characters)" };
  if (prompt.length > QUERY_MAX_CHARS) return { error: `Keep it under ${QUERY_MAX_CHARS} characters` };
  const n = typeof i.length === "number" ? i.length : typeof i.length === "string" && i.length.trim() ? Number(i.length) : NaN;
  const length = Number.isFinite(n) ? Math.min(AI_PLAYLIST.lengthMax, Math.max(AI_PLAYLIST.minTracks, Math.floor(n))) : AI_PLAYLIST.lengthDefault;
  return { value: { prompt, length } };
}

const squash = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

/** Tên đặt mặc định khi AI lỗi: "Mood: <prompt cắt gọn>", tối đa `nameMax`. */
export function fallbackName(prompt: string): string {
  const head = "Mood: ";
  const p = squash(prompt);
  const room = AI_PLAYLIST.nameMax - head.length;
  return head + (p.length > room ? `${p.slice(0, room - 1).trimEnd()}…` : p);
}

/** Kết quả LLM đặt tên → { name ≤ 50, description ≤ 160 }; rác → null (caller dùng fallbackName). Tên rỗng sau khi làm sạch → null. */
export function validateNaming(raw: unknown): { name: string; description: string } | null {
  const obj = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw;
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const o = obj as Record<string, unknown>;
  if (typeof o.name !== "string") return null;
  const name = squash(o.name).replace(/^["'“”]+|["'“”]+$/g, "").trim().slice(0, AI_PLAYLIST.nameMax).trim();
  if (!name) return null;
  const description = typeof o.description === "string" ? squash(o.description).slice(0, AI_PLAYLIST.descMax).trim() : "";
  return { name, description };
}
