"use client";

import PlayButton from "@/components/play-button";
import type { ListTrack } from "@/domain/types";
import { addRecent } from "@/stores/recent-searches";
import type { Hit } from "@/use-cases/search";

/** Nút play của top result: phát xong thì lưu mục này vào Recent searches. */
export default function RecentPlayButton({ hit, tracks, className }: { hit: Hit; tracks: ListTrack[]; className?: string }) {
  return <PlayButton tracks={tracks} className={className} onPlay={() => void addRecent(hit)} />;
}
