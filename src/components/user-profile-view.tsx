import Link from "next/link";
import type { ReactNode } from "react";
import BlendButton from "@/components/blend-button";
import Cover from "@/components/cover";
import ExpandableCardRow from "@/components/expandable-card-row";
import LogoMark from "@/components/logo-mark";
import ProfileActions from "@/components/profile-actions";
import TrackList from "@/components/track-list";
import WrappedSection from "@/components/wrapped-section";
import type { ListTrack } from "@/domain/types";
import type { WrappedResult } from "@/use-cases/analytics/get-wrapped";
import { premiumPath, type ProfileTab } from "@/use-cases/billing-paths";

type Props = {
  id: string;
  name: string;
  image: string | null;
  /** tài khoản admin: hiện logo Rhythm thay ảnh đại diện */
  hone?: boolean;
  /** đang xem hồ sơ của chính mình → có nút "…" sửa tên / avatar */
  isMe: boolean;
  /** người xem có Premium không (nút Blend) */
  viewerPremium: boolean;
  playlists: { id: string; name: string; image: string | null }[];
  tracks: ListTrack[];
  /** Wrapped của chính người xem (chỉ truyền khi isMe; người khác không bao giờ thấy) */
  wrapped?: WrappedResult;
  /** tab đang mở (chỉ chủ hồ sơ có tab Premium); mặc định profile */
  tab?: ProfileTab;
  /** nội dung tab Premium (Server Component từ page), chỉ truyền khi tab = premium */
  premium?: ReactNode;
};

function Tabs({ id, tab }: { id: string; tab: ProfileTab }) {
  const items: [ProfileTab, string, string][] = [["profile", "Profile", `/user/${id}`], ["premium", "Premium", premiumPath(id)]];
  return (
    <nav aria-label="Profile sections" className="flex gap-1">
      {items.map(([key, label, href]) => (
        <Link key={key} href={href} aria-current={tab === key ? "page" : undefined}
          className={`rounded-full px-4 py-1.5 text-sm font-bold ${tab === key ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}>{label}</Link>
      ))}
    </nav>
  );
}

/** Trang profile user (kiểu Spotify): avatar tròn, "Profile", tên to, số playlist công khai, hàng Public Playlists. Nhạc AI (Suno) chỉ hiện khi có bài. */
export default function UserProfileView({ id, name, image, hone, isMe, viewerPremium, playlists, tracks, wrapped, tab = "profile", premium }: Props) {
  return (
    <>
      <div className="flex flex-col items-start gap-4 bg-gradient-to-b sm:flex-row sm:items-end sm:gap-6 from-[#4a4a4a] to-transparent p-4 pt-12 md:p-6 md:pt-16">
        {hone ? <LogoMark className="size-44 sm:size-[232px] shrink-0 shadow-2xl shadow-black/50" /> : <Cover src={image} round person className="size-44 sm:size-[232px] shrink-0 shadow-2xl shadow-black/50" />}
        <div className="min-w-0">
          <p className="text-sm font-bold">Profile</p>
          <h1 className="my-2 line-clamp-2 text-[clamp(3rem,7vw,6rem)] leading-none font-black">{name}</h1>
          <p className="text-sm">{playlists.length} Public {playlists.length === 1 ? "Playlist" : "Playlists"}</p>
        </div>
      </div>
      {isMe && (
        <div className="flex flex-wrap items-center gap-4 px-4 py-4 md:px-6">
          {!hone && tab === "profile" && <ProfileActions name={name} avatar={image} />}
          <Tabs id={id} tab={tab} />
        </div>
      )}
      {isMe && tab === "premium" ? premium : (
        <>
      {!isMe && !hone && <div className="flex items-start px-4 py-4 md:px-6"><BlendButton targetId={id} name={name} premium={viewerPremium} /></div>}
      {isMe && wrapped && <WrappedSection result={wrapped} basePath={`/user/${id}`} />}
      <div className="px-4">
        <ExpandableCardRow title="Public Playlists" items={playlists.map((p) => ({ id: p.id, title: p.name, subtitle: `By ${name}`, href: `/playlist/${p.id}`, image: p.image }))} />
      </div>
      {tracks.length > 0 && <div className="mt-4"><TrackList tracks={tracks} heading="Songs" /></div>}
      <div className="pb-6" />
        </>
      )}
    </>
  );
}
