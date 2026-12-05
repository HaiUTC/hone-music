import type { PlaySourceType } from "@/domain/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export const SOURCE_TYPES: readonly PlaySourceType[] = ["playlist", "artist", "liked", "search", "queue", "other"];
export const SHARE_TYPES = ["track", "artist", "playlist"] as const;
export type ShareEntity = (typeof SHARE_TYPES)[number];
/** Khớp check của play_events.played_ms (4 giờ). */
export const MAX_PLAYED_MS = 14_400_000;

export type PlayInput = { type: "play"; sessionId: string; trackId: string; playedMs: number; completed: boolean; sourceType: PlaySourceType; sourceId: string | null };
export type ShareVisitInput = { type: "share_visit"; entity: ShareEntity; id: string; sharerId: string };
export type EventInput = PlayInput | ShareVisitInput;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Payload sự kiện nghe → PlayInput, sai bất kỳ trường nào → null. Thiếu sourceType = "other"; sourceId chỉ giữ cho playlist / artist. */
export function parsePlayInput(raw: unknown): PlayInput | null {
  const o = obj(raw);
  if (!o) return null;
  const { sessionId, trackId, playedMs, completed, sourceType = "other", sourceId = null } = o;
  if (!isUuid(sessionId) || !isUuid(trackId)) return null;
  if (typeof playedMs !== "number" || !Number.isInteger(playedMs) || playedMs < 0 || playedMs > MAX_PLAYED_MS) return null;
  if (typeof completed !== "boolean") return null;
  if (typeof sourceType !== "string" || !SOURCE_TYPES.includes(sourceType as PlaySourceType)) return null;
  if (sourceId !== null && !isUuid(sourceId)) return null;
  const keepId = sourceType === "playlist" || sourceType === "artist";
  return { type: "play", sessionId, trackId, playedMs, completed, sourceType: sourceType as PlaySourceType, sourceId: keepId ? sourceId : null };
}

/** Payload mở link chia sẻ → ShareVisitInput; `entity` ∈ track | artist | playlist, `id` + `sharerId` phải là uuid. */
export function parseShareVisitInput(raw: unknown): ShareVisitInput | null {
  const o = obj(raw);
  if (!o) return null;
  const { entity, id, sharerId } = o;
  if (typeof entity !== "string" || !SHARE_TYPES.includes(entity as ShareEntity)) return null;
  if (!isUuid(id) || !isUuid(sharerId)) return null;
  return { type: "share_visit", entity: entity as ShareEntity, id, sharerId };
}

/** Body của POST /api/events: `{type:"play"|"share_visit", …}`. */
export function parseEventInput(raw: unknown): EventInput | null {
  const o = obj(raw);
  if (!o) return null;
  if (o.type === "play") return parsePlayInput(o);
  if (o.type === "share_visit") return parseShareVisitInput(o);
  return null;
}
