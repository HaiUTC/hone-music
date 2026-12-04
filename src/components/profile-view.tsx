import ArtistAbout from "@/components/artist-about";
import CardRow, { type CardItem } from "@/components/card-row";
import Cover from "@/components/cover";
import LogoMark from "@/components/logo-mark";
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
  /** tài khoản admin: hiện logo Hone thay ảnh đại diện */
  hone?: boolean;
};

/** Dùng chung cho trang nghệ sĩ và trang profile user; các khối phụ chỉ hiện khi có dữ liệu. */
export default function ProfileView({ name, image, tracks, heading, bio, discovered, others, hone }: Props) {
  return (
    <>
      <div className="flex items-center gap-6 bg-gradient-to-b from-[#4a4a4a] to-transparent p-6 pt-16">
        {hone ? <LogoMark className="size-[232px] shadow-2xl shadow-black/50" /> : <Cover src={image} round person className="size-[232px] shrink-0 shadow-2xl shadow-black/50" />}
        <div className="min-w-0">
          <h1 className="line-clamp-2 text-[clamp(3rem,7vw,6rem)] leading-none font-black">{name}</h1>
          <p className="mt-4 text-sm">{tracks.length} {tracks.length === 1 ? "song" : "songs"}</p>
        </div>
      </div>
      <TrackList tracks={tracks} heading={heading} />
      {discovered && <div className="px-4"><CardRow title="Discovered on" items={discovered} /></div>}
      {bio !== undefined && <ArtistAbout name={name} image={image} bio={bio} />}
      {others && <div className="px-4 pb-6"><CardRow title="Fans also like" items={others} /></div>}
    </>
  );
}
