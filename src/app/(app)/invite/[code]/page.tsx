import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { InviteSkeleton } from "@/components/skeleton";
import { joinPlaylist } from "@/app/(app)/playlist/actions";
import Cover from "@/components/cover";
import { getInvite } from "@/use-cases/get-invite";

async function Content({ params }: { params: PageProps<"/invite/[code]">["params"] }) {
  await connection();
  const { code } = await params;
  const invite = await getInvite(code);
  if (invite?.alreadyMember) redirect(`/playlist/${invite.playlistId}`);

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg bg-elevated p-8 text-center">
        {invite ? (
          <>
            <Cover src={invite.cover} className="mx-auto mb-6 size-40" />
            <p className="text-sm text-muted">{invite.ownerName} invited you to a playlist</p>
            <h1 className="my-2 text-3xl font-black break-words">{invite.name}</h1>
            <form action={joinPlaylist.bind(null, code)} className="mt-6">
              <button className="w-full rounded-full bg-brand py-3 font-bold text-black hover:scale-105">Join playlist</button>
            </form>
            <p className="mt-3 text-xs text-muted">You&apos;ll be able to add and remove songs.</p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">This invite link isn&apos;t valid</h1>
            <p className="mt-2 text-sm text-muted">Ask the playlist owner for a new link.</p>
            <Link href="/" className="mt-6 inline-block rounded-full bg-white px-6 py-3 font-bold text-black hover:scale-105">Go home</Link>
          </>
        )}
      </div>
    </div>
  );
}

export const metadata = { title: "Playlist invite", robots: { index: false } };

export default function InvitePage(props: PageProps<"/invite/[code]">) {
  return <Suspense fallback={<InviteSkeleton />}><Content params={props.params} /></Suspense>;
}
