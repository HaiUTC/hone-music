/** Thanh tab dưới cùng trên iPhone (< 768px). Mỗi tab có `match`: đường dẫn nào thì tính là "đang ở tab này". */
export type MobileTab = { key: "home" | "search" | "library" | "premium"; label: string; href: string };

export const MOBILE_TABS: readonly MobileTab[] = [
  { key: "home", label: "Home", href: "/" },
  { key: "search", label: "Search", href: "/search" },
  { key: "library", label: "Your Library", href: "/library" },
  { key: "premium", label: "Premium", href: "/premium" },
];

/** Tab đang sáng theo đường dẫn hiện tại; trang khác (playlist, nghệ sĩ, profile…) → null (không tab nào sáng, như Spotify). */
export function activeTab(pathname: string): MobileTab["key"] | null {
  const p = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  if (p === "/") return "home";
  for (const t of MOBILE_TABS) if (t.href !== "/" && (p === t.href || p.startsWith(`${t.href}/`))) return t.key;
  return null;
}
