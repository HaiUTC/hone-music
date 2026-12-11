import ArtistAbout from "@/components/artist-about";
import CardRow, { type CardItem } from "@/components/card-row";
import FollowButton from "@/components/follow-button";
import ShareButton from "@/components/share-button";
import TrackList from "@/components/track-list";
import type { ListTrack } from "@/domain/types";

type Props = {
  name: string;
  image: string | null;
  tracks: ListTrack[];
  heading: string;
  bio?: string | null;
  discovered?: CardItem[];
  others?: CardItem[];
  /** banner `cover` + nền About `about` (thiếu thì dùng avatar), nút Follow (`following` undefined = không hiện, vd. chưa đăng nhập) */
  artist: { id: string; cover: string | null; about: string | null; following?: boolean };
};

/** Trang nghệ sĩ: banner, Play + Follow, Popular, Discovered on, About, Fans also like (các khối phụ chỉ hiện khi có dữ liệu). */
export default function ProfileView({ name, image, tracks, heading, bio, discovered, others, artist }: Props) {
  const songs = `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`;
  return (
    <>
      <ArtistHero name={name} songs={songs} cover={artist.cover} fallback={image} />
      <TrackList tracks={tracks} heading={heading} source={{ type: "artist", id: artist.id }} actions={<>{artist.following !== undefined && <FollowButton id={artist.id} name={name} following={artist.following} />}<ShareButton type="artist" id={artist.id} title={name} /></>} />
      {discovered && <div className="px-4"><CardRow title="Discovered on" items={discovered} /></div>}
      {bio !== undefined && <ArtistAbout name={name} image={artist.about ?? image} bio={bio} />}
      {others && <div className="px-4 pb-6"><CardRow title="Fans also like" items={others} /></div>}
    </>
  );
}

/** Banner đầu trang nghệ sĩ: ảnh cover phủ kín, tên to đè lên dưới gradient. Chưa có cover → avatar phóng to + làm mờ (hoặc nền xám nếu cũng chưa có avatar). */
function ArtistHero({ name, songs, cover, fallback }: { name: string; songs: string; cover: string | null; fallback: string | null }) {
  const bg = cover ?? fallback;
  return (
    <div className="relative flex h-[300px] items-end overflow-hidden md:h-[408px] bg-gradient-to-b from-[#4a4a4a] to-[#2a2a2a]">
      {bg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={bg} alt="" className={`absolute inset-0 size-full object-cover ${cover ? "" : "scale-125 blur-2xl"}`} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
      <div className="relative min-w-0 p-4 md:p-6">
        <h1 className="line-clamp-2 text-[clamp(3rem,7vw,6rem)] leading-none font-black">{name}</h1>
        <p className="mt-4 text-sm">{songs}</p>
      </div>
    </div>
  );
}
