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
  access?: "free" | "premium";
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
export type PlayerTrack = { id: string; title: string; artist: string; artistHref: string; cover: string | null; src: string; /** Chỉ có khi "premium" (free = bỏ trống). Chỉ để UX khoá bài; server mới chặn thật. */ access?: "premium"; /** Bài do hàng đợi thông minh (autoplay / mood) thêm vào: nguồn phát ghi là `queue`, bất kể hàng đợi gốc phát từ đâu. */ smart?: true };

/** Một dòng trong danh sách bài (trang nghệ sĩ / playlist). `src` rỗng = chưa phát được. */
/** addedAt: thời điểm thêm vào playlist / thích (chỉ có ở danh sách playlist & Liked Songs). */
export type ListTrack = PlayerTrack & { duration: number; addedAt?: string };

/** Bài được phát từ đâu (để thống kê). `id` = playlist / nghệ sĩ nếu có. Không có nguồn = `other`. */
export type PlaySourceType = "playlist" | "artist" | "liked" | "search" | "queue" | "other";
export type PlaySource = { type: PlaySourceType; id?: string };
