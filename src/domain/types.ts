export type Role = "user" | "admin";
export type Profile = { id: string; email: string; role: Role };
export type Artist = { id: string; name: string; bio: string | null; image_key: string | null; cover_key?: string | null; about_key?: string | null };
export type Track = {
  id: string;
  title: string;
  artist_id: string;
  audio_key: string;
  cover_key: string | null;
  duration: number;
  source: "manual" | "suno";
};
export type Playlist = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  is_public: boolean;
  is_featured: boolean;
  cover_key: string | null;
};

/** Bài hát đã resolve URL, sẵn sàng đưa vào player. */
export type PlayerTrack = { id: string; title: string; artist: string; artistHref: string; cover: string | null; src: string };

/** Một dòng trong danh sách bài (trang nghệ sĩ / playlist). `src` rỗng = chưa phát được. */
/** addedAt: thời điểm thêm vào playlist / thích (chỉ có ở danh sách playlist & Liked Songs). */
export type ListTrack = PlayerTrack & { duration: number; addedAt?: string };
