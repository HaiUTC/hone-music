/** Hằng số dùng chung cho tầng AI (thuần, không import gì để test chạy thẳng bằng Node). */

/** Số chiều vector. Phải khớp `vector(1536)` trong migration 0012 (test-migration-dim kiểm). */
export const EMBED_DIM = 1536;
/** Văn bản đưa vào 1 embedding tối đa bấy nhiêu ký tự (an toàn dưới giới hạn token của model). */
export const EMBED_TEXT_MAX_CHARS = 6000;

/** Từ vựng mood cố định (plan 3, A4): kết quả LLM luôn bị ép vào danh sách này. */
export const MOOD_VOCAB = ["chill", "sad", "romantic", "happy", "energetic", "focus", "party", "nostalgic", "angry", "dreamy"] as const;
export type Mood = (typeof MOOD_VOCAB)[number];
export const MAX_MOODS = 3;
export const MAX_GENRES = 5;
export const MAX_THEMES = 6;
export const SUMMARY_MAX_CHARS = 300;
/** Đổi prompt gắn tag → tăng số này để content_hash đổi và bài được gắn lại. */
export const TAG_PROMPT_VERSION = 1;

/** Search ngữ nghĩa (mọi user, không credit / hạn mức; chỉ cache + cắt độ dài). */
export const QUERY_MAX_CHARS = 200;
export const QUERY_MIN_CHARS = 3; // ngắn hơn: embedding vô nghĩa, bỏ qua tầng ngữ nghĩa
export const QUERY_CACHE_TTL_MS = 10 * 60 * 1000;
export const QUERY_CACHE_MAX = 500;
/** Độ giống cosine tối thiểu để kết quả vector được giữ. Chỉnh sau khi xem dữ liệu thật. */
export const SEMANTIC_MIN = 0.3;
/** Mỗi danh sách vector lấy tối đa bấy nhiêu hàng từ RPC. */
export const SEMANTIC_TOP = 12;
/** Trọng số RRF: tên > lyric chính xác > vector đoạn lyric > vector hồ sơ bài. */
export const RRF_K = 60;
export const RRF_WEIGHTS = { name: 3, lyric: 2, chunk: 1.5, profile: 1 } as const;

/** Lập chỉ mục bài: giới hạn đầu vào gửi LLM / embedding. */
export const TAG_LYRICS_MAX_CHARS = 3000;
export const PROFILE_LYRICS_MAX_CHARS = 1500;
export const MAX_LYRIC_CHUNKS = 60;
