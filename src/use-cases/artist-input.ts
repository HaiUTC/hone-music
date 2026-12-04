/** Mỗi nghệ sĩ có 3 ảnh: avatar (image), cover (banner đầu trang), about (nền khối About). Mỗi key: undefined = giữ nguyên, null = gỡ ảnh. */
export type ArtistInput = { name: string; bio: string; imageKey?: string | null; coverKey?: string | null; aboutKey?: string | null };

/** Kiểm tra + chuẩn hoá dữ liệu nghệ sĩ (dùng ở server action). */
export function parseArtistInput(i: ArtistInput): { error: string } | { value: { name: string; bio: string | null } } {
  const name = i.name.trim();
  const bio = i.bio.trim();
  if (!name) return { error: "Name is required" };
  if (name.length > 100) return { error: "Name is too long (max 100 characters)" };
  if (bio.length > 1000) return { error: "Bio is too long (max 1000 characters)" };
  return { value: { name, bio: bio || null } };
}
