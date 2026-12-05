/** Kiểm / ép kết quả gắn tag của LLM vào kiểu + từ vựng cố định. Lyric là văn bản không tin cậy (prompt injection) nên mọi thứ ghi DB phải qua đây. Thuần logic. */
import { MAX_GENRES, MAX_MOODS, MAX_THEMES, MOOD_VOCAB, SUMMARY_MAX_CHARS, type Mood } from "./ai-constants";

export type AiTags = { moods: Mood[]; energy: number; valence: number; genres: string[]; language: string | null; summary: string; themes: string[] };

// từ đồng nghĩa hay gặp → từ vựng chuẩn
const SYNONYM: Record<string, Mood> = {
  melancholic: "sad", melancholy: "sad", heartbreak: "sad", heartbroken: "sad", lonely: "sad", sorrowful: "sad",
  love: "romantic", loving: "romantic", tender: "romantic",
  joyful: "happy", cheerful: "happy", upbeat: "happy", uplifting: "happy",
  relaxed: "chill", relaxing: "chill", calm: "chill", mellow: "chill", peaceful: "chill",
  intense: "energetic", powerful: "energetic", hype: "energetic", dynamic: "energetic",
  concentration: "focus", study: "focus", ambient: "focus",
  dance: "party", club: "party", festive: "party",
  nostalgia: "nostalgic", wistful: "nostalgic", sentimental: "nostalgic",
  aggressive: "angry", rage: "angry", furious: "angry",
  atmospheric: "dreamy", ethereal: "dreamy", whimsical: "dreamy",
};
const LANG_NAME: Record<string, string> = { vietnamese: "vi", english: "en", korean: "ko", japanese: "ja", chinese: "zh", mandarin: "zh", french: "fr", spanish: "es", thai: "th", instrumental: "zxx" };

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? v.split(/[,;/|]/) : [];
const squash = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
const unit = (v: unknown, dflt = 0.5): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : dflt;
};

const mood = (raw: string): Mood | null => {
  const k = raw.trim().toLowerCase();
  return (MOOD_VOCAB as readonly string[]).includes(k) ? (k as Mood) : SYNONYM[k] ?? null;
};
export const normMoods = (v: unknown): Mood[] => [...new Set(strings(v).map(mood).filter((m): m is Mood => !!m))].slice(0, MAX_MOODS);

/** Danh sách nhãn tự do (genre / theme): chữ thường, bỏ ký tự lạ, ≤ 40 ký tự, bỏ trùng. */
const labels = (v: unknown, max: number): string[] => {
  const out: string[] = [];
  for (const s of strings(v)) {
    const t = squash(s).toLowerCase().replace(/[^\p{L}\p{N} &'’-]/gu, "").trim().slice(0, 40).trim();
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= max) break;
  }
  return out;
};
export const normGenres = (v: unknown) => labels(v, MAX_GENRES);
export const normThemes = (v: unknown) => labels(v, MAX_THEMES);

/** Mã ngôn ngữ ISO 639-1/3 chữ thường ("vi", "en", "vi-VN" → "vi"); tên ngôn ngữ đầy đủ được đổi sang mã; lạ → null. */
export function normLanguage(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const k = v.trim().toLowerCase();
  if (LANG_NAME[k]) return LANG_NAME[k];
  const m = /^([a-z]{2,3})(?:[-_][a-z0-9]+)?$/.exec(k);
  return m ? m[1] : null;
}

export const normSummary = (v: unknown): string => (typeof v === "string" ? squash(v).slice(0, SUMMARY_MAX_CHARS).trim() : "");

/** Trả `AiTags` hợp lệ, hoặc null nếu là rác (không phải object / không có mood hợp lệ) → caller thử lại 1 lần. */
export function validateTags(raw: unknown): AiTags | null {
  const obj = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw; // mảng 1 phần tử bọc object
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const o = obj as Record<string, unknown>;
  const moods = normMoods(o.moods ?? o.mood);
  if (!moods.length) return null;
  return {
    moods,
    energy: unit(o.energy),
    valence: unit(o.valence),
    genres: normGenres(o.genres ?? o.genre),
    language: normLanguage(o.language),
    summary: normSummary(o.summary),
    themes: normThemes(o.themes ?? o.theme),
  };
}
