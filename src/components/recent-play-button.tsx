"use client";

import PlayButton from "@/components/play-button";
import type { ListTrack } from "@/domain/types";
import { getUserId } from "@/hooks/use-user-id";
import { addRecent } from "@/stores/recent-searches";
import type { Hit } from "@/use-cases/search";

/** Nút play của top result: phát xong thì lưu mục này vào Recent searches. */
export default function RecentPlayButton({ hit, tracks, className }: { hit: Hit; tracks: ListTrack[]; className?: string }) {
  return <PlayButton tracks={tracks} className={className} source={{ type: "search" }} onPlay={() => void getUserId().then((id) => { if (id) void addRecent(id, hit); })} />;
}
