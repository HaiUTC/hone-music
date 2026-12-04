/** Ảnh bìa playlist: kiểm tra file người dùng chọn + tạo / kiểm tra key trong R2. Thuần logic, không đụng mạng. */
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const COVER_ACCEPT = Object.keys(EXT).join(",");

export function parseCoverUpload(contentType: unknown, size: unknown): { error: string } | { ext: string } {
  const ext = typeof contentType === "string" ? EXT[contentType] : undefined;
  if (!ext) return { error: "Use a JPG, PNG or WebP image" };
  if (typeof size !== "number" || !Number.isInteger(size) || size <= 0) return { error: "Invalid file" };
  if (size > COVER_MAX_BYTES) return { error: "Image is too large (max 5 MB)" };
  return { ext };
}

export const coverKeyFor = (playlistId: string, ext: string) => `covers/playlists/${playlistId}/${crypto.randomUUID()}.${ext}`;

const keyIn = (prefix: string, key: unknown) =>
  typeof key === "string" && key.startsWith(prefix) && /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(key.slice(prefix.length));

/** Chỉ nhận key do mình cấp cho đúng playlist này (chặn trỏ cover_key sang file khác). */
export const isCoverKey = (playlistId: string, key: unknown) => keyIn(`covers/playlists/${playlistId}/`, key);

/** Ảnh nghệ sĩ (admin): `artists/<artistId>/<uuid>.<ext>`. */
export const artistImageKeyFor = (artistId: string, ext: string) => `artists/${artistId}/${crypto.randomUUID()}.${ext}`;
export const isArtistImageKey = (artistId: string, key: unknown) => keyIn(`artists/${artistId}/`, key);

/** File upload không bao giờ đổi (key có uuid) → cache vĩnh viễn. Được KÝ vào presigned URL: client phải gửi đúng header này. */
export const UPLOAD_CACHE_CONTROL = "public, max-age=31536000, immutable";
