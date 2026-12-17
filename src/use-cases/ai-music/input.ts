/** Đầu vào tạo nhạc AI (thuần): kiểm dữ liệu từ form rồi dựng body gửi kie.ai. Giới hạn theo docs kie.ai (model V6). */

export const AI_MUSIC_MODEL = "V6";
export const TITLE_MAX = 80;
export const PROMPT_MIN = 3;
export const PROMPT_MAX = 3000;
export const STYLE_MAX = 1000;
export const LYRICS_MAX = 5000;
/** Bài nguồn để cover dài tối đa (giây) — giới hạn file tải lên của kie.ai. */
export const COVER_MAX_SECONDS = 8 * 60;
/** Số job đang chạy cùng lúc của một user. KHÔNG phải hạn mức lượt (Premium không giới hạn lượt) — chỉ chặn spam làm cháy credit kie.ai. */
export const MAX_IN_FLIGHT = 2;
/** Job chưa có kết quả sau chừng này thì coi là hỏng (kie.ai thường xong trong 1–3 phút). */
export const JOB_TIMEOUT_MS = 30 * 60 * 1000;

export type VocalGender = "m" | "f";
export type GenerateInput =
  | { mode: "simple"; prompt: string; instrumental: boolean }
  | { mode: "custom"; title: string; style: string; lyrics: string; instrumental: boolean; vocalGender: VocalGender | null }
  | { mode: "cover"; trackId: string; style: string; instrumental: boolean; vocalGender: VocalGender | null };

/** Bài trong app được chọn để cover: `url` là link đọc tạm thời để kie.ai tải file, `lyrics` đã bỏ mốc thời gian. */
export type CoverSource = { title: string; lyrics: string; url: string; duration: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ParseResult = { ok: true; value: GenerateInput } | { ok: false; error: string };

const str = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "");

export function parseGenerateInput(raw: unknown): ParseResult {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const instrumental = r.instrumental === true;
  if (r.mode === "custom") {
    const title = str(r.title), style = str(r.style), lyrics = instrumental ? "" : str(r.lyrics);
    if (!title) return { ok: false, error: "Give your song a title." };
    if (title.length > TITLE_MAX) return { ok: false, error: `The title can be at most ${TITLE_MAX} characters.` };
    if (!style && !lyrics) return { ok: false, error: instrumental ? "Describe the style of the music." : "Add a style or some lyrics." };
    if (style.length > STYLE_MAX) return { ok: false, error: `The style can be at most ${STYLE_MAX} characters.` };
    if (lyrics.length > LYRICS_MAX) return { ok: false, error: `The lyrics can be at most ${LYRICS_MAX} characters.` };
    const vocalGender = !instrumental && (r.vocalGender === "m" || r.vocalGender === "f") ? r.vocalGender : null;
    return { ok: true, value: { mode: "custom", title, style, lyrics, instrumental, vocalGender } };
  }
  if (r.mode === "cover") {
    const trackId = str(r.trackId), style = str(r.style);
    if (!UUID.test(trackId)) return { ok: false, error: "Choose a song to cover." };
    if (style.length < PROMPT_MIN) return { ok: false, error: "Tell us how the cover should sound." };
    if (style.length > STYLE_MAX) return { ok: false, error: `The instructions can be at most ${STYLE_MAX} characters.` };
    const vocalGender = !instrumental && (r.vocalGender === "m" || r.vocalGender === "f") ? r.vocalGender : null;
    return { ok: true, value: { mode: "cover", trackId, style, instrumental, vocalGender } };
  }
  if (r.mode === "simple") {
    const prompt = str(r.prompt);
    if (prompt.length < PROMPT_MIN) return { ok: false, error: "Describe the song you want in a few words." };
    if (prompt.length > PROMPT_MAX) return { ok: false, error: `The description can be at most ${PROMPT_MAX} characters.` };
    return { ok: true, value: { mode: "simple", prompt, instrumental } };
  }
  return { ok: false, error: "Choose how you want to create the song." };
}

/** Phần `input` của body createTask (đúng quy tắc tham số của docs: custom_mode, instrumental, model luôn có; tham số chỉ-custom không gửi ở chế độ simple). */
export function buildKieInput(v: Exclude<GenerateInput, { mode: "cover" }>): Record<string, unknown> {
  if (v.mode === "simple") return { custom_mode: false, instrumental: v.instrumental, model: AI_MUSIC_MODEL, prompt: v.prompt };
  return {
    custom_mode: true, instrumental: v.instrumental, model: AI_MUSIC_MODEL, title: v.title,
    ...(v.style ? { style: v.style } : {}),
    ...(v.lyrics ? { lyrics: v.lyrics } : {}),
    ...(v.vocalGender ? { vocal_gender: v.vocalGender } : {}),
  };
}

export const coverTitle = (source: string) => `${source.slice(0, TITLE_MAX - " (AI cover)".length).trim()} (AI cover)`;

/** `input` của task cover (model `ai-music-api/upload-and-cover-audio`). Có lời thì gửi kèm để bản cover hát đúng lời; instrumental thì docs cấm gửi lời / giọng. */
export function buildCoverInput(v: Extract<GenerateInput, { mode: "cover" }>, source: CoverSource): Record<string, unknown> {
  const lyrics = v.instrumental ? "" : source.lyrics.slice(0, LYRICS_MAX);
  return {
    upload_url: source.url, instrumental: v.instrumental, model: AI_MUSIC_MODEL, title: coverTitle(source.title), style: v.style,
    ...(lyrics ? { lyrics } : {}),
    ...(v.vocalGender ? { vocal_gender: v.vocalGender } : {}),
  };
}

/** Tên ngắn hiển thị cho job đang chạy / tên dự phòng cho bài (kie.ai không trả title). */
export function jobLabel(v: GenerateInput, sourceTitle = ""): string {
  const s = v.mode === "cover" ? coverTitle(sourceTitle) : v.mode === "custom" ? v.title : v.prompt;
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > 60 ? `${one.slice(0, 59)}…` : one;
}
