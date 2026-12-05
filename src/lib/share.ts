import { getUserId } from "@/hooks/use-user-id";
import { toast } from "@/stores/toast-store";
import { SHARE_COPIED, SHARE_COPY_FAILED, isShareAbort, shareText, shareUrl, shouldShareNatively, type ShareType } from "@/use-cases/share-link";

export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

/**
 * Chia sẻ một bài / nghệ sĩ / playlist: điện thoại → hộp thoại của hệ điều hành, máy tính → copy link (+ toast).
 * Link mang `?ref=<id người dùng hiện tại>`. KHÔNG báo "đã chia sẻ" ở đây — lượt chia sẻ chỉ được tính khi có người đăng nhập MỞ link.
 * `notify` mặc định là toast toàn cục; nơi có toast riêng (vd. playlist-actions) truyền vào để giữ nguyên cách hiển thị.
 */
export async function shareEntity(item: { type: ShareType; id: string; title: string }, notify: (message: string) => void = toast): Promise<ShareOutcome> {
  const url = shareUrl(item.type, item.id, location.origin, await getUserId().catch(() => null));
  const native = shouldShareNatively({ canShare: typeof navigator.share === "function", coarsePointer: window.matchMedia?.("(pointer: coarse)").matches ?? false });
  if (native) {
    try { await navigator.share({ title: item.title, text: shareText(item.type, item.title), url }); return "shared"; }
    catch (e) { if (isShareAbort(e)) return "cancelled"; /* lỗi khác → thử copy */ }
  }
  try { await navigator.clipboard.writeText(url); notify(SHARE_COPIED); return "copied"; }
  catch { notify(SHARE_COPY_FAILED); return "failed"; }
}
