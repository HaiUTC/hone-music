export const NAME_MAX = 50;

/** avatarKey: undefined = giữ nguyên, null = gỡ ảnh. */
export type ProfileInput = { name: string; avatarKey?: string | null };

/** Kiểm tra + chuẩn hoá tên hiển thị (1–50 ký tự sau khi cắt khoảng trắng; khớp check `profiles_display_name_len` trong 0007). */
export function parseProfileName(name: unknown): { error: string } | { value: string } {
  if (typeof name !== "string") return { error: "Name is required" };
  const v = name.replace(/\s+/g, " ").trim();
  if (!v) return { error: "Name is required" };
  if (v.length > NAME_MAX) return { error: `Name is too long (max ${NAME_MAX} characters)` };
  return { value: v };
}
