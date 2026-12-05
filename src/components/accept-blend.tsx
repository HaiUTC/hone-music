"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptBlendInvite } from "@/app/(app)/blend/actions";

export default function AcceptBlend({ code }: { code: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const click = () => start(async () => {
    setError(null);
    const r = await acceptBlendInvite(code);
    if (r.playlistId) router.push(`/playlist/${r.playlistId}`);
    else setError(r.error ?? "Couldn't create the Blend");
  });
  return (
    <>
      <button disabled={pending} onClick={click} className="mt-6 w-full rounded-full bg-brand py-3 font-bold text-black hover:scale-105 disabled:opacity-60">{pending ? "Blending…" : "Accept & blend"}</button>
      {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
    </>
  );
}
