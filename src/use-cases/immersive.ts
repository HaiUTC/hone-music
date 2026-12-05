/** Lyrics toàn màn hình là tính năng Premium. Chỉ là UX (lời bài vẫn đọc được qua RLS ở panel nhỏ); `null` = chưa biết quyền → KHÔNG khoá (khớp `isLocked`). */
export const immersiveAccess = (isPremium: boolean | null | undefined): "open" | "upgrade" => (isPremium === false ? "upgrade" : "open");

export const IMMERSIVE_UPGRADE_REASON = "Full screen lyrics are for Premium members.";

/** Hàng đợi có nhiều hơn 1 phần tử `focusable` thì Tab quay vòng trong hộp thoại: trả phần tử cần focus khi Tab / Shift+Tab ở rìa, hoặc null = để trình duyệt tự xử lý. */
export function trapTab<T>(items: readonly T[], active: T | null, shift: boolean): T | null {
  if (!items.length) return null;
  const at = active === null ? -1 : items.indexOf(active);
  if (at === -1) return shift ? items[items.length - 1] : items[0]; // focus đang ở ngoài hộp thoại → kéo vào
  if (!shift && at === items.length - 1) return items[0];
  if (shift && at === 0) return items[items.length - 1];
  return null;
}
