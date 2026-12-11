"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock, Shuffle } from "@phosphor-icons/react/dist/ssr";
import { cancelBlendInvite, startBlend } from "@/app/(app)/blend/actions";
import BlendLink from "@/components/blend-link";
import { useUpgrade } from "@/stores/upgrade-store";

const BTN = "flex items-center gap-2 rounded-full border border-white/30 px-4 py-1.5 text-sm font-bold hover:scale-105 hover:border-white";

/** "Blend" trên hồ sơ người khác. Premium: tạo lời mời riêng cho người này rồi hiện link để gửi. Free: nút khoá → dialog nâng cấp. */
export default function BlendButton({ targetId, name, premium }: { targetId: string; name: string; premium: boolean }) {
  const router = useRouter();
  const upgrade = useUpgrade((s) => s.show);
  const [pending, start] = useTransition();
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!premium) return <button type="button" title="Premium only" onClick={() => upgrade("Blend is for Premium members.")} className={`${BTN} cursor-not-allowed opacity-60`}><Lock size={16} weight="fill" />Blend</button>;

  const click = () => start(async () => {
    setError(null);
    const r = await startBlend(targetId);
    if (r.code) setCode(r.code);
    else if (r.playlistId) router.push(`/playlist/${r.playlistId}`); // hai người đã có Blend → mở luôn
    else setError(r.error ?? "Couldn't start the Blend");
  });

  const cancel = () => start(async () => {
    const r = await cancelBlendInvite(targetId);
    if (r.error) setError(r.error);
    else { setCode(null); setError(null); }
  });

  return (
    <div className="w-full max-w-md">
      <button type="button" disabled={pending} onClick={click} className={`${BTN} disabled:opacity-60`}><Shuffle size={16} weight="bold" />{pending ? "Creating…" : "Blend"}</button>
      {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
      {code && (
        <div className="mt-3 rounded-lg bg-elevated p-4">
          <p className="mb-3 text-sm">Send this link to <b>{name}</b>. Only they can accept it, and it expires in 7 days.</p>
          <BlendLink code={code} />
          <button type="button" disabled={pending} onClick={cancel} className="mt-3 text-sm font-bold text-muted hover:text-white hover:underline disabled:opacity-60">{pending ? "Cancelling…" : "Cancel invite"}</button>
        </div>
      )}
    </div>
  );
}
