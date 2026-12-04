import { Suspense } from "react";
import { connection } from "next/server";
import GuestCardRow from "@/components/guest-card-row";
import { GuestHomeSkeleton } from "@/components/skeleton";
import { listGuestHome } from "@/use-cases/list-guest-home";

/** Home cho khách. Người dùng không vào đường dẫn này: proxy rewrite `/` → `/welcome` khi chưa đăng nhập (URL vẫn là `/`). */
async function Sections() {
  await connection();
  const { songs, artists, playlists } = await listGuestHome();
  return (
    <>
      <GuestCardRow title="New songs" items={songs} />
      <GuestCardRow title="Popular artists" items={artists} round />
      <GuestCardRow title="Featured playlists" items={playlists} />
    </>
  );
}

export default function Welcome() {
  return <div className="p-5"><Suspense fallback={<GuestHomeSkeleton />}><Sections /></Suspense></div>;
}
