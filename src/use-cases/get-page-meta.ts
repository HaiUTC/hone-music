import type { Metadata } from "next";
import { connection } from "next/server";
import { cache } from "react";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";

/** Thông tin ngắn cho <title> / thẻ chia sẻ của trang chi tiết (RLS tự ẩn thứ user không được xem → null). Dùng React `cache` nên gọi trùng trong 1 request chỉ chạy 1 lần. */
export type PageMeta = { title: string; description: string | null; image: string | null };

const clip = (s?: string | null) => (s?.trim() ? s.trim().replace(/\s+/g, " ").slice(0, 200) : null);

export const artistMeta = cache(async (id: string): Promise<PageMeta | null> => {
  await connection(); // supabase đọc Date.now(): phải chờ request thật, không chạy lúc Next prerender / prefetch
  const { data } = await (await supabaseServer()).from("artists").select("name,bio,image_key").eq("id", id).maybeSingle();
  return data && { title: data.name, description: clip(data.bio) ?? `Listen to ${data.name} on Rhythm.`, image: mediaUrl(data.image_key) };
});

export const trackMeta = cache(async (id: string): Promise<PageMeta | null> => {
  await connection(); // supabase đọc Date.now(): phải chờ request thật, không chạy lúc Next prerender / prefetch
  const { data } = await (await supabaseServer()).from("tracks").select("title,cover_key,artist_id,owner_id,artists(name)").eq("id", id).maybeSingle();
  if (!data) return null;
  const a = Array.isArray(data.artists) ? data.artists[0] : data.artists;
  const by = a?.name ? ` by ${a.name}` : "";
  return { title: a?.name ? `${data.title} • ${a.name}` : data.title, description: `Listen to ${data.title}${by} on Rhythm.`, image: mediaUrl(data.cover_key) };
});

export const playlistMeta = cache(async (id: string): Promise<PageMeta | null> => {
  await connection(); // supabase đọc Date.now(): phải chờ request thật, không chạy lúc Next prerender / prefetch
  const { data } = await (await supabaseServer()).from("playlists").select("name,description,cover_key").eq("id", id).maybeSingle();
  return data && { title: data.name, description: clip(data.description) ?? `Playlist ${data.name} on Rhythm.`, image: mediaUrl(data.cover_key) };
});

export const userMeta = cache(async (id: string): Promise<PageMeta | null> => {
  await connection(); // supabase đọc Date.now(): phải chờ request thật, không chạy lúc Next prerender / prefetch
  const { data } = await (await supabaseServer()).from("public_profiles").select("display_name,avatar_key").eq("id", id).maybeSingle();
  return data && { title: data.display_name, description: `${data.display_name} on Rhythm.`, image: mediaUrl(data.avatar_key) };
});

/** PageMeta → Metadata (title, description, Open Graph + Twitter có ảnh nếu có). Không tìm thấy → noindex. */
export function toMetadata(m: PageMeta | null, path: string, type: "profile" | "music.playlist" | "music.song"): Metadata {
  if (!m) return { title: "Not found", robots: { index: false, follow: false } };
  const images = m.image ? [{ url: m.image, alt: m.title }] : undefined;
  return {
    title: m.title,
    description: m.description,
    alternates: { canonical: path },
    openGraph: { type, url: path, title: m.title, description: m.description ?? undefined, images },
    twitter: { card: images ? "summary_large_image" : "summary", title: m.title, description: m.description ?? undefined, images: images?.map((i) => i.url) },
  };
}
