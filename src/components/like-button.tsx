"use client";

import { useState } from "react";
import { Heart } from "@phosphor-icons/react/dist/ssr";
import { setLike } from "@/app/(app)/liked/actions";
import SavePopover from "@/components/save-popover";
import { useToast } from "@/hooks/use-toast";
import { useLikes } from "@/stores/likes-store";

/**
 * Tim trên dòng bài / thanh player.
 * - Chưa thích: bấm → thêm vào Liked Songs, tim xanh (cập nhật ngay, lỗi thì hoàn lại).
 * - Đã xanh: bấm → popover "Add to playlist" (chọn nhiều nơi; bỏ chọn hết = gỡ khỏi Liked Songs và các playlist).
 */
export default function LikeButton({ trackId, title, size = 20, className = "" }: { trackId: string; title: string; size?: number; className?: string }) {
  const liked = useLikes((s) => s.ids.has(trackId));
  const setLiked = useLikes((s) => s.setLiked);
  const [toast, toastNode] = useToast();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null); // có giá trị = popover đang mở, neo vào nút này

  const click = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (liked) return setAnchor(anchor ? null : e.currentTarget);
    setLiked(trackId, true);
    const res = await setLike(trackId, true);
    if (res.error) { setLiked(trackId, false); toast(res.error); } else toast("Added to Liked Songs");
  };

  return (
    <>
      <button aria-label={liked ? `Edit where ${title} is saved` : `Save ${title} to Liked Songs`} aria-pressed={liked} aria-expanded={!!anchor} aria-haspopup={liked ? "dialog" : undefined} onClick={click}
        className={`shrink-0 hover:scale-110 aria-expanded:opacity-100 ${liked ? "text-brand" : "text-muted hover:text-white"} ${className}`}>
        <Heart weight={liked ? "fill" : "regular"} size={size} />
      </button>
      {anchor && (
        <SavePopover trackId={trackId} anchor={anchor} onClose={(result) => {
          setAnchor(null);
          if (!result) return;
          if (result.liked !== undefined) setLiked(trackId, result.liked);
          if (result.message) toast(result.message);
        }} />
      )}
      {toastNode}
    </>
  );
}
