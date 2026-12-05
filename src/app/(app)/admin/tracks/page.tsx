import { Suspense } from "react";
import { TableSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import AdminTracks from "@/components/admin-tracks";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { parseAccess } from "@/use-cases/track-key-access";
import { trackSrc } from "@/use-cases/track-src";

async function TracksTable() {
  await connection();
  const sb = await supabaseServer();
  const [{ data: tracks, error }, { data: artists }] = await Promise.all([
    sb.from("tracks").select("id, title, artist_id, duration, audio_key, cover_key, access, lyrics, lyrics_source, artists(name)").eq("source", "manual").order("created_at", { ascending: false }),
    sb.from("artists").select("id, name, image_key").order("name"),
  ]);
  if (error) return <p className="text-red-400">Couldn&apos;t load songs ({error.message}). Did you run migrations 0004_track_lyrics.sql and 0009_track_access.sql?</p>;
  return (
    <AdminTracks
      artists={(artists ?? []).map((a) => ({ id: a.id, name: a.name, image: mediaUrl(a.image_key) }))}
      tracks={(tracks ?? []).map((t) => ({
        id: t.id, title: t.title, artistId: t.artist_id as string, artistName: (Array.isArray(t.artists) ? t.artists[0] : t.artists)?.name ?? "",
        duration: t.duration, cover: mediaUrl(t.cover_key), src: trackSrc({ id: t.id, audio_key: t.audio_key, access: t.access }, mediaUrl), access: parseAccess(t.access) ?? "free", lyrics: t.lyrics ?? "", lyricsSource: t.lyrics_source as "lrclib" | "manual" | null,
      }))}
    />
  );
}

/** Suspense đặt ngay quanh phần đọc dữ liệu (Next yêu cầu khi điều hướng phía client). */
export default function TracksPage() {
  return <Suspense fallback={<TableSkeleton />}><TracksTable /></Suspense>;
}
