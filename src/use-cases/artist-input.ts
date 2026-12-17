/** Quốc tịch nghệ sĩ: chỉ hai nhóm, quyết định bài có vào bảng xếp hạng Vietnam hay không. */
export const ARTIST_REGIONS = { vn: "Vietnam", global: "Global" } as const;
export type ArtistRegion = keyof typeof ARTIST_REGIONS;
export const isArtistRegion = (v: unknown): v is ArtistRegion => v === "vn" || v === "global";

/** Mỗi nghệ sĩ có 3 ảnh: avatar (image), cover (banner đầu trang), about (nền khối About). Mỗi key: undefined = giữ nguyên, null = gỡ ảnh. */
export type ArtistInput = { name: string; bio: string; region: string; imageKey?: string | null; coverKey?: string | null; aboutKey?: string | null };

/** Kiểm tra + chuẩn hoá dữ liệu nghệ sĩ (dùng ở server action). */
export function parseArtistInput(i: ArtistInput): { error: string } | { value: { name: string; bio: string | null; region: ArtistRegion } } {
  const name = i.name.trim();
  const bio = i.bio.trim();
  if (!name) return { error: "Name is required" };
  if (name.length > 100) return { error: "Name is too long (max 100 characters)" };
  if (bio.length > 1000) return { error: "Bio is too long (max 1000 characters)" };
  if (!isArtistRegion(i.region)) return { error: "Choose a nationality" };
  return { value: { name, bio: bio || null, region: i.region } };
}
