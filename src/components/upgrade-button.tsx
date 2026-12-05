import Link from "next/link";
import { Crown } from "@phosphor-icons/react/dist/ssr";

/** Nút "Upgrade" nhỏ dẫn tới tab Premium (lối tắt /premium) (dùng ở chỗ nào cần nhắc nâng cấp). */
export default function UpgradeButton({ className = "" }: { className?: string }) {
  return (
    <Link href="/premium" className={`inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-black hover:scale-105 ${className}`}>
      <Crown size={16} weight="fill" />Upgrade
    </Link>
  );
}
