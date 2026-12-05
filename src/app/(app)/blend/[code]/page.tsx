import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import AcceptBlend from "@/components/accept-blend";
import BlendLink from "@/components/blend-link";
import { InviteSkeleton } from "@/components/skeleton";
import { getBlendInvite } from "@/use-cases/get-blend-invite";
import { BLEND_MESSAGES } from "@/use-cases/recommend/blend-rules";

const CARD = "w-full max-w-sm rounded-lg bg-elevated p-8 text-center";

async function Content({ params }: { params: PageProps<"/blend/[code]">["params"] }) {
  await connection();
  const { code } = await params;
  const v = await getBlendInvite(code);
  if (v?.state === "done" && v.playlistId) redirect(`/playlist/${v.playlistId}`);

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className={CARD}>
        {v?.state === "ready" ? (
          <>
            <p className="text-sm text-muted">{v.inviterName} invited you</p>
            <h1 className="my-2 text-3xl font-black break-words">Blend your taste</h1>
            <p className="text-sm text-muted">We&apos;ll mix songs you both like into a shared playlist and show how well your tastes match.</p>
            {v.premium ? <AcceptBlend code={code} /> : <Link href="/premium" className="mt-6 inline-block w-full rounded-full bg-white py-3 font-bold text-black hover:scale-105">Get Premium to blend</Link>}
          </>
        ) : v?.state === "self" ? (
          <>
            <h1 className="mb-2 text-2xl font-bold">Your Blend invite</h1>
            <p className="mb-4 text-sm text-muted">Send this link to {v.targetName}. Only they can accept it.</p>
            <BlendLink code={code} />
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">{BLEND_MESSAGES[v?.state === "expired" ? "expired" : v?.state === "done" ? "done" : "invalid"]}</h1>
            <Link href="/" className="mt-6 inline-block rounded-full bg-white px-6 py-3 font-bold text-black hover:scale-105">Go home</Link>
          </>
        )}
      </div>
    </div>
  );
}

export const metadata = { title: "Blend invite", robots: { index: false } };

export default function BlendPage(props: PageProps<"/blend/[code]">) {
  return <Suspense fallback={<InviteSkeleton />}><Content params={props.params} /></Suspense>;
}
