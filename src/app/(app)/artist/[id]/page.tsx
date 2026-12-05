import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import ProfileView from "@/components/profile-view";
import ShareVisitBeacon from "@/components/share-visit-beacon";
import { mediaUrl } from "@/infra/media";
import { getArtistPage } from "@/use-cases/get-artist-page";
import { artistMeta, toMetadata } from "@/use-cases/get-page-meta";

async function Content({ params }: { params: PageProps<"/artist/[id]">["params"] }) {
  await connection();
  const page = await getArtistPage((await params).id);
  if (!page) notFound();
  const { discovered, others, id, cover, about, following, canFollow, ...rest } = page;
  return (
    <>
      <ShareVisitBeacon type="artist" id={id} />
      <ProfileView
        {...rest}
        artist={{ id, cover, about, following: canFollow ? following : undefined }}
        heading="Popular"
        discovered={discovered.map((p) => ({ id: p.id, title: p.name, subtitle: "Playlist", href: `/playlist/${p.id}` }))}
        others={others.map((a) => ({ id: a.id, title: a.name, subtitle: "Artist", href: `/artist/${a.id}`, image: mediaUrl(a.image_key), round: true }))}
      />
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/artist/[id]">) {
  const { id } = await params;
  return toMetadata(await artistMeta(id), `/artist/${id}`, "profile");
}

export default function ArtistPage(props: PageProps<"/artist/[id]">) {
  return <Suspense fallback={<PageSkeleton round />}><Content params={props.params} /></Suspense>;
}
