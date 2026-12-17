import CardRow, { type CardItem } from "@/components/card-row";
import { getMadeForYou } from "@/use-cases/list-made-for-you";
import type { Mix } from "@/use-cases/recommend/daily-mix";

const card = (m: Mix): CardItem => ({
  id: m.kind,
  title: m.title,
  subtitle: m.description || `${m.tracks.length} songs`,
  href: `/made-for-you/${m.kind}`,
  image: m.tracks[0]?.cover ?? null,
});

/** Thẻ "Made for you". Premium: Daily Mix + Discover + Release Radar (mix nào không đủ bài thì không có). Free: 2 thẻ khoá + Release Radar (Release Radar chỉ hiện khi có bài). */
export async function madeForYouItems(): Promise<CardItem[]> {
  const data = await getMadeForYou();
  if (!data) return [];
  const radar = data.radar.tracks.length ? [card(data.radar)] : [];
  if (data.premium) return [...data.mixes.map(card), ...radar];
  return [
    { id: "daily-mix", title: "Daily Mix", subtitle: "Mixes made from the songs you like", href: "/premium", locked: true },
    { id: "discover", title: "Discover", subtitle: "Songs you haven't heard yet", href: "/premium", locked: true },
    ...radar,
  ];
}

/** Hàng "Made for you" trên Home. */
export default async function MadeForYou() {
  return <CardRow title="Made for you" items={await madeForYouItems()} showAll="/show/made-for-you" />;
}
