export type ArtistInput = { name: string; bio: string; imageKey?: string | null };

/** Kiểm tra + chuẩn hoá dữ liệu nghệ sĩ (dùng ở server action). imageKey: undefined = giữ nguyên, null = gỡ ảnh. */
export function parseArtistInput(i: ArtistInput): { error: string } | { value: { name: string; bio: string | null } } {
  const name = i.name.trim();
  const bio = i.bio.trim();
  if (!name) return { error: "Name is required" };
  if (name.length > 100) return { error: "Name is too long (max 100 characters)" };
  if (bio.length > 1000) return { error: "Bio is too long (max 1000 characters)" };
  return { value: { name, bio: bio || null } };
}
