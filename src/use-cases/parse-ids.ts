export const MAX_IDS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "a,b,c" → danh sách id (uuid) hợp lệ, bỏ trùng, giữ thứ tự, tối đa MAX_IDS. */
export const parseIds = (raw: string | null) => [...new Set((raw ?? "").split(",").map((s) => s.trim()).filter((s) => UUID.test(s)))].slice(0, MAX_IDS);
