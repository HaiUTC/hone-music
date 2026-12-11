import Link from "next/link";
import { connection } from "next/server";
import { Heart } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import { listLibrary } from "@/use-cases/list-library";

const row = "flex items-center gap-3 rounded-md p-2 hover:bg-elevated";
/** Sidebar thu gọn thành cột icon ở 768–1023px (iPad dọc): chữ chỉ còn cho trình đọc màn hình. `full` = luôn hiện chữ (trang /library trên iPhone). */
const railRow = (full?: boolean) => (full ? row : `${row} max-lg:justify-center`);
const railText = (full?: boolean) => (full ? "min-w-0" : "min-w-0 max-lg:sr-only");

export default async function LibraryList({ full }: { full?: boolean }) {
  await connection();
  const { me, items } = await listLibrary();
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
      <li>
        <Link href="/liked" className={railRow(full)}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded bg-gradient-to-br from-[#450af5] to-[#8e8ee5]"><Heart weight="fill" size={20} /></span>
          <span className={railText(full)}>
            <p className="truncate">Liked Songs</p>
            <p className="flex items-center gap-1.5 truncate text-sm text-muted">Playlist • {me}</p>
          </span>
        </Link>
      </li>
      {items.map((it) => (
        <li key={it.key}>
          <Link href={it.href} className={railRow(full)}>
            <Cover src={it.image} round={it.round} person={it.round} className="size-12 shrink-0" />
            <span className={railText(full)}><p className="truncate">{it.name}</p><p className="truncate text-sm text-muted">{it.subtitle}</p></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
