import Avatar from "@/components/avatar";
import Cover from "@/components/cover";
import InviteButton from "@/components/invite-button";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { formatSaves, formatSongs } from "@/use-cases/format-duration";

type Props = {
  name: string;
  description: string | null;
  isPublic: boolean;
  cover: string | null;
  members: { id: string; name: string; avatar: string | null; hone?: boolean }[];
  songs: number;
  /** tổng giây của các bài hiển thị */
  totalSeconds: number;
  /** số lượt lưu (0 = không hiện) */
  saves: number;
  inviteCode: string | null;
  /** playlist Blend của hai người: hiện nhãn + % hợp gu (null = không phải Blend) */
  blend?: { matchPercent: number | null } | null;
};

export default function PlaylistHeader({ name, description, isPublic, cover, members, songs, totalSeconds, saves, inviteCode, blend }: Props) {
  const [first, ...rest] = members;
  return (
    <div className="flex flex-col items-start gap-4 bg-gradient-to-b sm:flex-row sm:items-end sm:gap-6 from-[#4a4a4a] to-transparent p-4 pt-12 md:p-6 md:pt-16">
      <Cover src={cover} className="size-44 sm:size-[232px] shrink-0 shadow-2xl shadow-black/50" />
      <div className="min-w-0">
        <p className="text-sm font-bold">{blend ? "Blend" : isPublic ? "Public Playlist" : "Private Playlist"}</p>
        <h1 className="my-2 line-clamp-2 text-[clamp(3rem,7vw,6rem)] leading-none font-black">{name}</h1>
        {blend?.matchPercent != null && <p className="mb-2 text-2xl font-black text-brand">{blend.matchPercent}% match</p>}
        {description && <p className="mb-2 line-clamp-2 text-sm text-muted">{description}</p>}
        <div className="flex items-center gap-2 text-sm">
          {inviteCode && <InviteButton code={inviteCode} className="flex size-8 items-center justify-center rounded-full bg-black/30 text-muted hover:text-white"><Plus size={16} weight="bold" /></InviteButton>}
          <span className="flex -space-x-2">
            {members.slice(0, 3).map((m) => <span key={m.id} className="rounded-full ring-2 ring-[#4a4a4a]"><Avatar src={m.avatar} name={m.name} size={24} hone={m.hone} /></span>)}
          </span>
          <span className="font-bold">{first?.name}{rest.length > 0 && ` and ${rest.length} more`}</span>
          {formatSaves(saves) && <span className="text-muted">• {formatSaves(saves)}</span>}
          <span className="text-muted">• {formatSongs(songs, totalSeconds)}</span>
        </div>
      </div>
    </div>
  );
}
