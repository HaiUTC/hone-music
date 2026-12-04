"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [["Users", "/admin/users"], ["Artists", "/admin/artists"], ["Tracks", "/admin/tracks"], ["Playlists", "/admin/playlists"]];

export default function AdminNav() {
  const path = usePathname();
  return (
    <nav className="mb-6 flex gap-2">
      {TABS.map(([label, href]) => (
        <Link key={href} href={href} className={`rounded-full px-4 py-1.5 text-sm font-bold ${path.startsWith(href) ? "bg-white text-black" : "bg-elevated hover:bg-hover"}`}>{label}</Link>
      ))}
    </nav>
  );
}
