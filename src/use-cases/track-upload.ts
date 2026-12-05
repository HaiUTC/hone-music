/** Upload + dữ liệu bài hát của admin. Thuần logic (không đụng mạng / DB). */
import { accessOfKey, audioKeyPrefix, keyMatchesAccess, parseAccess, trackKeyPrefixes, type TrackAccess } from "@/use-cases/track-key-access";

const SMALL_CAPS: Record<string, string> = { "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ꜰ": "f", "ɢ": "g", "ʜ": "h", "ɪ": "i", "ᴊ": "j", "ᴋ": "k", "ʟ": "l", "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ʀ": "r", "ꜱ": "s", "ᴛ": "t", "ᴜ": "u", "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z" };
const SMALL_CAPS_RE = new RegExp(`[${Object.keys(SMALL_CAPS).join("")}]`, "g");

/**
 * Đưa chữ "font lạ" (chữ đậm / nghiêng / thảo 𝗕𝗼𝗹𝗱 𝓢𝓬𝓻𝓲𝓹𝓽, ＦＵＬＬＷＩＤＴＨ, Ⓒⓘⓡⓒⓛⓔⓓ, small caps ᴄᴀʀᴀᴍᴇʟ) về chữ thường, gộp dấu tiếng Việt về dạng dựng sẵn,
 * rồi gọn khoảng trắng. Thực chất đó là ký tự Unicode khác nên LRCLIB không khớp; NFKC đổi về ký tự gốc.
 */
export const plainText = (s: string) => s.normalize("NFKC").replace(SMALL_CAPS_RE, (c) => SMALL_CAPS[c]).replace(/\s+/g, " ").trim();

export const AUDIO_MAX_BYTES = 15 * 1024 * 1024;
const AUDIO_EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp4": "m4a" };
export const AUDIO_ACCEPT = ".mp3,.m4a,audio/mpeg,audio/mp4";
export const LYRICS_MAX_CHARS = 51200; // khớp check của cột tracks.lyrics (0004)

/** Ảnh bìa (và nhạc free) của bài nằm ở `tracks/<trackId>/<uuid>.<ext>` (uuid mới mỗi lần upload: file cache vĩnh viễn nên không được ghi đè). Nhạc Premium: `premium/tracks/<trackId>/…` (bucket private). */
export const trackKeyPrefix = (trackId: string) => `tracks/${trackId}/`;

/** Chỉ các key nằm đúng thư mục của bài (free HOẶC premium) mới được xoá khỏi R2 (link ngoài như SoundHelix hay file nơi khác thì bỏ qua). */
export const ownTrackKeys = (trackId: string, keys: (string | null | undefined)[]): string[] =>
  keys.filter((k): k is string => typeof k === "string" && trackKeyPrefixes(trackId).some((p) => k.startsWith(p)) && !k.includes(".."));

export function parseAudioUpload(contentType: unknown, size: unknown): { error: string } | { ext: string } {
  const ext = typeof contentType === "string" ? AUDIO_EXT[contentType] : undefined;
  if (!ext) return { error: "Use an MP3 or M4A file" };
  if (typeof size !== "number" || !Number.isInteger(size) || size <= 0) return { error: "Invalid file" };
  if (size > AUDIO_MAX_BYTES) return { error: "Audio is too large (max 15 MB)" };
  return { ext };
}

export const audioKeyFor = (trackId: string, ext: string, access: TrackAccess = "free") => `${audioKeyPrefix(trackId, access)}${crypto.randomUUID()}.${ext}`;
export const trackCoverKeyFor = (trackId: string, ext: string) => `${trackKeyPrefix(trackId)}${crypto.randomUUID()}.${ext}`;

const keyIn = (trackId: string, key: unknown, exts: string) =>
  typeof key === "string" && key.startsWith(trackKeyPrefix(trackId)) && new RegExp(`^[0-9a-f-]{36}\\.(${exts})$`).test(key.slice(trackKeyPrefix(trackId).length));
/** Key nhạc do mình cấp cho bài này, ở thư mục free HOẶC premium (khớp với access hay chưa là việc của parseTrackInput). */
export const isTrackAudioKey = (trackId: string, key: unknown) => keyMatchesAccess(trackId, key, "free") || keyMatchesAccess(trackId, key, "premium");
export const isTrackCoverKey = (trackId: string, key: unknown) => keyIn(trackId, key, "jpg|png|webp");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SECONDS = 4 * 3600;

/** audioKey / coverKey: undefined = giữ nguyên (chỉ khi sửa); coverKey null = gỡ ảnh. */
export type TrackInput = {
  title: string;
  artistId: string;
  audioKey?: string;
  duration?: number;
  /** Chỉ có nghĩa khi kèm `audioKey` (file mới): phải khớp thư mục của key. Đổi access của file đã lưu → setTrackAccess. Mặc định "free". */
  access?: TrackAccess;
  coverKey?: string | null;
  lyrics: string;
  lyricsSource?: "lrclib" | "manual" | null;
};

export type TrackChanges = {
  title: string; artist_id: string; lyrics: string | null; lyrics_source: string | null;
  audio_key?: string; duration?: number; access?: TrackAccess; cover_key?: string | null;
};

/** Kiểm tra + chuẩn hoá dữ liệu bài. `isNew`: bắt buộc có file nhạc. Key phải do mình cấp cho đúng bài này. */
export function parseTrackInput(trackId: string, i: TrackInput, isNew: boolean): { error: string } | { value: TrackChanges } {
  const title = plainText(i.title);
  if (!title) return { error: "Title is required" };
  if (title.length > 150) return { error: "Title is too long (max 150 characters)" };
  if (typeof i.artistId !== "string" || !UUID.test(i.artistId)) return { error: "Choose an artist" };
  if (isNew && !i.audioKey) return { error: "Upload an audio file" };
  if (i.access !== undefined && !parseAccess(i.access)) return { error: "Invalid access" };
  const access: TrackAccess = i.access ?? "free";
  if (i.audioKey !== undefined) {
    // key phải nằm đúng thư mục của access: khoá lỗ hổng "xin key free rồi lưu bài là premium" (và ngược lại); link ngoài không thể premium
    if (!isTrackAudioKey(trackId, i.audioKey) || !keyMatchesAccess(trackId, i.audioKey, access)) return { error: "Invalid audio file" };
    if (typeof i.duration !== "number" || !Number.isInteger(i.duration) || i.duration < 1 || i.duration > MAX_SECONDS) return { error: "Couldn't read the audio length" };
  }
  if (i.coverKey && !isTrackCoverKey(trackId, i.coverKey)) return { error: "Invalid cover image" };

  const lyrics = i.lyrics.replace(/\r\n?/g, "\n").trim();
  if (lyrics.length > LYRICS_MAX_CHARS) return { error: "Lyrics are too long (max 50 KB)" };
  const value: TrackChanges = {
    title, artist_id: i.artistId,
    lyrics: lyrics || null,
    lyrics_source: lyrics ? (i.lyricsSource === "lrclib" ? "lrclib" : "manual") : null,
  };
  if (i.audioKey !== undefined) { value.audio_key = i.audioKey; value.duration = i.duration; value.access = accessOfKey(i.audioKey); }
  if (i.coverKey !== undefined) value.cover_key = i.coverKey;
  return { value };
}
