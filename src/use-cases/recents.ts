/** Mục "Recents" ở trang chủ: gộp hoạt động gần đây của một người thành các thẻ, mới nhất trước. Thuần logic (không đụng DB). */
export type RecentKind = "artist" | "playlist" | "liked";

export type RecentItem = {
  key: string;
  kind: RecentKind;
  title: string;
  href: string;
  /** ảnh chính của nghệ sĩ / playlist */
  image: string | null;
  /** số bài mới thêm (0 = không thêm bài nào) */
  added: number;
  /** ảnh các bài mới thêm, mới nhất trước (tối đa 2, để xếp chồng) */
  covers: (string | null)[];
  /** playlist vừa được lưu vào thư viện */
  saved: boolean;
  at: string;
};

type Entity = { id: string; name: string; image: string | null };
export type RecentsInput = {
  /** nghệ sĩ / playlist vừa nghe */
  played: (Entity & { kind: "artist" | "playlist"; at: string })[];
  /** bài vừa thích */
  liked: { at: string; cover: string | null }[];
  /** bài vừa thêm vào playlist của mình */
  added: { playlist: Entity; at: string; cover: string | null }[];
  /** playlist vừa lưu (chỉ nghe) */
  saved: (Entity & { at: string })[];
};

export const RECENTS_MAX = 20;

export function buildRecents({ played, liked, added, saved }: RecentsInput, max = RECENTS_MAX): RecentItem[] {
  const items = new Map<string, RecentItem>();
  const touch = (kind: RecentKind, id: string, title: string, image: string | null, at: string) => {
    const key = `${kind}:${id}`;
    let item = items.get(key);
    if (!item) {
      item = { key, kind, title, href: kind === "liked" ? "/liked" : `/${kind}/${id}`, image, added: 0, covers: [], saved: false, at };
      items.set(key, item);
    } else if (at > item.at) item.at = at;
    return item;
  };
  const addSong = (item: RecentItem, cover: string | null) => {
    item.added++;
    if (item.covers.length < 2) item.covers.push(cover);
  };
  const newest = <T extends { at: string }>(list: T[]) => [...list].sort((a, b) => b.at.localeCompare(a.at));

  for (const x of newest(liked)) addSong(touch("liked", "songs", "Liked Songs", null, x.at), x.cover);
  for (const x of newest(added)) addSong(touch("playlist", x.playlist.id, x.playlist.name, x.playlist.image, x.at), x.cover);
  for (const x of saved) touch("playlist", x.id, x.name, x.image, x.at).saved = true;
  for (const x of played) touch(x.kind, x.id, x.name, x.image, x.at);

  return newest([...items.values()]).slice(0, max);
}

export function recentSubtitle(item: Pick<RecentItem, "kind" | "added" | "saved">): string {
  if (item.added) return `${item.added} ${item.added === 1 ? "song" : "songs"} added`;
  if (item.saved) return "Playlist added";
  return item.kind === "artist" ? "Artist" : "Playlist";
}
