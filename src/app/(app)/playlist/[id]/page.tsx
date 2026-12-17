import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import EmptyPlaylist from "@/components/empty-playlist";
import PlaylistToolbar from "@/components/playlist-toolbar";
import PlaylistActions from "@/components/playlist-actions";
import PlaylistHeader from "@/components/playlist-header";
import SavePlaylistButton from "@/components/save-playlist-button";
import ShareVisitBeacon from "@/components/share-visit-beacon";
import TrackList from "@/components/track-list";
import { getPlaylistPage } from "@/use-cases/get-playlist-page";
import { playlistMeta, toMetadata } from "@/use-cases/get-page-meta";

async function Content({ params }: { params: PageProps<"/playlist/[id]">["params"] }) {
  await connection();
  const p = await getPlaylistPage((await params).id);
  if (!p) notFound();
  return (
    <>
      <ShareVisitBeacon type="playlist" id={p.id} />
      <PlaylistHeader {...p} cover={p.image} songs={p.tracks.length} />
      <TrackList tracks={p.tracks} all dateAdded source={{ type: "playlist", id: p.id }} toolbar={p.isMember ? <PlaylistToolbar id={p.id} name={p.name} description={p.description} isPublic={p.isPublic} cover={p.cover} /> : undefined} removeFrom={p.isMember ? p.id : undefined} actions={<>{p.canSave && <SavePlaylistButton id={p.id} saved={p.saved} />}<PlaylistActions id={p.id} name={p.name} description={p.description} isPublic={p.isPublic} cover={p.cover} isMember={p.isMember} memberCount={p.memberCount} inviteCode={p.inviteCode} saved={p.saved} isOwner={p.isOwner} ownerId={p.ownerId} members={p.members} /></>} />
      {p.isMember && !p.tracks.length && <EmptyPlaylist id={p.id} />}
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/playlist/[id]">) {
  const { id } = await params;
  return toMetadata(await playlistMeta(id), `/playlist/${id}`, "music.playlist");
}

export default function PlaylistPage(props: PageProps<"/playlist/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={props.params} /></Suspense>;
}
