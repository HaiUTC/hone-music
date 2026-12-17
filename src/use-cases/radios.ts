/** Artist Radio: màu bìa, tên, dòng "With …". Thuần logic (không đụng DB). */
export const RADIO_COLORS = {
  orange: { label: "Orange", hex: "#f2a57e" },
  purple: { label: "Purple", hex: "#d4a4f9" },
  blue: { label: "Blue", hex: "#96bbf6" },
  lavender: { label: "Lavender", hex: "#b0b0f8" },
} as const;
export type RadioColor = keyof typeof RADIO_COLORS;
export const isRadioColor = (v: unknown): v is RadioColor => typeof v === "string" && Object.hasOwn(RADIO_COLORS, v);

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
