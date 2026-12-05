/**
 * Dịch lyrics của MỘT bài sang một ngôn ngữ (Premium; kiểm Premium ở route). Thứ tự:
 * 1. đọc lyric bằng client CỦA NGƯỜI DÙNG (RLS: không đọc được bài thì coi như không tồn tại);
 * 2. tra bảng nhớ chung `lyrics_translations` — còn đúng băm của lời hiện tại thì trả ngay, KHÔNG gọi AI;
 * 3. chưa có / lời đã đổi → chia nhóm ≤ 60 dòng, gọi AI từng nhóm, kiểm đúng số dòng (sai thì hỏi lại 1 lần, vẫn sai thì báo lỗi, không bao giờ trả bản dịch hỏng);
 * 4. lưu cho mọi người dùng chung bằng service role (user thường không ghi được bảng này).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { assemble, chunk, langName, lyricsLines, translatable, TRANSLATE, validateTranslation, type Lang } from "./translate-lyrics-input";
import { sourceHash } from "./translate-hash";

/** Dịch MỘT nhóm dòng. Có thể trả rác (use-case tự kiểm); ném lỗi nếu gọi AI thất bại. */
export type TranslateAi = (texts: string[], language: string) => Promise<unknown>;

export type TranslateFail = "not_found" | "no_lyrics" | "too_long" | "failed";
export type TranslateResult = { lines: string[]; cached: boolean } | { error: string; code: TranslateFail };

const MESSAGES: Record<TranslateFail, string> = {
  not_found: "Song not found",
  no_lyrics: "This song has no lyrics to translate",
  too_long: "These lyrics are too long to translate",
  failed: "Couldn't translate the lyrics. Please try again.",
};
const fail = (code: TranslateFail): TranslateResult => ({ error: MESSAGES[code], code });

/** Dịch một nhóm; kết quả sai (số dòng / kiểu) → hỏi lại đúng 1 lần; vẫn sai → null. */
async function translateChunk(ai: TranslateAi, texts: string[], language: string): Promise<string[] | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ok = validateTranslation(texts.length, await ai(texts, language));
    if (ok) return ok;
  }
  return null;
}

const isStringArray = (v: unknown, n: number): v is string[] => Array.isArray(v) && v.length === n && v.every((x) => typeof x === "string");

export async function translateLyrics(
  sb: SupabaseClient, svc: SupabaseClient, input: { trackId: string; lang: Lang }, deps: { ai: TranslateAi; model?: string | null; now?: Date },
): Promise<TranslateResult> {
  try {
    const track = await sb.from("tracks").select("lyrics").eq("id", input.trackId).maybeSingle();
    if (track.error) throw new Error(`tracks: ${track.error.message}`);
    if (!track.data) return fail("not_found");
    const lyrics = (track.data.lyrics as string | null) ?? "";
    const lines = lyricsLines(lyrics);
    const { indices, texts } = translatable(lines);
    if (!texts.length) return fail("no_lyrics");
    if (lines.length > TRANSLATE.linesMax) return fail("too_long");
    const hash = sourceHash(lyrics);

    const hit = await sb.from("lyrics_translations").select("lines,source_hash").eq("track_id", input.trackId).eq("lang", input.lang).maybeSingle();
    if (hit.error) throw new Error(`lyrics_translations: ${hit.error.message}`);
    if (hit.data && hit.data.source_hash === hash && isStringArray(hit.data.lines, lines.length)) return { lines: hit.data.lines, cached: true };

    const groups = chunk(texts);
    const parts = await Promise.all(groups.map((g) => translateChunk(deps.ai, g, langName(input.lang))));
    if (parts.some((p) => p === null)) return fail("failed");
    const out = assemble(lines.length, indices, parts.flat() as string[]);

    const save = await svc.from("lyrics_translations").upsert(
      { track_id: input.trackId, lang: input.lang, lines: out, model: deps.model ?? null, source_hash: hash, created_at: (deps.now ?? new Date()).toISOString() },
      { onConflict: "track_id,lang" },
    );
    if (save.error) console.error("[translateLyrics] couldn't save the translation:", save.error.message); // vẫn trả bản dịch; lần sau sẽ dịch lại
    return { lines: out, cached: false };
  } catch (e) {
    console.error("[translateLyrics]", e instanceof Error ? e.message : e);
    return fail("failed");
  }
}
