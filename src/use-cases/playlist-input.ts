/** coverKey: undefined = giữ nguyên ảnh bìa, null = gỡ ảnh, chuỗi = ảnh mới đã upload. */
export type PlaylistInput = { name: string; description: string; isPublic: boolean; coverKey?: string | null };

/** Kiểm tra + chuẩn hoá dữ liệu sửa playlist (dùng ở server action). */
export function parsePlaylistInput(i: PlaylistInput): { error: string } | { value: { name: string; description: string | null; is_public: boolean } } {
  const name = i.name.trim();
  const description = i.description.trim();
  if (!name) return { error: "Name is required" };
  if (name.length > 100) return { error: "Name is too long (max 100 characters)" };
  if (description.length > 300) return { error: "Description is too long (max 300 characters)" };
  return { value: { name, description: description || null, is_public: i.isPublic } };
}
