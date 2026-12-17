/** Artist Radio: màu bìa, tên, dòng "With …". Thuần logic (không đụng DB). */
export const RADIO_COLORS = {
  orange: { label: "Orange", hex: "#f2a57e" },
  purple: { label: "Purple", hex: "#d4a4f9" },
  blue: { label: "Blue", hex: "#96bbf6" },
  lavender: { label: "Lavender", hex: "#b0b0f8" },
} as const;
export type RadioColor = keyof typeof RADIO_COLORS;

/** Số radio hiện ở trang chủ. */
export const RADIO_LIMIT = 10;

const COLORS = Object.keys(RADIO_COLORS) as RadioColor[];
/** Màu bìa cố định theo nghệ sĩ (thẻ ở trang chủ và trang radio luôn cùng màu). */
export const radioColor = (artistId: string): RadioColor => COLORS[[...artistId].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length];

export type SeedArtist = { id: string; name: string; region: string; songs: number };

/**
 * Nghệ sĩ được tự lập radio: có bài, và cùng quốc tịch còn ít nhất một nghệ sĩ khác có bài để trộn.
 * Xếp theo lượt nghe trong tuần, rồi số bài, rồi tên.
 */
export function pickSeeds<T extends SeedArtist>(artists: readonly T[], plays: ReadonlyMap<string, number>, limit = RADIO_LIMIT): T[] {
  const withSongs = artists.filter((a) => a.songs > 0);
  return withSongs
    .filter((a) => withSongs.some((b) => b.id !== a.id && b.region === a.region))
    .sort((a, b) => (plays.get(b.id) ?? 0) - (plays.get(a.id) ?? 0) || b.songs - a.songs || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export type RadioCard = {
  artistId: string;
  name: string;
  color: RadioColor;
  image: string | null;
  /** ảnh hai nghệ sĩ góp mặt nhiều nhất phía trước (hai hình tròn bên) */
  sides: (string | null)[];
  /** tên các nghệ sĩ khác, theo thứ tự xuất hiện trong radio */
  others: string[];
};

export const radioName = (artist: string) => `${artist} Radio`;

/** "With A, B, C and more" — quá 3 người mới thêm "and more"; không có ai khác thì "". */
export function withLine(others: readonly string[]): string {
  if (!others.length) return "";
  return `With ${others.slice(0, 3).join(", ")}${others.length > 3 ? " and more" : ""}`;
}
