/** Ảnh thẻ playlist featured (Home): ảnh của NGHỆ SĨ bài đầu tiên trong playlist; không có (playlist trống, bài Suno, nghệ sĩ chưa có ảnh) → ảnh bìa riêng của playlist. Thuần logic. */
type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export type FeaturedRow = {
  cover_key: string | null;
  /** đã sắp theo added_at tăng dần; chỉ cần phần tử đầu */
  playlist_tracks?: { tracks: One<{ artists: One<{ image_key: string | null }> }> }[] | null;
};

/** Select cho truy vấn playlists: kèm đúng 1 bài đầu tiên (xếp theo added_at) → dùng với `featuredImageKey`. */
export const FEATURED_SELECT = "id,name,cover_key,playlist_tracks(added_at,tracks(artists(image_key)))";

export function featuredImageKey(row: FeaturedRow): string | null {
  const first = row.playlist_tracks?.[0];
  const artist = one(one(first?.tracks)?.artists);
  return artist?.image_key || row.cover_key || null;
}
