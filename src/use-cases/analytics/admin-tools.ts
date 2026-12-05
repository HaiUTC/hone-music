/** Lỗi của các hàm admin_* ở DB (message của exception) → chữ dễ hiểu cho admin. Lỗi lạ KHÔNG lộ nguyên văn (chỉ báo chung). */
const MESSAGES: Record<string, string> = {
  "admins only": "Admins only",
  playlist_not_found: "That playlist no longer exists",
  not_a_member: "That person is no longer a member",
  last_member: "This is the only member left. To remove the playlist, delete it instead.",
};

export function adminErrorMessage(raw: string | null | undefined): string {
  const key = Object.keys(MESSAGES).find((k) => (raw ?? "").includes(k));
  return key ? MESSAGES[key] : "Something went wrong. Please try again.";
}
