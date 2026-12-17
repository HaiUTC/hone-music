import { Suspense } from "react";
import { TableSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import ArtistRow from "@/components/admin-artist-row";
import NewArtistButton from "@/components/admin-new-artist";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";

async function ArtistsTable() {
  await connection();
  const sb = await supabaseServer();
  const { data } = await sb.from("artists").select("id, name, bio, region, image_key, cover_key, about_key, tracks(count)").order("name");
  return (
    <>
      <div className="mb-3 flex max-w-4xl items-center justify-between">
        <p className="text-sm text-muted">{data?.length ?? 0} artists</p>
        <NewArtistButton />
      </div>
      <table className="w-full max-w-4xl text-left text-sm">
        <thead className="border-b border-white/10 text-muted">
          <tr><th className="py-2 font-normal">Artist</th><th className="font-normal">Nationality</th><th className="font-normal">Songs</th><th className="font-normal">Bio</th><th /></tr>
        </thead>
        <tbody>
          {data?.map((a) => (
            <ArtistRow key={a.id} artist={{ id: a.id, name: a.name, bio: a.bio, region: a.region, image: mediaUrl(a.image_key), cover: mediaUrl(a.cover_key), about: mediaUrl(a.about_key), songs: (a.tracks as { count: number }[])[0]?.count ?? 0 }} />
          ))}
        </tbody>
      </table>
    </>
  );
}

/** Suspense đặt ngay quanh phần đọc dữ liệu (Next yêu cầu khi điều hướng phía client, boundary ở layout cha là chưa đủ). */
export default function ArtistsPage() {
  return <Suspense fallback={<TableSkeleton />}><ArtistsTable /></Suspense>;
}
