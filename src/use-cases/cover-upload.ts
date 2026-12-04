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

/** Avatar của user: `avatars/<userId>/<uuid>.<ext>`. */
export const avatarKeyFor = (userId: string, ext: string) => `avatars/${userId}/${crypto.randomUUID()}.${ext}`;
export const isAvatarKey = (userId: string, key: unknown) => keyIn(`avatars/${userId}/`, key);

/** File upload không bao giờ đổi (key có uuid) → cache vĩnh viễn. Được KÝ vào presigned URL: client phải gửi đúng header này. */
export const UPLOAD_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** Mỗi nghệ sĩ có 3 ảnh: avatar (image), cover (banner đầu trang), about (nền khối About). Mỗi key: undefined = giữ nguyên, null = gỡ ảnh. */
export type ArtistImageInput = { imageKey?: string | null; coverKey?: string | null; aboutKey?: string | null };

/** Cột trong DB ↔ trường trong input, theo thứ tự avatar / cover / about. */
export const ARTIST_IMAGE_FIELDS = [["image_key", "imageKey"], ["cover_key", "coverKey"], ["about_key", "aboutKey"]] as const;
export type ArtistImageColumn = (typeof ARTIST_IMAGE_FIELDS)[number][0];

/**
 * Các cột ảnh cần ghi: chỉ những trường được gửi (undefined = giữ nguyên). Key phải do mình cấp cho đúng nghệ sĩ này và
 * hai ảnh không được dùng chung một file (gỡ / thay ảnh này sẽ xoá mất file của ảnh kia).
 */
export function parseArtistImages(artistId: string, i: ArtistImageInput): { error: string } | { value: Partial<Record<ArtistImageColumn, string | null>> } {
  const value: Partial<Record<ArtistImageColumn, string | null>> = {};
  for (const [column, field] of ARTIST_IMAGE_FIELDS) {
    const key = i[field];
    if (key === undefined) continue;
    if (key !== null && !isArtistImageKey(artistId, key)) return { error: "Invalid image" };
    value[column] = key;
  }
  const given = Object.values(value).filter((k): k is string => !!k);
  if (new Set(given).size !== given.length) return { error: "Invalid image" };
  return { value };
}

/** Ảnh cũ không còn dùng sau khi lưu → cần xoá khỏi R2 (chỉ key do mình cấp cho nghệ sĩ này; ảnh còn được cột khác dùng thì giữ). */
export function staleArtistImages(artistId: string, before: Partial<Record<ArtistImageColumn, string | null>>, changes: Partial<Record<ArtistImageColumn, string | null>>): string[] {
  const after = ARTIST_IMAGE_FIELDS.map(([c]) => (c in changes ? changes[c] : before[c]) ?? null);
  return ARTIST_IMAGE_FIELDS.flatMap(([c]) => {
    const old = before[c];
    return c in changes && old && !after.includes(old) && isArtistImageKey(artistId, old) ? [old] : [];
  });
}

/** Sau khi áp `changes` lên ảnh đang lưu, có hai cột dùng chung một file không? (updateArtist phải kiểm cả ảnh cũ chưa gửi lại.) */
export function hasDuplicateArtistImages(before: Partial<Record<ArtistImageColumn, string | null>>, changes: Partial<Record<ArtistImageColumn, string | null>>): boolean {
  const after = ARTIST_IMAGE_FIELDS.map(([c]) => (c in changes ? changes[c] : before[c]) ?? null).filter((k): k is string => !!k);
  return new Set(after).size !== after.length;
}
