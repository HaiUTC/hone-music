const ARTIST_HREF = /^\/artist\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** `/artist/<uuid>` → id nghệ sĩ; link khác (vd. `/user/<id>` của bài Suno) hoặc sai định dạng → null. */
export const artistIdFromHref = (href: string | null | undefined) => (href ? ARTIST_HREF.exec(href)?.[1] ?? null : null);
