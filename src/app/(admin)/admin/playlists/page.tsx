import { Suspense } from "react";
import { TableSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import AdminCharts from "@/components/admin-charts";
import AdminPlaylists from "@/components/admin-playlists";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { orderCharts } from "@/use-cases/charts";

async function PlaylistsTable() {
  await connection();
  const { data, error } = await (await supabaseServer())
    .from("playlists").select("id, name, cover_key, is_public, is_featured, profiles!owner_id(display_name), playlist_tracks(count)")
    .order("is_featured", { ascending: false }).order("created_at", { ascending: false });
  if (error) return <p className="text-red-400">Couldn&apos;t load playlists ({error.message}).</p>;
  return (
    <AdminPlaylists
      playlists={(data ?? []).map((p) => ({
        id: p.id, name: p.name, cover: mediaUrl(p.cover_key), isPublic: p.is_public, isFeatured: p.is_featured,
        owner: (Array.isArray(p.profiles) ? p.profiles[0] : p.profiles)?.display_name ?? "",
        songs: (p.playlist_tracks as { count: number }[])[0]?.count ?? 0,
      }))}
    />
  );
}

async function ChartsPanel() {
  await connection();
  const sb = await supabaseServer();
  const { data, error } = await sb.from("charts").select("period,region,color");
  if (error) return <p className="mb-8 text-sm text-muted">Featured Charts need migration 0020_charts.sql ({error.message}).</p>;
  return <AdminCharts charts={orderCharts(data ?? [])} />;
}

/** Suspense đặt ngay quanh phần đọc dữ liệu (Next yêu cầu khi điều hướng phía client). */
export default function PlaylistsPage() {
  return (
    <>
      <Suspense fallback={null}><ChartsPanel /></Suspense>
      <Suspense fallback={<TableSkeleton />}><PlaylistsTable /></Suspense>
    </>
  );
}
