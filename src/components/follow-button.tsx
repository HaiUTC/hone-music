"use client";

import { useOptimistic, useTransition } from "react";
import { followArtist, unfollowArtist } from "@/app/(app)/artist/actions";
import { toast } from "@/stores/toast-store";

/** Nút Follow / Following cạnh Play trên trang nghệ sĩ (cập nhật ngay, lỗi thì hoàn lại + toast). */
export default function FollowButton({ id, name, following }: { id: string; name: string; following: boolean }) {
  const [shown, setShown] = useOptimistic(following);
  const [, start] = useTransition();
  const click = () => start(async () => {
    setShown(!shown);
    const res = await (shown ? unfollowArtist(id) : followArtist(id));
    toast(res.error ?? (shown ? `Unfollowed ${name}` : `Following ${name}`));
  });
  return (
    <button aria-pressed={shown} onClick={click} className="rounded-full border border-white/50 px-4 py-1.5 text-sm font-bold hover:scale-105 hover:border-white">
      {shown ? "Following" : "Follow"}
    </button>
  );
}
