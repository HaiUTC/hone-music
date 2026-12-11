/** Chủ playlist tự quản lý cộng tác viên (gỡ thành viên, đặt lại link mời). Thuần logic: dịch lỗi của RPC `remove_playlist_member` / `reset_playlist_invite` (0017) thành câu hiển thị. */
const MESSAGES: Record<string, string> = {
  not_owner: "Only the playlist owner can do this.",
  cannot_remove_owner: "The owner can't be removed. To leave, delete the playlist from the menu.",
  not_a_member: "That person isn't a member anymore.",
  playlist_not_found: "This playlist no longer exists.",
  "not authenticated": "Please sign in again.",
};

export function collabErrorMessage(raw: string | null | undefined): string {
  const key = Object.keys(MESSAGES).find((k) => (raw ?? "").includes(k));
  return key ? MESSAGES[key] : "Something went wrong. Please try again.";
}
