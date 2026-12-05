/**
 * `src` của bài cho player. Bài Premium luôn là "/api/stream/<id>" (cùng origin, KHÔNG rỗng nên snapshot / Media Session / prefetch vẫn chạy);
 * route đó kiểm quyền rồi 302 sang Cloudflare Worker. Bài free: URL công khai, rỗng nếu chưa có file / chưa cấu hình R2_PUBLIC_URL.
 * `resolve` (mediaUrl của src/infra/media) được truyền vào để file này thuần, test được bằng Node.
 */
export type SrcTrack = { id: string; audio_key?: string | null; access?: string | null };

export const streamPath = (trackId: string) => `/api/stream/${trackId}`;

export const trackSrc = (t: SrcTrack, resolve: (key?: string | null) => string | null): string =>
  t.access === "premium" ? streamPath(t.id) : resolve(t.audio_key) ?? "";
