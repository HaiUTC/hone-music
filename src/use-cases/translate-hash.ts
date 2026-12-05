import { createHash } from "node:crypto";

/** Băm lời gốc: admin sửa lyric → băm đổi → bản dịch cũ coi như hết hạn và dịch lại. Chỉ chạy ở server. */
export const sourceHash = (lyrics: string) => createHash("sha256").update(lyrics, "utf8").digest("hex");
